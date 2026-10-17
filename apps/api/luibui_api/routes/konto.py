"""Account: storage used, password change, data export and deletion (S2-10; DSGVO Art. 15, 17, 20).

Export, deletion and the password change need a browser session (never an API token), the
password and, with two-factor login, the code. The export is a ZIP with everything stored about
the account: account data, sessions and tokens (no secrets or hashes), credit, purchases, the own
audit log, projects with their reports and the stored files, decrypted, streamed while it is
built. Deleting removes the account with all projects, reports and the encrypted files on the
volume. Receipts stay for ten years (§ 147 AO), without the account link.
"""

import io
import json
import re
import uuid
import zipfile
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from luibui_api import benachrichtigung, mail, zweifaktor
from luibui_api.audit import audit
from luibui_api.auth import DbSession, SessionCaller, cookie_name
from luibui_api.errors import fehler
from luibui_api.models import (
    AuditLog,
    CreditEntry,
    EmailToken,
    FindingStatus,
    Payment,
    Project,
    ProjectVersion,
    Scan,
    StoredFile,
    Token,
    User,
    UserSession,
)
from luibui_api.routes.auth import (
    BESTAETIGUNG_STUNDEN,
    ZU_VIELE_CODES,
    Passwort,
    bestaetigung_limiter,
    email_normalisieren,
    login_limiter,
    reset_limiter,
    reset_link_anlegen,
    reset_links_entwerten,
    reset_mail_senden,
    tokens_widerrufen,
)
from luibui_api.security import (
    PASSWORD_MAX,
    hash_password,
    new_secret,
    sha256_hex,
    verify_password,
)
from luibui_api.settings import get_settings
from luibui_api.storage import blob_store, project_data_key

router = APIRouter(prefix="/api/v1/konto", tags=["konto"])

LOESCHWORT = "LÖSCHEN"


class Nachweis(BaseModel):
    passwort: str = Field(max_length=PASSWORD_MAX)
    code: str | None = Field(default=None, max_length=10)


class Loeschen(Nachweis):
    bestaetigung: str = Field(max_length=20)


def _pruefen(db: DbSession, user: User, body: Nachweis) -> None:
    """Password and, if active, the two-factor code; failures count like failed logins."""
    limiter = login_limiter()
    key = f"konto:{user.id}"
    if limiter.blocked(key):
        raise fehler(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "zu_viele_versuche",
            "Zu viele Versuche, bitte später",
        )
    ok = verify_password(user.password_hash, body.passwort)
    if ok and user.totp_confirmed_at is not None:
        ergebnis = zweifaktor.pruefen(db, user, body.code)
        if ergebnis is zweifaktor.Ergebnis.GESPERRT:
            raise ZU_VIELE_CODES
        ok = ergebnis is zweifaktor.Ergebnis.OK
    if not ok:
        limiter.hit(key)
        raise fehler(status.HTTP_400_BAD_REQUEST, "nachweis_falsch", "Passwort oder Code falsch")
    limiter.reset(key)


# --- storage and password ----------------------------------------------------------------------


class Speicher(BaseModel):
    belegt: int
    grenze: int


@router.get("/speicher")
def speicher(caller: SessionCaller, db: DbSession) -> Speicher:
    """Bytes of stored project files, counted like the quota check on upload."""
    belegt = db.scalar(
        select(func.coalesce(func.sum(StoredFile.size), 0)).where(
            StoredFile.owner_id == caller.user.id
        )
    )
    return Speicher(belegt=int(belegt or 0), grenze=get_settings().account_quota_bytes)


class PasswortAendern(Nachweis):
    neu: Passwort
    tokens_widerrufen: bool = False
    """Also revoke every API token (UI: for when the old password may be known to others)."""


@router.post("/passwort")
def passwort_aendern(
    body: PasswortAendern, caller: SessionCaller, db: DbSession
) -> dict[str, bool | int]:
    """Needs the current password (and code). Ends every other session, keeps this one; open
    reset links stop working; API tokens only on request (``tokens_widerrufen``)."""
    user = db.merge(caller.user)
    _pruefen(db, user, body)
    now = datetime.now(UTC)
    user.password_hash = hash_password(body.neu)
    andere = delete(UserSession).where(UserSession.owner_id == user.id)
    if caller.session_id is not None:
        andere = andere.where(UserSession.id != caller.session_id)
    db.execute(andere)
    reset_links_entwerten(db, user.id, now)
    widerrufen = tokens_widerrufen(db, user.id, now) if body.tokens_widerrufen else 0
    audit(db, user.id, "konto.passwort_geaendert", "user", user.id, tokens_widerrufen=widerrufen)
    db.commit()
    return {"geaendert": True, "tokens_widerrufen": widerrufen}


@router.post("/passwort-zuruecksetzen", status_code=status.HTTP_202_ACCEPTED)
def passwort_zuruecksetzen(caller: SessionCaller, db: DbSession) -> dict[str, bool]:
    """Mail a reset link to the account's own address, for a user who no longer knows the
    current password but is still logged in. Needs a browser session, no password: the link only
    ever goes to the stored address. Shares the limit with ``/auth/passwort-vergessen``. Setting
    the new password via the link ends every session, like the forgotten-password flow."""
    user = db.merge(caller.user)
    limiter = reset_limiter()
    keys = (f"email:{user.email.lower()}", f"user:{user.id}")
    if limiter.blocked(*keys):
        raise fehler(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "zu_viele_mails",
            "Höchstens drei Mails pro Stunde. Bitte schau auch im Spam-Ordner nach.",
        )
    limiter.hit(*keys)
    secret = reset_link_anlegen(db, user)
    db.commit()
    try:
        reset_mail_senden(user.email, secret)
    except mail.MailError:
        raise fehler(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "mail_fehlgeschlagen",
            "Die Mail konnte gerade nicht verschickt werden. Bitte später erneut.",
        ) from None
    return {"gesendet": True}


class EmailAendern(Nachweis):
    neu: str = Field(max_length=320)

    _norm = field_validator("neu")(email_normalisieren)


@router.post("/email", status_code=status.HTTP_202_ACCEPTED)
def email_aendern(body: EmailAendern, caller: SessionCaller, db: DbSession) -> dict[str, str]:
    """First half of an address change: a link to the NEW address, which becomes the account's
    only after the click (``/auth/email-bestaetigen``). The answer is the same whether or not the
    address already has an account, so nobody can probe addresses with it."""
    user = db.merge(caller.user)
    _pruefen(db, user, body)
    if body.neu == user.email.lower():
        raise fehler(status.HTTP_400_BAD_REQUEST, "gleiche_adresse", "Das ist schon deine Adresse")
    limiter = bestaetigung_limiter()
    if limiter.blocked(f"email:{user.id}"):
        raise fehler(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "zu_viele_mails",
            "Höchstens drei Mails pro Stunde. Bitte schau auch im Spam-Ordner nach.",
        )
    limiter.hit(f"email:{user.id}")
    now = datetime.now(UTC)
    offene = select(EmailToken).where(
        EmailToken.owner_id == user.id, EmailToken.zweck == "email", EmailToken.used_at.is_(None)
    )
    for alt in db.scalars(offene):
        alt.used_at = now  # only the newest link works
    antwort = {
        "hinweis": f"Wir haben einen Link an {body.neu} geschickt. Erst mit dem Klick "
        "darauf wird die Adresse geändert."
    }
    vergeben = db.scalar(select(User.id).where(func.lower(User.email) == body.neu))
    audit(db, user.id, "konto.email_aenderung_angefordert", "user", user.id)
    if vergeben is not None:
        db.commit()
        return antwort
    secret = new_secret()
    db.add(
        EmailToken(
            owner_id=user.id,
            secret_hash=sha256_hex(secret),
            zweck="email",
            neue_email=body.neu,
            expires_at=now + timedelta(hours=BESTAETIGUNG_STUNDEN),
        )
    )
    db.commit()
    link = f"{get_settings().app_origin}/email-aendern?token={secret}"
    try:
        mail.senden(
            body.neu,
            "luibui: Bitte bestätige deine neue E-Mail-Adresse",
            "Hallo,\n\nfür ein luibui-Konto soll diese Adresse die neue Anmelde-Adresse werden. "
            f"Bestätige das mit diesem Link:\n\n{link}\n\nDer Link gilt {BESTAETIGUNG_STUNDEN} "
            "Stunden und nur einmal. Bis dahin bleibt die bisherige Adresse gültig.\n\n"
            "Hast du das nicht veranlasst, kannst du diese Mail ignorieren.\n\n"
            "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
        )
    except mail.MailError:
        raise fehler(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "mail_fehlgeschlagen",
            "Die Mail konnte gerade nicht verschickt werden. Bitte später erneut.",
        ) from None
    return antwort


class Benachrichtigungen(BaseModel):
    einstellungen: dict[str, bool]
    beschreibungen: dict[str, str]


@router.get("/benachrichtigungen")
def benachrichtigungen(caller: SessionCaller) -> Benachrichtigungen:
    return Benachrichtigungen(
        einstellungen=benachrichtigung.einstellungen(caller.user),
        beschreibungen=benachrichtigung.ARTEN,
    )


@router.post("/benachrichtigungen")
def benachrichtigungen_setzen(
    body: dict[str, bool], caller: SessionCaller, db: DbSession
) -> Benachrichtigungen:
    """Only known kinds; unknown keys are ignored."""
    user = db.merge(caller.user)
    aktuell = benachrichtigung.einstellungen(user)
    user.benachrichtigungen = {
        art: bool(body.get(art, aktuell[art])) for art in benachrichtigung.ARTEN
    }
    db.commit()
    return Benachrichtigungen(
        einstellungen=benachrichtigung.einstellungen(user),
        beschreibungen=benachrichtigung.ARTEN,
    )


# --- export ------------------------------------------------------------------------------------


def _iso(value: datetime | None) -> str | None:
    return value.astimezone(UTC).isoformat(timespec="seconds") if value else None


def _name(text: str) -> str:
    """A safe folder name inside the ZIP."""
    return re.sub(r"[^\w.\- ]", "_", text).strip(". ")[:80] or "projekt"


def _konto(db: DbSession, user: User) -> dict[str, Any]:
    uid = user.id
    return {
        "konto": {
            "id": str(uid),
            "email": user.email,
            "registriert_am": _iso(user.created_at),
            "email_bestaetigt_am": _iso(user.email_verified_at),
            "letzte_anmeldung": _iso(user.last_login_at),
            "zwei_faktor_aktiv": user.totp_confirmed_at is not None,
        },
        "sitzungen": [
            {"angelegt": _iso(s.created_at), "zuletzt": _iso(s.last_seen_at),
             "gueltig_bis": _iso(s.expires_at)}
            for s in db.scalars(select(UserSession).where(UserSession.owner_id == uid))
        ],
        "api_tokens": [
            {"name": t.name, "anfang": t.prefix, "rechte": t.scopes, "angelegt": _iso(t.created_at),
             "zuletzt_benutzt": _iso(t.last_used_at), "gueltig_bis": _iso(t.expires_at),
             "widerrufen": _iso(t.revoked_at)}
            for t in db.scalars(select(Token).where(Token.owner_id == uid))
        ],
        "guthaben": [
            {"datum": _iso(c.created_at), "aenderung": c.delta, "grund": c.grund}
            for c in db.scalars(select(CreditEntry).where(CreditEntry.owner_id == uid))
        ],
        "kaeufe": [
            {"belegnummer": p.belegnummer, "paket": p.paket, "pruefungen": p.pruefungen,
             "betrag_cent": p.betrag_cent, "waehrung": p.waehrung, "status": p.status,
             "angelegt": _iso(p.created_at), "bezahlt_am": _iso(p.bezahlt_am)}
            for p in db.scalars(select(Payment).where(Payment.owner_id == uid))
        ],
        "protokoll": [
            {"datum": _iso(a.created_at), "aktion": a.action, "art": a.resource_type,
             "id": str(a.resource_id) if a.resource_id else None}
            for a in db.scalars(
                select(AuditLog).where(AuditLog.actor_id == uid).order_by(AuditLog.created_at)
            )
        ],
    }  # fmt: skip


def _scan(s: Scan) -> dict[str, Any]:
    return {
        "id": str(s.id),
        "angelegt": _iso(s.created_at),
        "fertig": _iso(s.finished_at),
        "status": s.status,
        "scan_art": s.scan_art,
        "per_link_geteilt": s.share_token_hash is not None,
        "bericht": s.report,
    }


@dataclass(frozen=True, slots=True)
class _Datei:
    name: str
    storage_key: str
    data_key: bytes


@dataclass(slots=True)
class _Plan:
    """Everything the export needs from the database, read before streaming starts: the
    response is sent after the request's database session may already be closed."""

    json: list[tuple[str, Any]] = field(default_factory=list)
    dateien: list[_Datei] = field(default_factory=list)


def _plan(db: DbSession, user: User) -> _Plan:
    uid = user.id
    plan = _Plan()
    plan.json.append(("konto.json", _konto(db, user)))
    einzeln = db.scalars(
        select(Scan)
        .join(Project, Scan.project_id == Project.id)
        .where(Scan.owner_id == uid, Project.is_einzelpruefungen)
    )
    plan.json.append(("einzelpruefungen.json", [_scan(s) for s in einzeln]))
    for p in db.scalars(select(Project).where(Project.owner_id == uid)):
        if p.is_einzelpruefungen:
            continue
        ordner = f"projekte/{_name(p.name)}-{str(p.id)[:8]}"
        versionen = list(
            db.scalars(select(ProjectVersion).where(ProjectVersion.project_id == p.id))
        )
        status_liste = db.scalars(select(FindingStatus).where(FindingStatus.project_id == p.id))
        plan.json.append((f"{ordner}/projekt.json", {
            "name": p.name, "typ": p.typ, "quelle": p.quelle, "git_url": p.git_url,
            "angelegt": _iso(p.created_at), "nach_pruefung_loeschen": p.delete_files_after_scan,
            "versionen": [{"nummer": v.number, "angelegt": _iso(v.created_at),
                           "dateien": v.file_count, "bytes": v.bytes} for v in versionen],
            "befund_status": [{"fingerprint": f.fingerprint, "status": f.status,
                               "begruendung": f.begruendung, "moderation": f.moderation,
                               "moderation_notiz": f.moderation_notiz} for f in status_liste],
        }))  # fmt: skip
        scans = db.scalars(select(Scan).where(Scan.project_id == p.id))
        plan.json.append((f"{ordner}/pruefungen.json", [_scan(s) for s in scans]))
        if p.data_key_enc is None:
            continue
        data_key, _ = project_data_key(p.id, p.data_key_enc)
        for v in versionen:
            for f in db.scalars(select(StoredFile).where(StoredFile.version_id == v.id)):
                name = f"{ordner}/dateien/v{v.number}/{f.path}"
                plan.dateien.append(_Datei(name, f.storage_key, data_key))
    return plan


class _Puffer(io.RawIOBase):
    """A write-only stream: zipfile writes into it, the response takes the bytes out."""

    def __init__(self) -> None:
        self._teile: list[bytes] = []

    def writable(self) -> bool:
        return True

    def write(self, b: Any) -> int:
        self._teile.append(bytes(b))
        return len(b)

    def abholen(self) -> bytes:
        daten = b"".join(self._teile)
        self._teile.clear()
        return daten


def _zip_strom(plan: _Plan) -> Iterator[bytes]:
    """The ZIP piece by piece, so data keeps flowing (the web proxy gives up after 30 s of
    silence) and nothing is kept on disk. zipfile supports streams without seek since 3.5."""
    puffer = _Puffer()
    with zipfile.ZipFile(puffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, daten in plan.json:
            zf.writestr(name, json.dumps(daten, ensure_ascii=False, indent=2, default=str))
            yield puffer.abholen()
        for datei in plan.dateien:
            with zf.open(datei.name, "w") as out:
                for teil in blob_store().open(datei.storage_key, datei.data_key):
                    out.write(teil)
                    if chunk := puffer.abholen():
                        yield chunk
    yield puffer.abholen()


@router.post("/export")
def export(body: Nachweis, caller: SessionCaller, db: DbSession) -> StreamingResponse:
    user = db.merge(caller.user)
    _pruefen(db, user, body)
    plan = _plan(db, user)
    audit(db, user.id, "konto.exportiert", "user", user.id)
    db.commit()
    name = f"luibui-export-{date.today().isoformat()}.zip"
    return StreamingResponse(
        _zip_strom(plan),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


# --- delete ------------------------------------------------------------------------------------


@router.post("/loeschen", status_code=status.HTTP_204_NO_CONTENT)
def loeschen(body: Loeschen, response: Response, caller: SessionCaller, db: DbSession) -> None:
    user = db.merge(caller.user)
    _pruefen(db, user, body)
    if body.bestaetigung.strip() != LOESCHWORT:
        raise fehler(
            status.HTTP_400_BAD_REQUEST, "bestaetigung_fehlt", f"Bitte „{LOESCHWORT}“ eintippen"
        )
    uid: uuid.UUID = user.id
    keys = list(db.scalars(select(StoredFile.storage_key).where(StoredFile.owner_id == uid)))
    db.delete(user)  # the database cascades: projects, versions, scans, findings, tokens …
    audit(db, None, "konto.geloescht", "user", uid)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise fehler(
            status.HTTP_409_CONFLICT,
            "veroeffentlicht",
            "Veröffentlichte Pakete verweisen auf Prüfungen dieses Kontos. "
            "Bitte zuerst zurückziehen.",
        ) from None
    # Only after the commit: a failed commit must not leave records without their files.
    for key in keys:
        blob_store().delete(key)
    response.delete_cookie(cookie_name(), path="/", secure=get_settings().session_cookie_secure)
