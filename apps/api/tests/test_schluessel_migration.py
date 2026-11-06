"""Key rotation: the migration re-encrypts legacy and old-key values, idempotent, dry run first."""

import base64
import os
import uuid

import pytest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import create_engine, text

from luibui_api import schluessel_migration
from luibui_api.db import _sessionmaker
from luibui_api.security import totp_context
from luibui_api.storage.crypto import Keyring, unwrap_key

from .conftest import MASTER_KEY_B64, Api

pytestmark = pytest.mark.db

MASTER = base64.b64decode(MASTER_KEY_B64)


def _legacy(kontext: str, klartext: bytes) -> bytes:
    nonce = os.urandom(12)
    return b"LBK1" + nonce + AESGCM(MASTER).encrypt(nonce, klartext, b"dk:" + kontext.encode())


def _totp_werte(url: str) -> dict[str, bytes]:
    engine = create_engine(url)
    with engine.connect() as conn:
        zeilen = conn.execute(text("SELECT email, totp_secret_enc FROM users")).all()
    engine.dispose()
    return {z[0]: bytes(z[1]) for z in zeilen if z[1] is not None}


def _setzen(url: str, email: str, wert: bytes) -> None:
    engine = create_engine(url)
    with engine.begin() as conn:
        uid = conn.execute(text("SELECT id FROM users WHERE email = :e"), {"e": email}).scalar_one()
        conn.execute(
            text("UPDATE users SET totp_secret_enc = :w WHERE id = :i"), {"w": wert, "i": uid}
        )
    engine.dispose()


def _id(url: str, email: str) -> str:
    engine = create_engine(url)
    with engine.connect() as conn:
        uid = conn.execute(text("SELECT id FROM users WHERE email = :e"), {"e": email}).scalar_one()
    engine.dispose()
    return str(uid)


def test_legacy_values_are_re_encrypted_once(api: Api, _migrated: str) -> None:
    api.user("anna@example.org")
    uid = _id(_migrated, "anna@example.org")
    _setzen(_migrated, "anna@example.org", _legacy(f"totp:{uid}", b"GEHEIMESTOTP"))
    keys = Keyring("k1", {"k1": MASTER})

    with _sessionmaker()() as db:
        probe = schluessel_migration.migrieren(db, keys, dry_run=True)
    assert (probe.geprueft, probe.neu_verschluesselt, probe.fehler) == (1, 1, [])
    assert _totp_werte(_migrated)["anna@example.org"].startswith(b"LBK1")  # dry run wrote nothing

    with _sessionmaker()() as db:
        lauf = schluessel_migration.migrieren(db, keys, dry_run=False)
    assert lauf.neu_verschluesselt == 1
    neu = _totp_werte(_migrated)["anna@example.org"]
    assert neu.startswith(b"v1:k1:")
    assert unwrap_key(keys, neu, totp_context(uuid.UUID(uid))) == b"GEHEIMESTOTP"

    with _sessionmaker()() as db:
        nochmal = schluessel_migration.migrieren(db, keys, dry_run=False)
    assert nochmal.neu_verschluesselt == 0
    assert _totp_werte(_migrated)["anna@example.org"] == neu


def test_an_undecryptable_value_stops_every_write(api: Api, _migrated: str) -> None:
    api.user("anna@example.org")
    api.user("ben@example.org")
    uid = _id(_migrated, "anna@example.org")
    _setzen(_migrated, "anna@example.org", _legacy(f"totp:{uid}", b"GEHEIMESTOTP"))
    _setzen(_migrated, "ben@example.org", b"v1:k0:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
    keys = Keyring("k1", {"k1": MASTER})
    with _sessionmaker()() as db:
        lauf = schluessel_migration.migrieren(db, keys, dry_run=False)
    assert len(lauf.fehler) == 1 and lauf.fehler[0].startswith("users.totp_secret_enc:")
    assert _totp_werte(_migrated)["anna@example.org"].startswith(b"LBK1")


def test_cli_needs_dry_run_or_a_confirmed_backup(api: Api) -> None:
    with pytest.raises(SystemExit):
        schluessel_migration.main([])
    assert schluessel_migration.main(["--dry-run"]) == 0
