"""Re-encrypt stored secrets to the current master key (SECURITY.md, key rotation).

Affects every value wrapped with ``storage.crypto.wrap_key``: the data keys of projects and
packages, TOTP secrets and webhook secrets. Values in the legacy format (``LBK1``) or under an
older key ID become ``v1:<MASTER_KEY_ID>:…``; values that already are stay untouched, so a second
run changes nothing. Files on the volume are not touched: they are encrypted with the data keys,
which stay the same.

    python -m luibui_api.schluessel_migration --dry-run
    python -m luibui_api.schluessel_migration --backup-vorhanden

Before a real run: a fresh, tested database backup (docs/restore.md), and every key that may
have been used so far in ``MASTER_KEY`` or ``MASTER_KEYS_ALT``. Keep the old keys in
``MASTER_KEYS_ALT`` until the run reported no errors; until then everything stays readable.
One transaction: if a single value cannot be decrypted, nothing is written.
"""

import argparse
import sys
import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from luibui_api.db import _sessionmaker
from luibui_api.models import Package, Project, User
from luibui_api.routes.webhooks import webhook_kontext
from luibui_api.security import totp_context
from luibui_api.storage import keyring
from luibui_api.storage.crypto import DecryptionError, Keyring, needs_rewrap, unwrap_key, wrap_key


@dataclass(frozen=True, slots=True)
class Spalte:
    model: type[User] | type[Project] | type[Package]
    attr: str
    kontext: Callable[[uuid.UUID], str]


SPALTEN: tuple[Spalte, ...] = (
    Spalte(User, "totp_secret_enc", totp_context),
    Spalte(Project, "data_key_enc", str),
    Spalte(Project, "webhook_secret_enc", webhook_kontext),
    Spalte(Package, "data_key_enc", str),
)


@dataclass
class Bericht:
    geprueft: int = 0
    neu_verschluesselt: int = 0
    fehler: list[str] = field(default_factory=list)
    """``table.column:id`` of values that could not be decrypted (never the value)."""


def umschluesseln(keys: Keyring, wert: bytes, kontext: str) -> bytes | None:
    """The value under the current key, or None when it already is."""
    if not needs_rewrap(keys, wert):
        return None
    return wrap_key(keys, unwrap_key(keys, wert, kontext), kontext)


def migrieren(db: Session, keys: Keyring, *, dry_run: bool) -> Bericht:
    bericht = Bericht()
    for spalte in SPALTEN:
        name = f"{spalte.model.__tablename__}.{spalte.attr}"
        model = spalte.model
        wert_spalte = getattr(model, spalte.attr)
        zeilen = db.execute(
            select(model.id, wert_spalte).where(wert_spalte.is_not(None)).with_for_update()
        ).all()
        for zeilen_id, wert in zeilen:
            bericht.geprueft += 1
            try:
                neu = umschluesseln(keys, bytes(wert), spalte.kontext(zeilen_id))
            except DecryptionError:
                bericht.fehler.append(f"{name}:{zeilen_id}")
                continue
            if neu is not None:
                bericht.neu_verschluesselt += 1
                if not dry_run:
                    db.execute(
                        update(model).where(model.id == zeilen_id).values({spalte.attr: neu})
                    )
    if dry_run or bericht.fehler:
        db.rollback()
    else:
        db.commit()
    return bericht


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0] if __doc__ else None)
    gruppe = parser.add_mutually_exclusive_group(required=True)
    gruppe.add_argument("--dry-run", action="store_true", help="nur zählen, nichts schreiben")
    gruppe.add_argument(
        "--backup-vorhanden",
        action="store_true",
        help="schreiben; bestätigt ein frisches, geprüftes Datenbank-Backup",
    )
    args = parser.parse_args(argv)
    keys = keyring()
    with _sessionmaker()() as db:
        bericht = migrieren(db, keys, dry_run=args.dry_run)
    modus = "Probelauf" if args.dry_run else "Migration"
    print(
        f"{modus}: {bericht.geprueft} Werte geprüft, {bericht.neu_verschluesselt} "
        f"{'würden' if args.dry_run else 'wurden'} neu verschlüsselt (Schlüssel "
        f"{keys.current_id}), {len(bericht.fehler)} nicht entschlüsselbar."
    )
    for eintrag in bericht.fehler:
        print(f"  nicht entschlüsselbar: {eintrag}")
    if bericht.fehler:
        print("Nichts geschrieben. Fehlt ein alter Schlüssel in MASTER_KEYS_ALT?")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
