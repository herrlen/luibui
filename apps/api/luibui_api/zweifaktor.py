"""Checking a two-factor code: once per code, growing waits, a mail on repeated failures (SEC-6).

Whoever reaches the code step already knows the password. So:
- a code is accepted only once and never after a newer one (``users.totp_letzter_schritt``);
- after ``FREI`` wrong codes in a row every further one doubles the wait (30 s, 1 min, 2 min …,
  at most an hour), during which no code is checked at all;
- at ``MAIL_BEI`` wrong codes the account's address gets a mail: someone knows the password.
The row is locked while checking, so two parallel requests cannot use the same code.
"""

import contextlib
from datetime import UTC, datetime, timedelta
from enum import StrEnum

from sqlalchemy.orm import Session

from luibui_api import mail
from luibui_api.audit import audit
from luibui_api.models import User
from luibui_api.security import decrypt_totp_secret, totp_schritt
from luibui_api.settings import get_settings

FREI = 5
"""Wrong codes before the waits start."""
MAX_WARTEN_SEKUNDEN = 3600
MAIL_BEI = (5, 20)


class Ergebnis(StrEnum):
    OK = "ok"
    FALSCH = "falsch"
    GESPERRT = "gesperrt"


def wartezeit(fehlversuche: int) -> timedelta | None:
    if fehlversuche < FREI:
        return None
    return timedelta(seconds=min(MAX_WARTEN_SEKUNDEN, 30 * 2 ** (fehlversuche - FREI)))


def _warnung(user: User, anzahl: int) -> None:
    app = get_settings().app_origin
    mail.senden(
        user.email,
        "luibui: Falsche Codes bei der Anmeldung",
        "Hallo,\n\nbei deinem luibui-Konto wurde das richtige Passwort eingegeben, danach aber "
        f"{anzahl}-mal ein falscher Code aus der Authenticator-App.\n\n"
        "Warst du das nicht, kennt jemand dein Passwort. Ändere es bitte sofort und widerrufe "
        f"dabei deine API-Tokens: {app}/konto\n\nBis zum nächsten Versuch vergeht jetzt jedes "
        "Mal mehr Zeit; der richtige Code hebt das auf.\n\n"
        "-- \nluibui · luibui.com · Diese Mail wurde automatisch verschickt.\n",
    )


def pruefen(db: Session, user: User, code: str | None) -> Ergebnis:
    """Check ``code`` for ``user`` (two-factor active). Commits the outcome either way: a used
    code stays used, and the caller answers a failure with an error."""
    db.refresh(user, with_for_update=True)
    now = datetime.now(UTC)
    if user.totp_gesperrt_bis is not None and user.totp_gesperrt_bis > now:
        return Ergebnis.GESPERRT
    secret = decrypt_totp_secret(user.id, user.totp_secret_enc or b"")
    schritt = (
        totp_schritt(secret, code, nach=user.totp_letzter_schritt) if secret and code else None
    )
    if schritt is not None:
        user.totp_letzter_schritt = schritt
        user.totp_fehlversuche = 0
        user.totp_gesperrt_bis = None
        db.commit()  # used up even if the request fails later
        return Ergebnis.OK
    user.totp_fehlversuche += 1
    anzahl = user.totp_fehlversuche
    warten = wartezeit(anzahl)
    user.totp_gesperrt_bis = now + warten if warten is not None else None
    audit(db, user.id, "konto.totp_falsch", "user", user.id, fehlversuche=anzahl)
    db.commit()
    if anzahl in MAIL_BEI:
        with contextlib.suppress(mail.MailError):
            _warnung(user, anzahl)
    return Ergebnis.FALSCH
