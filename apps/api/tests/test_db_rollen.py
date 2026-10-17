"""Database roles for worker and ops (migration 0015, ADR-003). Marked db."""

import secrets
from collections.abc import Iterator

import pytest
from sqlalchemy import Engine, create_engine, make_url, text
from sqlalchemy.exc import DBAPIError

from luibui_api.db_rollen import RollenError, passwoerter_setzen

pytestmark = pytest.mark.db


@pytest.fixture
def anmelden(_migrated: str) -> Iterator[object]:
    """Engine factory: a temporary login that is only a member of the given role."""
    admin = create_engine(_migrated, isolation_level="AUTOCOMMIT")
    angelegt: list[tuple[str, Engine]] = []

    def als(rolle: str) -> Engine:
        name = f"{rolle}_test_{secrets.token_hex(6)}"
        pw = secrets.token_hex(16)
        with admin.connect() as conn:
            conn.execute(text(f"CREATE ROLE {name} LOGIN PASSWORD '{pw}' IN ROLE {rolle}"))
        eng = create_engine(make_url(_migrated).set(username=name, password=pw))
        angelegt.append((name, eng))
        return eng

    yield als
    for name, eng in angelegt:
        eng.dispose()
        with admin.connect() as conn:
            conn.execute(text(f"DROP ROLE {name}"))
    admin.dispose()


def _darf(eng: Engine, stmt: str) -> bool:
    try:
        with eng.connect() as conn, conn.begin() as tx:
            conn.execute(text(stmt))
            tx.rollback()
    except DBAPIError as exc:
        assert "permission denied" in str(exc.orig), exc
        return False
    return True


def test_worker_role_reaches_only_queue_and_results(anmelden) -> None:  # type: ignore[no-untyped-def]
    worker = anmelden("luibui_worker")
    for erlaubt in (
        "SELECT id FROM jobs",
        "UPDATE jobs SET error = error WHERE false",
        "SELECT id FROM scans",
        "DELETE FROM scans WHERE false",
        "SELECT id FROM findings",
        "SELECT owner_id FROM credit_entries",
        "UPDATE finding_status SET status = status WHERE false",
    ):
        assert _darf(worker, erlaubt), erlaubt
    for verboten in (
        "SELECT * FROM users",
        "SELECT * FROM sessions",
        "SELECT * FROM tokens",
        "SELECT * FROM email_tokens",
        "SELECT * FROM stored_files",
        "SELECT * FROM payments",
        "SELECT * FROM projects",
        "SELECT * FROM audit_log",
        "INSERT INTO jobs (kind) VALUES ('x')",
        "DELETE FROM jobs WHERE false",
        "DELETE FROM findings WHERE false",
        "UPDATE credit_entries SET delta = delta WHERE false",
        "UPDATE users SET email = email WHERE false",
        "CREATE TABLE eigen (i int)",
    ):
        assert not _darf(worker, verboten), verboten


def test_ops_role_reads_everything_and_writes_nothing(anmelden) -> None:  # type: ignore[no-untyped-def]
    ops = anmelden("luibui_ops")
    assert _darf(ops, "SELECT * FROM users")
    assert _darf(ops, "SELECT * FROM stored_files")
    for verboten in (
        "UPDATE users SET email = email WHERE false",
        "DELETE FROM scans WHERE false",
        "INSERT INTO jobs (kind) VALUES ('x')",
        "CREATE TABLE eigen (i int)",
    ):
        assert not _darf(ops, verboten), verboten


def test_passwords_are_set_only_for_known_roles_with_long_passwords(_migrated: str) -> None:
    admin = create_engine(_migrated)
    try:
        with admin.begin() as conn:
            with pytest.raises(RollenError):
                passwoerter_setzen(conn, {"luibui_worker": "kurz"})
            with pytest.raises(RollenError):
                passwoerter_setzen(conn, {"postgres": "x" * 40})
            assert passwoerter_setzen(conn, {"luibui_worker": "", "luibui_ops": ""}) == []
            pw = "a'b\"c%s" + secrets.token_hex(20)  # quotes and placeholders stay literal
            assert passwoerter_setzen(conn, {"luibui_ops": pw}) == ["luibui_ops"]
            assert conn.execute(
                text("SELECT rolcanlogin FROM pg_roles WHERE rolname = 'luibui_ops'")
            ).scalar_one()
            conn.rollback()  # the shared test cluster keeps its roles NOLOGIN
    finally:
        admin.dispose()
