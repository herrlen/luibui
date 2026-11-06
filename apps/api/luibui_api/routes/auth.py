"""Registration, login, logout, password reset, the current user and two-factor login (S2-6)."""

import contextlib
import hashlib
import hmac
import re
import uuid
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, Field, field_validator
from reportlab.graphics.barcode import qrencoder
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

from luibui_api import guthaben, mail, zweifaktor
from luibui_api.audit import audit
from luibui_api.auth import (
    AnnahmeOffen,
    CurrentCaller,
    DbSession,
    SessionCaller,
    end_session,
    start_session,
)
from luibui_api.errors import fehler
from luibui_api.models import EmailToken, Token, User, UserSession
from luibui_api.ratelimit import RateLimiter
from luibui_api.security import (
    PASSWORD_MAX,
    PASSWORD_MIN,
    decrypt_totp_secret,
    encrypt_totp_secret,
    hash_password,
    new_secret,
    new_totp_secret,
    password_needs_rehash,
    sha256_hex,
    totp_schritt,
    totp_uri,
    verify_password,
)
from luibui_api.settings import get_settings
from luibui_api.storage import hmac_key

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

_EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s.]{2,63}$")
Passwort = Annotated[str, Field(min_length=PASSWORD_MIN, max_length=PASSWORD_MAX)]


@lru_cache
def login_limiter() -> RateLimiter:
    s = get_settings()
    return RateLimiter(s.login_max_attempts, s.login_window_seconds)


def email_normalisieren(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 320 or not _EMAIL.match(value):
        raise ValueError("Keine gültige E-Mail-Adresse")
    return value


class Registrierung(BaseModel):
    email: str = Field(max_length=320)
    passwort: Passwort

    _norm = field_validator("email")(email_normalisieren)


class Anmeldung(BaseModel):
    email: str = Field(max_length=320)
    passwort: str = Field(max_length=PASSWORD_MAX)
    totp: str | None = Field(default=None, max_length=10)


class Ich(BaseModel):
    id: uuid.UUID
    email: str
    totp_aktiv: bool
    email_bestaetigt: bool
    moderation: bool = False
    """Whether the moderation of disputed findings is open to this user (S3-7)."""


def _ich(user: User) -> Ich:
    return Ich(
        id=user.id,
        email=user.email,
        totp_aktiv=user.totp_confirmed_at is not None,
        email_bestaetigt=user.email_verified_at is not None,
        moderation=user.is_admin,
    )


# --- e-mail confirmation ---------------------------------------------------------------------

BESTAETIGUNG_STUNDEN = 24


@lru_cache
def bestaetigung_limiter() -> RateLimiter:
    return RateLimiter(3, 3600)


def _bestaetigung_senden(db: DbSession, user: User) -> bool:
    """Create a one-time link and mail it. False if the mail could not be sent."""
    secret = new_secret()
    db.add(
        EmailToken(
            owner_id=user.id,
            secret_hash=sha256_hex(secret),
            zweck="bestaetigung",
            expires_at=datetime.now(UTC) + timedelta(hours=BESTAETIGUNG_STUNDEN),
        )
    )
    db.flush()
    link = f"{get_settings().app_origin}/bestaetigen?token={secret}"
    try:
        mail.senden(
            user.email,
            "luibui: Bitte bestätige deine E-Mail-Adresse",
            "Hallo,\n\nbitte bestätige deine E-Mail-Adresse für luibui mit diesem Link:\n\n"
            f"{link}\n\nDer Link gilt {BESTAETIGUNG_STUNDEN} Stunden und nur einmal. Danach stehen "
            "dir ein Projekt und drei Prüfungen gratis zur Verfügung.\n\n"
            "Hast du dich nicht bei luibui registriert, kannst du diese Mail ignorieren.\n\n"
            "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
        )
    except mail.MailError:
        return False
    return True


class Bestaetigung(BaseModel):
    token: str = Field(min_length=20, max_length=200)


@router.post("/bestaetigen")
def bestaetigen(body: Bestaetigung, db: DbSession) -> dict[str, bool]:
    """Works without a session: the link may be opened on another device."""
    now = datetime.now(UTC)
    token = db.scalar(
        select(EmailToken)
        .where(EmailToken.secret_hash == sha256_hex(body.token), EmailToken.zweck == "bestaetigung")
        .with_for_update()
    )
    if token is None or token.used_at is not None or token.expires_at < now:
        raise fehler(
            status.HTTP_400_BAD_REQUEST,
            "link_ungueltig",
            "Der Link ist abgelaufen oder wurde schon benutzt. "
            "Fordere in der Übersicht einen neuen an.",
        )
    token.used_at = now
    user = db.get(User, token.owner_id)
    if user is not None and user.email_verified_at is None:
        user.email_verified_at = now
        guthaben.startguthaben(db, user)
        audit(db, user.id, "konto.email_bestaetigt", "user", user.id)
    db.commit()
    return {"bestaetigt": True}


@router.post("/bestaetigung-senden", status_code=status.HTTP_202_ACCEPTED)
def bestaetigung_senden(caller: CurrentCaller, db: DbSession) -> dict[str, bool]:
    user = caller.user
    if user.email_verified_at is not None:
        return {"gesendet": False}
    limiter = bestaetigung_limiter()
    if limiter.blocked(f"user:{user.id}"):
        raise fehler(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "zu_viele_mails",
            "Höchstens drei Mails pro Stunde. Bitte schau auch im Spam-Ordner nach.",
        )
    limiter.hit(f"user:{user.id}")
    gesendet = _bestaetigung_senden(db, user)
    db.commit()
    if not gesendet:
        raise fehler(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "mail_fehlgeschlagen",
            "Die Mail konnte gerade nicht verschickt werden. Bitte später erneut.",
        )
    return {"gesendet": True}


@router.post("/email-bestaetigen")
def email_bestaetigen(body: Bestaetigung, db: DbSession) -> dict[str, str]:
    """Second half of an address change (S2-10; the first is ``/konto/email``). Works without a
    session. The old address gets a notice, so a change it did not want does not go unnoticed."""
    now = datetime.now(UTC)
    token = db.scalar(
        select(EmailToken)
        .where(EmailToken.secret_hash == sha256_hex(body.token), EmailToken.zweck == "email")
        .with_for_update()
    )
    user = db.get(User, token.owner_id) if token is not None else None
    if token is None or token.used_at is not None or token.expires_at < now or user is None:
        raise fehler(
            status.HTTP_400_BAD_REQUEST,
            "link_ungueltig",
            "Der Link ist abgelaufen oder wurde schon benutzt. Fordere im Konto einen neuen an.",
        )
    token.used_at = now
    alt, neu = user.email, token.neue_email or ""
    vergeben = fehler(
        status.HTTP_409_CONFLICT,
        "adresse_vergeben",
        "Für diese Adresse gibt es inzwischen ein anderes Konto.",
    )
    andere = select(User.id).where(func.lower(User.email) == neu.lower(), User.id != user.id)
    if db.scalar(andere) is not None:
        db.commit()  # the link is used up either way
        raise vergeben
    try:
        user.email = neu
        if user.email_verified_at is None:
            user.email_verified_at = now
            guthaben.startguthaben(db, user)
        audit(db, user.id, "konto.email_geaendert", "user", user.id)
        db.commit()
    except IntegrityError:  # registered in the moment between the check and the commit
        db.rollback()
        raise vergeben from None
    with contextlib.suppress(mail.MailError):
        mail.senden(
            alt,
            "luibui: Deine E-Mail-Adresse wurde geändert",
            "Hallo,\n\ndie E-Mail-Adresse deines luibui-Kontos wurde eben geändert. Anmeldung, "
            "Belege und Benachrichtigungen gehen ab jetzt an die neue Adresse.\n\n"
            "Warst du das nicht, antworte bitte sofort über luibui.com/kontakt.\n\n"
            "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
        )
    return {"email": neu}


# --- password reset ----------------------------------------------------------------------------

RESET_MINUTEN = 60


@lru_cache
def reset_limiter() -> RateLimiter:
    return RateLimiter(3, 3600)


class PasswortVergessen(BaseModel):
    email: str = Field(max_length=320)


class PasswortNeu(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    passwort: Passwort


def reset_link_anlegen(db: DbSession, user: User) -> str:
    """Store a one-time reset token for ``user`` and return the link secret (not committed)."""
    secret = new_secret()
    db.add(
        EmailToken(
            owner_id=user.id,
            secret_hash=sha256_hex(secret),
            zweck="passwort",
            expires_at=datetime.now(UTC) + timedelta(minutes=RESET_MINUTEN),
        )
    )
    audit(db, user.id, "konto.passwort_link_angefordert", "user", user.id)
    return secret


def reset_mail_senden(email: str, secret: str) -> None:
    """Mail the reset link. Raises ``mail.MailError``; the secret never goes to a log."""
    link = f"{get_settings().app_origin}/passwort-neu?token={secret}"
    mail.senden(
        email,
        "luibui: Neues Passwort festlegen",
        "Hallo,\n\nfür dein luibui-Konto wurde ein neues Passwort angefordert. Mit diesem Link "
        f"legst du es fest:\n\n{link}\n\nDer Link gilt {RESET_MINUTEN} Minuten und nur "
        "einmal. Danach bist du auf allen Geräten abgemeldet, und deine API-Tokens sind "
        "widerrufen.\n\nHast du das nicht "
        "angefordert, ignoriere diese Mail; dein Passwort bleibt unverändert.\n\n"
        "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
    )


@router.post("/passwort-vergessen", status_code=status.HTTP_202_ACCEPTED)
def passwort_vergessen(body: PasswortVergessen, request: Request, db: DbSession) -> dict[str, str]:
    """Always the same answer, whether the account exists or not (no address probing)."""
    antwort = {"hinweis": "Falls es ein Konto mit dieser Adresse gibt, ist eine Mail unterwegs."}
    email = body.email.strip().lower()
    client = request.client.host if request.client else "unbekannt"
    limiter = reset_limiter()
    keys = (f"email:{email}", f"ip:{client}")
    if limiter.blocked(*keys):
        return antwort
    limiter.hit(*keys)
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None:
        return antwort
    secret = reset_link_anlegen(db, user)
    db.commit()
    # Same answer when the mail fails; the user can ask again.
    with contextlib.suppress(mail.MailError):
        reset_mail_senden(user.email, secret)
    return antwort


@router.post("/passwort-neu")
def passwort_neu(body: PasswortNeu, db: DbSession) -> dict[str, bool]:
    """Sets the new password, ends every session and revokes every API token (SEC-5); other open
    reset links stop working. Two-factor login stays on."""
    now = datetime.now(UTC)
    token = db.scalar(
        select(EmailToken)
        .where(EmailToken.secret_hash == sha256_hex(body.token), EmailToken.zweck == "passwort")
        .with_for_update()
    )
    if token is None or token.used_at is not None or token.expires_at < now:
        raise fehler(
            status.HTTP_400_BAD_REQUEST,
            "link_ungueltig",
            "Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.",
        )
    token.used_at = now
    user = db.get(User, token.owner_id)
    if user is None:
        raise fehler(status.HTTP_400_BAD_REQUEST, "link_ungueltig", "Der Link ist ungültig.")
    user.password_hash = hash_password(body.passwort)
    db.execute(delete(UserSession).where(UserSession.owner_id == user.id))
    # Whoever had the old password may have made API tokens and asked for more reset links.
    widerrufen = tokens_widerrufen(db, user.id, now)
    reset_links_entwerten(db, user.id, now)
    audit(db, user.id, "konto.passwort_geaendert", "user", user.id, tokens_widerrufen=widerrufen)
    db.commit()
    return {"geaendert": True}


def tokens_widerrufen(db: DbSession, owner_id: uuid.UUID, now: datetime) -> int:
    """Revoke every active API token of the account. Returns how many."""
    result = db.execute(
        update(Token)
        .where(Token.owner_id == owner_id, Token.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    return int(getattr(result, "rowcount", 0) or 0)


def reset_links_entwerten(db: DbSession, owner_id: uuid.UUID, now: datetime) -> None:
    """Mark every open password link of the account as used."""
    db.execute(
        update(EmailToken)
        .where(
            EmailToken.owner_id == owner_id,
            EmailToken.zweck == "passwort",
            EmailToken.used_at.is_(None),
        )
        .values(used_at=now)
    )


# --- registration ------------------------------------------------------------------------------

REGISTRIERT = {
    "hinweis": "Fast geschafft: Wir haben dir eine Mail geschickt. Bestätige darin deine Adresse "
    "und melde dich dann an."
}


@lru_cache
def registrierung_limiter() -> RateLimiter:
    """Mails to an address that already has an account: at most three per hour."""
    return RateLimiter(3, 3600)


def schon_registriert_mail(email: str) -> None:
    app = get_settings().app_origin
    mail.senden(
        email,
        "luibui: Du hast schon ein Konto",
        "Hallo,\n\nmit dieser Adresse wollte eben jemand ein neues luibui-Konto anlegen. Es gibt "
        f"aber schon eins.\n\nAnmelden: {app}/anmelden\nPasswort vergessen: "
        f"{app}/passwort-vergessen\n\nWarst du das nicht, kannst du diese Mail ignorieren; an "
        "deinem Konto ändert sich nichts.\n\n"
        "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
    )


@router.post("/registrieren", status_code=status.HTTP_202_ACCEPTED, dependencies=[AnnahmeOffen])
def registrieren(body: Registrierung, db: DbSession) -> dict[str, str]:
    """The same answer whether the address is new or already registered (no address probing).

    New address: the account (not yet logged in) and the confirmation link. Known address: a mail
    to it that there is an account already, with links to log in and to reset the password.
    Both take a password hash and a mail, so they also take about the same time.
    """
    passwort_hash = hash_password(body.passwort)
    bekannt = db.scalar(select(User.id).where(func.lower(User.email) == body.email)) is not None
    if not bekannt:
        user = User(email=body.email, password_hash=passwort_hash)
        db.add(user)
        try:
            db.flush()
        except IntegrityError:  # registered in the moment between the check and the insert
            db.rollback()
            bekannt = True
        else:
            audit(db, user.id, "konto.registriert", "user", user.id)
            _bestaetigung_senden(db, user)  # a failed mail can be requested again later
            db.commit()
    if bekannt:
        limiter = registrierung_limiter()
        if not limiter.blocked(f"email:{body.email}"):
            limiter.hit(f"email:{body.email}")
            with contextlib.suppress(mail.MailError):
                schon_registriert_mail(body.email)
    return REGISTRIERT


# --- known devices (SEC-7) --------------------------------------------------------------------
# Failed logins for an address lock that address for a while. Without more, anyone could lock
# out any account by failing on purpose. A browser that logged in successfully gets a signed
# cookie; with it, the address lock does not apply (its own counter and the IP limit do).

GERAET_COOKIE = "luibui_geraet"
GERAET_TAGE = 180


def _geraet_mac(user_id: uuid.UUID, nonce: str) -> str | None:
    try:
        schluessel = hmac_key("geraet")
    except RuntimeError:  # no MASTER_KEY (local without storage): no known devices
        return None
    return hmac.new(schluessel, f"geraet:{user_id}:{nonce}".encode(), hashlib.sha256).hexdigest()


def bekanntes_geraet(request: Request, user: User | None) -> str | None:
    """The device ID if the request carries a valid device cookie for ``user``."""
    wert = request.cookies.get(GERAET_COOKIE, "")
    teile = wert.split(".")
    if user is None or len(teile) != 3 or teile[0] != str(user.id) or len(teile[1]) > 64:
        return None
    mac = _geraet_mac(user.id, teile[1])
    return teile[1] if mac is not None and hmac.compare_digest(mac, teile[2]) else None


def geraet_merken(response: Response, user: User, nonce: str | None) -> None:
    nonce = nonce or new_secret()
    mac = _geraet_mac(user.id, nonce)
    if mac is None:
        return
    response.set_cookie(
        GERAET_COOKIE,
        f"{user.id}.{nonce}.{mac}",
        max_age=GERAET_TAGE * 86400,
        path="/api/v1/auth",
        secure=get_settings().session_cookie_secure,
        httponly=True,
        samesite="strict",
    )


ZU_VIELE_CODES = fehler(
    status.HTTP_429_TOO_MANY_REQUESTS,
    "zu_viele_versuche",
    "Zu viele falsche Codes. Bitte warte einige Minuten und versuche es dann erneut.",
)


@router.post("/anmelden")
def anmelden(body: Anmeldung, request: Request, response: Response, db: DbSession) -> Ich:
    email = body.email.strip().lower()
    client = request.client.host if request.client else "unbekannt"
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    geraet = bekanntes_geraet(request, user)
    # A known device counts its own failures instead of the address's (SEC-7).
    keys = (f"ip:{client}", f"geraet:{geraet}" if geraet else f"email:{email}")
    limiter = login_limiter()
    if limiter.blocked(*keys):
        raise fehler(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "zu_viele_versuche",
            "Zu viele Versuche, bitte später erneut",
        )
    if not verify_password(user.password_hash if user else None, body.passwort) or user is None:
        limiter.hit(*keys)
        raise fehler(
            status.HTTP_401_UNAUTHORIZED,
            "anmeldung_falsch",
            "E-Mail-Adresse oder Passwort stimmt nicht",
        )
    if user.totp_confirmed_at is not None:
        if not body.totp:
            raise fehler(
                status.HTTP_401_UNAUTHORIZED,
                "totp_erforderlich",
                "Bitte den Code aus der App angeben",
            )
        ergebnis = zweifaktor.pruefen(db, user, body.totp)
        if ergebnis is zweifaktor.Ergebnis.GESPERRT:
            raise ZU_VIELE_CODES
        if ergebnis is zweifaktor.Ergebnis.FALSCH:
            limiter.hit(*keys)
            raise fehler(status.HTTP_401_UNAUTHORIZED, "totp_falsch", "Code falsch")
    limiter.reset(keys[1])
    if password_needs_rehash(user.password_hash):
        # Hashes made with older Argon2 parameters are upgraded while the password is at hand.
        user.password_hash = hash_password(body.passwort)
    user.last_login_at = datetime.now(UTC)
    audit(db, user.id, "konto.angemeldet", "user", user.id)
    start_session(db, response, user)
    geraet_merken(response, user, geraet)
    db.commit()
    return _ich(user)


@router.post("/abmelden", status_code=status.HTTP_204_NO_CONTENT)
def abmelden(caller: CurrentCaller, response: Response, db: DbSession) -> None:
    end_session(db, response, caller)
    db.commit()


@router.get("/ich")
def ich(caller: CurrentCaller) -> Ich:
    return _ich(caller.user)


# --- two-factor ------------------------------------------------------------------------------


class TotpEinrichtung(BaseModel):
    secret: str
    uri: str
    qr: list[str]
    """QR code of ``uri`` as rows of '1' (dark) and '0', drawn by the web UI as SVG rectangles."""


def qr_zeilen(text: str) -> list[str]:
    """Module matrix of a QR code (error correction M). reportlab is already there for the PDFs."""
    qr = qrencoder.QRCode(None, qrencoder.QRErrorCorrectLevel.M)
    qr.addData(text)
    qr.make()
    n = qr.getModuleCount()
    return ["".join("1" if qr.isDark(r, c) else "0" for c in range(n)) for r in range(n)]


class TotpCode(BaseModel):
    code: str = Field(max_length=10)


class TotpAus(BaseModel):
    passwort: str = Field(max_length=PASSWORD_MAX)
    code: str = Field(max_length=10)


@router.post("/totp/einrichten")
def totp_einrichten(caller: SessionCaller, db: DbSession) -> TotpEinrichtung:
    """Start (or restart) setup. Takes effect only after ``/totp/bestaetigen``."""
    user = db.merge(caller.user)
    if user.totp_confirmed_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Zwei-Faktor-Anmeldung ist bereits aktiv")
    secret = new_totp_secret()
    user.totp_secret_enc = encrypt_totp_secret(user.id, secret)
    user.totp_letzter_schritt = None
    user.totp_fehlversuche = 0
    user.totp_gesperrt_bis = None
    db.commit()
    uri = totp_uri(secret, user.email)
    return TotpEinrichtung(secret=secret, uri=uri, qr=qr_zeilen(uri))


@router.post("/totp/bestaetigen")
def totp_bestaetigen(body: TotpCode, caller: SessionCaller, db: DbSession) -> Ich:
    user = db.merge(caller.user)
    secret = decrypt_totp_secret(user.id, user.totp_secret_enc) if user.totp_secret_enc else None
    if user.totp_confirmed_at is not None or secret is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Keine Einrichtung offen")
    schritt = totp_schritt(secret, body.code)
    if schritt is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Code falsch")
    user.totp_letzter_schritt = schritt  # the setup code does not log in a second time
    user.totp_confirmed_at = datetime.now(UTC)
    # Sessions opened with the password alone end; this one stays (SEC-5).
    andere = delete(UserSession).where(UserSession.owner_id == user.id)
    if caller.session_id is not None:
        andere = andere.where(UserSession.id != caller.session_id)
    db.execute(andere)
    audit(db, user.id, "konto.totp_aktiviert", "user", user.id)
    db.commit()
    return _ich(user)


@router.post("/totp/deaktivieren")
def totp_deaktivieren(body: TotpAus, caller: SessionCaller, db: DbSession) -> Ich:
    user = db.merge(caller.user)
    secret = decrypt_totp_secret(user.id, user.totp_secret_enc) if user.totp_secret_enc else None
    if user.totp_confirmed_at is None or secret is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Zwei-Faktor-Anmeldung ist nicht aktiv")
    if not verify_password(user.password_hash, body.passwort):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Passwort oder Code falsch")
    ergebnis = zweifaktor.pruefen(db, user, body.code)
    if ergebnis is zweifaktor.Ergebnis.GESPERRT:
        raise ZU_VIELE_CODES
    if ergebnis is not zweifaktor.Ergebnis.OK:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Passwort oder Code falsch")
    user.totp_secret_enc = None
    user.totp_confirmed_at = None
    audit(db, user.id, "konto.totp_deaktiviert", "user", user.id)
    db.commit()
    return _ich(user)
