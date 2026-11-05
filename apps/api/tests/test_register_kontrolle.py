"""SEC-15: listing register versions signed in the incident window and flagging ones that do not
add up (forged signature, statement not matching the row, no audit entry, backdated)."""

import base64
import io
import json
import secrets
from datetime import UTC, date, datetime
from typing import Any

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from sqlalchemy import create_engine, text

from luibui_api import register_kontrolle as rk
from luibui_api.signatur import kanonisch, signieren

from .conftest import Api
from .test_pakete import anna, pruefung  # noqa: F401  (fixture)

pytestmark = pytest.mark.db
HEUTE = datetime.now(rk.BERLIN).date()


def lauf(url: str, monkeypatch: pytest.MonkeyPatch, *args: str) -> tuple[int, str]:
    from luibui_api.settings import get_settings

    monkeypatch.setenv("DATABASE_URL", url)
    get_settings.cache_clear()
    out = io.StringIO()
    return rk.main(list(args), out=out), out.getvalue()


@pytest.fixture
def echt(api: Api, anna: Any, _migrated: str) -> str:  # noqa: F811
    r = anna.post("/api/v1/register/veroeffentlichen", json={"scan_id": pruefung(anna, _migrated)})
    assert r.status_code == 201, r.text
    return _migrated


def faelschen(url: str, version: str, am: datetime, sign: Any = signieren) -> None:
    """Insert a version straight into the database, as someone with the key and DB access."""
    engine = create_engine(url)
    with engine.begin() as conn:
        v = conn.execute(text("SELECT * FROM versions LIMIT 1")).mappings().one()
        aussage = json.loads(v["statement"]) | {
            "version": version,
            "veroeffentlicht_am": am.replace(microsecond=0).isoformat(),
        }
        conn.execute(
            text(
                "INSERT INTO versions (owner_id, package_id, version, scan_id, archive_sha256, "
                "archive_bytes, storage_key, manifest, aenderungen, vorversion, statement, "
                "signature, published_at) SELECT owner_id, package_id, :ver, scan_id, "
                "archive_sha256, archive_bytes, :sk, manifest, aenderungen, vorversion, :st, :sig, "
                ":am FROM versions WHERE id = :id"
            ),
            {
                "ver": version,
                "sk": secrets.token_hex(32),
                "st": kanonisch(aussage).decode(),
                "sig": sign(aussage),
                "am": am,
                "id": v["id"],
            },
        )
    engine.dispose()


def test_window_is_in_berlin_time() -> None:
    start, ende = rk.zeitraum(date(2026, 10, 27), date(2026, 11, 4))
    assert start == datetime(2026, 10, 26, 23, 0, tzinfo=UTC)
    assert ende == datetime(2026, 11, 4, 23, 0, tzinfo=UTC)


def test_a_genuine_version_in_the_window_is_listed_as_consistent(
    echt: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    code, text_ = lauf(echt, monkeypatch, "--von", HEUTE.isoformat(), "--bis", HEUTE.isoformat())
    assert code == 0, text_
    assert ": 1\n" in text_ and "anna-tools/wetter@1.0.0: stimmig" in text_
    assert "außerhalb des Zeitraums: 0" in text_
    assert "anna@example.org" not in text_
    # Outside the default incident window it is not listed at all.
    code, text_ = lauf(echt, monkeypatch)
    assert code == 0 and "(Berlin): 0" in text_ and "wetter" not in text_


def test_a_forged_version_is_flagged_even_when_backdated(
    echt: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    faelschen(echt, "1.0.1", datetime(2026, 10, 30, 3, 0, tzinfo=UTC))  # in the window
    faelschen(echt, "0.9.0", datetime(2026, 9, 1, 12, 0, tzinfo=UTC))  # backdated
    fremd = Ed25519PrivateKey.generate()
    faelschen(echt, "0.9.1", datetime(2026, 9, 2, tzinfo=UTC), lambda a: fremd.sign(kanonisch(a)))
    code, text_ = lauf(echt, monkeypatch)
    assert code == 1
    assert "(Berlin): 1" in text_ and "anna-tools/wetter@1.0.1: AUFFÄLLIG" in text_
    assert "kein passender Audit-Eintrag" in text_
    assert "außerhalb des Zeitraums: 2" in text_ and "wetter@0.9.0: AUFFÄLLIG" in text_
    teil = text_.split("wetter@0.9.1")[1]
    assert "Signatur passt zu keinem der Schlüssel" in teil
    assert "wetter@1.0.0" not in text_  # the genuine one, outside the window, is fine


def test_statement_that_does_not_match_the_row(echt: str, monkeypatch: pytest.MonkeyPatch) -> None:
    engine = create_engine(echt)
    with engine.begin() as conn:  # the immutability trigger is a guard for the API, not for us
        conn.execute(text("ALTER TABLE versions DISABLE TRIGGER versions_unveraenderlich"))
        conn.execute(text("UPDATE versions SET archive_sha256 = :s"), {"s": "0" * 64})
        conn.execute(text("ALTER TABLE versions ENABLE TRIGGER versions_unveraenderlich"))
    engine.dispose()
    code, text_ = lauf(echt, monkeypatch)
    assert code == 1 and "Aussage: archiv_sha256 weicht ab" in text_


def test_old_and_new_public_key_during_the_transition(
    echt: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With the new key alone the old versions fail; trusting both (dual period) they pass."""
    from luibui_api.signatur import oeffentlicher_schluessel

    neu = Ed25519PrivateKey.generate().public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    neu_b64 = base64.b64encode(neu).decode()
    heute = ["--von", HEUTE.isoformat(), "--bis", HEUTE.isoformat()]
    code, text_ = lauf(echt, monkeypatch, *heute, "--oeffentlicher-schluessel", neu_b64)
    assert code == 1 and "Signatur passt zu keinem" in text_
    beide = ["--oeffentlicher-schluessel", neu_b64, "--oeffentlicher-schluessel"]
    code, text_ = lauf(echt, monkeypatch, *heute, *beide, oeffentlicher_schluessel())
    assert code == 0, text_
    code, text_ = lauf(echt, monkeypatch, "--oeffentlicher-schluessel", "kein-schluessel")
    assert code == 2


def test_dates_are_checked(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(SystemExit):
        rk.main(["--von", "2026-11-04", "--bis", "2026-10-27"], out=io.StringIO())
