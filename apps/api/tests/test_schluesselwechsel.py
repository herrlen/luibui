"""SEC-14: changing MASTER_KEY. Every value wrapped with the old key is re-wrapped with the new one
in one transaction; files stay readable, a second run changes nothing, a dry run writes nothing,
and a value that opens with neither key aborts everything."""

import base64
import logging
import os
import uuid
from typing import Any

import pytest
from sqlalchemy import create_engine, text

from luibui_api import schluesselwechsel as sw
from luibui_api.models import Base
from luibui_api.settings import get_settings
from luibui_api.storage import parse_master_key
from luibui_api.storage.crypto import DecryptionError, unwrap_key, wrap_key

from .conftest import MASTER_KEY_B64, Api
from .test_pakete import anna, pruefung  # noqa: F401  (fixture)

ALT = parse_master_key(MASTER_KEY_B64)
NEU_B64 = base64.b64encode(os.urandom(32)).decode()
NEU = parse_master_key(NEU_B64)

ABFRAGEN = {
    "projects.data_key_enc": "SELECT id, data_key_enc FROM projects",
    "packages.data_key_enc": "SELECT id, data_key_enc FROM packages",
    "projects.webhook_secret_enc": "SELECT id, webhook_secret_enc FROM projects",
    "users.totp_secret_enc": "SELECT id, totp_secret_enc FROM users",
}


def werte(url: str) -> dict[str, dict[uuid.UUID, bytes]]:
    engine = create_engine(url)
    with engine.connect() as conn:
        out = {
            name: {r[0]: bytes(r[1]) for r in conn.execute(text(q)) if r[1] is not None}
            for name, q in ABFRAGEN.items()
        }
    engine.dispose()
    return out


def kontext(name: str, row_id: uuid.UUID) -> str:
    return next(f.kontext(row_id) for f in sw.FELDER if f.name == name)


@pytest.fixture
def bestand(api: Api, anna: Any, _migrated: str) -> Any:  # noqa: F811
    """A published package (project and package data keys, encrypted files), a webhook secret
    and a TOTP secret, all wrapped with the test MASTER_KEY."""
    r = anna.post("/api/v1/register/veroeffentlichen", json={"scan_id": pruefung(anna, _migrated)})
    assert r.status_code == 201, r.text
    engine = create_engine(_migrated)
    with engine.begin() as conn:
        pid, user_id = conn.execute(text("SELECT id, owner_id FROM projects")).one()
        conn.execute(
            text("UPDATE projects SET webhook_secret_enc = :w WHERE id = :id"),
            {"w": wrap_key(ALT, b"webhook-geheimnis", f"webhook:{pid}"), "id": pid},
        )
        conn.execute(
            text("UPDATE users SET totp_secret_enc = :t WHERE id = :id"),
            {"t": wrap_key(ALT, b"JBSWY3DPEHPK3PXP", f"totp:{user_id}"), "id": user_id},
        )
    engine.dispose()
    vorher = werte(_migrated)
    assert all(len(v) == 1 for v in vorher.values()), vorher
    return vorher


def wechsel(url: str, *, probelauf: bool = False, alt: bytes = ALT) -> sw.Ergebnis:
    engine = create_engine(url)
    try:
        if probelauf:
            with engine.connect() as conn:
                try:
                    return sw.umschluesseln(conn, alt, NEU, probelauf=True)
                finally:
                    conn.rollback()
        with engine.begin() as conn:
            return sw.umschluesseln(conn, alt, NEU, probelauf=False)
    finally:
        engine.dispose()


def env(monkeypatch: pytest.MonkeyPatch, alt: str, neu: str) -> None:
    monkeypatch.setenv("MASTER_KEY_OLD", alt)
    monkeypatch.setenv("MASTER_KEY", neu)
    get_settings.cache_clear()


def test_every_masterkey_column_is_covered() -> None:
    """A new column wrapped with MASTER_KEY must be added to FELDER, or a key change loses it."""
    enc = {
        f"{t.name}.{c.name}"
        for t in Base.metadata.tables.values()
        for c in t.columns
        if c.name.endswith("_enc")
    }
    assert enc == {f.name for f in sw.FELDER}


@pytest.mark.db
def test_old_to_new_keeps_everything_readable(
    api: Api,
    bestand: Any,
    _migrated: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        geaendert_vorher = conn.execute(text("SELECT updated_at FROM projects")).scalar_one()
    ergebnis = wechsel(_migrated)
    assert ergebnis.umgeschluesselt == 4 and ergebnis.unlesbar == 0
    nachher = werte(_migrated)
    for name, zeilen in bestand.items():
        for row_id, alt_wert in zeilen.items():
            ctx = kontext(name, row_id)
            assert unwrap_key(NEU, nachher[name][row_id], ctx) == unwrap_key(ALT, alt_wert, ctx)
            with pytest.raises(DecryptionError):
                unwrap_key(ALT, nachher[name][row_id], ctx)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT updated_at FROM projects")).scalar_one() == (
            geaendert_vorher
        )
    engine.dispose()
    # The API with only the new key still serves the stored archive.
    monkeypatch.setenv("MASTER_KEY", NEU_B64)
    get_settings.cache_clear()
    r = api.client().get("/api/v1/register/pakete/anna-tools/wetter/1.0.0/archiv.zip")
    assert r.status_code == 200 and r.content[:2] == b"PK"


@pytest.mark.db
def test_a_second_run_changes_nothing(bestand: Any, _migrated: str) -> None:
    wechsel(_migrated)
    nach_erstem = werte(_migrated)
    zweiter = wechsel(_migrated)
    assert zweiter.umgeschluesselt == 0
    assert {n: z.schon_neu for n, z in zweiter.felder.items()} == dict.fromkeys(ABFRAGEN, 1)
    assert werte(_migrated) == nach_erstem


@pytest.mark.db
def test_dry_run_counts_but_writes_nothing(
    bestand: Any, _migrated: str, monkeypatch: pytest.MonkeyPatch, caplog: Any
) -> None:
    assert wechsel(_migrated, probelauf=True).umgeschluesselt == 4
    assert werte(_migrated) == bestand
    monkeypatch.setenv("DATABASE_URL", _migrated)
    env(monkeypatch, MASTER_KEY_B64, NEU_B64)
    with caplog.at_level(logging.INFO, logger="luibui_api.schluesselwechsel"):
        assert sw.main(["--dry-run"]) == 0
    assert werte(_migrated) == bestand
    assert "4 Werte wären umzuschlüsseln" in caplog.text
    _keine_geheimnisse(caplog.text, bestand)


@pytest.mark.db
def test_a_wrong_old_key_fails_loudly_and_changes_nothing(
    bestand: Any, _migrated: str, monkeypatch: pytest.MonkeyPatch, caplog: Any
) -> None:
    with pytest.raises(sw.SchluesselwechselError, match="4 Werte passen weder"):
        wechsel(_migrated, alt=os.urandom(32))
    assert werte(_migrated) == bestand
    monkeypatch.setenv("DATABASE_URL", _migrated)
    falsch = base64.b64encode(os.urandom(32)).decode()
    env(monkeypatch, falsch, NEU_B64)
    with caplog.at_level(logging.INFO, logger="luibui_api.schluesselwechsel"):
        assert sw.main([]) == 1
    assert "abgebrochen" in caplog.text and "unlesbar" in caplog.text
    assert werte(_migrated) == bestand
    _keine_geheimnisse(caplog.text, bestand, falsch)


@pytest.mark.db
def test_one_unreadable_value_rolls_back_the_others(bestand: Any, _migrated: str) -> None:
    """All or nothing: the readable values are not re-wrapped if one value is broken."""
    engine = create_engine(_migrated)
    with engine.begin() as conn:
        conn.execute(
            text("UPDATE users SET totp_secret_enc = :t"),
            {"t": wrap_key(os.urandom(32), b"x", "totp:fremd")},
        )
    engine.dispose()
    kaputt = werte(_migrated)
    with pytest.raises(sw.SchluesselwechselError, match="1 Werte"):
        wechsel(_migrated)
    assert werte(_migrated) == kaputt


def test_refuses_equal_missing_or_invalid_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(sw.SchluesselwechselError, match="gleich"):
        sw.umschluesseln(None, ALT, ALT, probelauf=True)  # type: ignore[arg-type]
    monkeypatch.delenv("MASTER_KEY_OLD", raising=False)
    monkeypatch.setenv("MASTER_KEY", NEU_B64)
    get_settings.cache_clear()
    assert sw.main([]) == 1
    for alt, neu, fehlt in [
        (MASTER_KEY_B64, "", "MASTER_KEY ist nicht"),
        ("kurz", NEU_B64, "MASTER_KEY_OLD ist kein"),
        (MASTER_KEY_B64, "kurz", "MASTER_KEY ist kein"),
    ]:
        env(monkeypatch, alt, neu)
        with pytest.raises(sw.SchluesselwechselError, match=fehlt):
            sw._schluessel()


def _keine_geheimnisse(log: str, bestand: dict[str, dict[uuid.UUID, bytes]], *extra: str) -> None:
    """Only counts: no key, no wrapped value, no row ID in the log."""
    for geheim in (MASTER_KEY_B64, NEU_B64, *extra):
        assert geheim not in log
    for zeilen in bestand.values():
        for row_id, wert in zeilen.items():
            assert str(row_id) not in log
            assert base64.b64encode(wert).decode()[:16] not in log and wert.hex()[:16] not in log
