"""Change MASTER_KEY without losing stored data (SEC-14).

``MASTER_KEY`` never encrypts files itself: it wraps small secrets that sit in the database (one
data key per project and per register package, webhook secrets, TOTP secrets). This command unwraps
each of them with ``MASTER_KEY_OLD`` and wraps it again with ``MASTER_KEY``, all in one transaction:
either every value is re-wrapped or nothing changes. Files on the volume stay as they are, because
their data keys stay the same (a full re-encryption with fresh data keys is a separate step,
docs/restore.md, "Schlüsselwechsel").

Idempotent: a value that already opens with the new key is left alone, so the command can run on
every API start while ``MASTER_KEY_OLD`` is set (docker-entrypoint.sh). A value that opens with
neither key aborts the whole run and changes nothing. Only counts are logged, never keys, IDs or
values.

    python -m luibui_api.schluesselwechsel [--probelauf]
"""

import argparse
import logging
import sys
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import Connection, Table, create_engine, select, update

from luibui_api.models import Package, Project, User
from luibui_api.routes.webhooks import _kontext as _webhook_kontext
from luibui_api.security import _totp_context
from luibui_api.settings import get_settings
from luibui_api.storage import parse_master_key
from luibui_api.storage.crypto import DecryptionError, unwrap_key, wrap_key

log = logging.getLogger("luibui_api.schluesselwechsel")


class SchluesselwechselError(Exception):
    """The run was refused or aborted; nothing was written. The message holds no secret."""


@dataclass(frozen=True, slots=True)
class Feld:
    """A column holding a value wrapped with MASTER_KEY, and the AAD context it is bound to."""

    tabelle: Table
    spalte: str
    kontext: Callable[[uuid.UUID], str]

    @property
    def name(self) -> str:
        return f"{self.tabelle.name}.{self.spalte}"


# The contexts come from the code that writes the values, so they cannot drift apart. A test
# checks that every *_enc column of the models is listed here.
FELDER: tuple[Feld, ...] = (
    Feld(Project.__table__, "data_key_enc", str),  # type: ignore[arg-type]
    Feld(Package.__table__, "data_key_enc", str),  # type: ignore[arg-type]
    Feld(Project.__table__, "webhook_secret_enc", _webhook_kontext),  # type: ignore[arg-type]
    Feld(User.__table__, "totp_secret_enc", _totp_context),  # type: ignore[arg-type]
)


@dataclass(slots=True)
class Zaehler:
    umgeschluesselt: int = 0
    """Re-wrapped with the new key (in a dry run: would be)."""
    schon_neu: int = 0
    """Already opened with the new key and were left alone."""
    unlesbar: int = 0
    """Opened with neither key."""


@dataclass(slots=True)
class Ergebnis:
    probelauf: bool
    felder: dict[str, Zaehler] = field(default_factory=dict)

    @property
    def umgeschluesselt(self) -> int:
        return sum(z.umgeschluesselt for z in self.felder.values())

    @property
    def unlesbar(self) -> int:
        return sum(z.unlesbar for z in self.felder.values())


def _feld(conn: Connection, f: Feld, alt: bytes, neu: bytes, probelauf: bool) -> Zaehler:
    t = f.tabelle
    spalte = t.c[f.spalte]
    abfrage = select(t.c.id, spalte).where(spalte.is_not(None)).order_by(t.c.id)
    if not probelauf:
        abfrage = abfrage.with_for_update()  # nobody changes these rows until we commit
    z = Zaehler()
    for row_id, wert in conn.execute(abfrage).all():
        kontext = f.kontext(row_id)
        try:
            unwrap_key(neu, wert, kontext)
        except DecryptionError:
            pass
        else:
            z.schon_neu += 1
            continue
        try:
            klar = unwrap_key(alt, wert, kontext)
        except DecryptionError:
            z.unlesbar += 1
            continue
        neuer_wert = wrap_key(neu, klar, kontext)
        if not probelauf:
            werte: dict[str, Any] = {f.spalte: neuer_wert}
            if "updated_at" in t.c:
                werte["updated_at"] = t.c.updated_at  # a key change is not a change by the user
            conn.execute(update(t).where(t.c.id == row_id).values(werte))
        z.umgeschluesselt += 1
    return z


def umschluesseln(conn: Connection, alt: bytes, neu: bytes, *, probelauf: bool) -> Ergebnis:
    """Re-wrap every value in ``FELDER`` on ``conn``. The caller owns the transaction: commit
    after a normal return, roll back on an exception (and always in a dry run).

    Raises ``SchluesselwechselError`` if the keys are equal or any value opens with neither key;
    the counts are logged first, so the operator sees how many and in which column.
    """
    if alt == neu:
        raise SchluesselwechselError("MASTER_KEY_OLD und MASTER_KEY sind gleich")
    ergebnis = Ergebnis(probelauf=probelauf)
    for f in FELDER:
        ergebnis.felder[f.name] = _feld(conn, f, alt, neu, probelauf)
    _protokoll(ergebnis)
    if ergebnis.unlesbar:
        raise SchluesselwechselError(
            f"{ergebnis.unlesbar} Werte passen weder zu MASTER_KEY_OLD noch zu MASTER_KEY; "
            "nichts geändert"
        )
    return ergebnis


def _protokoll(ergebnis: Ergebnis) -> None:
    art = "Probelauf" if ergebnis.probelauf else "Schlüsselwechsel"
    for name, z in ergebnis.felder.items():
        log.info(
            "%s %s: %d umzuschlüsseln, %d schon neu, %d unlesbar",
            art,
            name,
            z.umgeschluesselt,
            z.schon_neu,
            z.unlesbar,
        )


def _schluessel() -> tuple[bytes, bytes]:
    settings = get_settings()
    if settings.master_key_old is None or not settings.master_key_old.get_secret_value():
        raise SchluesselwechselError("MASTER_KEY_OLD ist nicht gesetzt")
    if settings.master_key is None or not settings.master_key.get_secret_value():
        raise SchluesselwechselError("MASTER_KEY ist nicht gesetzt")
    try:
        alt = parse_master_key(settings.master_key_old.get_secret_value())
    except ValueError:  # never the value itself
        raise SchluesselwechselError("MASTER_KEY_OLD ist kein gültiger Schlüssel") from None
    try:
        neu = parse_master_key(settings.master_key.get_secret_value())
    except ValueError:
        raise SchluesselwechselError("MASTER_KEY ist kein gültiger Schlüssel") from None
    return alt, neu


def ausfuehren(*, probelauf: bool) -> Ergebnis:
    alt, neu = _schluessel()
    engine = create_engine(get_settings().database_url.get_secret_value())
    try:
        if probelauf:
            with engine.connect() as conn:
                try:
                    return umschluesseln(conn, alt, neu, probelauf=True)
                finally:
                    conn.rollback()
        with engine.begin() as conn:  # commit only if every value was re-wrapped
            return umschluesseln(conn, alt, neu, probelauf=False)
    finally:
        engine.dispose()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    parser = argparse.ArgumentParser(
        prog="python -m luibui_api.schluesselwechsel",
        description="Verschlüsselt alle mit MASTER_KEY_OLD verschlüsselten Schlüssel in der "
        "Datenbank neu mit MASTER_KEY (eine Transaktion, wiederholbar).",
    )
    parser.add_argument(
        "--probelauf",
        "--dry-run",
        action="store_true",
        help="nur zählen, nichts schreiben",
    )
    args = parser.parse_args(argv)
    try:
        ergebnis = ausfuehren(probelauf=args.probelauf)
    except SchluesselwechselError as exc:
        log.error("Schlüsselwechsel abgebrochen: %s", exc)
        return 1
    if args.probelauf:
        log.info("Probelauf: %d Werte wären umzuschlüsseln", ergebnis.umgeschluesselt)
    else:
        log.info("Schlüsselwechsel fertig: %d Werte umgeschlüsselt", ergebnis.umgeschluesselt)
    return 0


if __name__ == "__main__":
    sys.exit(main())
