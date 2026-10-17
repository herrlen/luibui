"""Worker test fixtures: a migrated database and a scratch root per test."""

import secrets
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine, make_url, text

from luibui_worker.main import Worker
from luibui_worker.selftest import SELFTEST_HANDLERS
from luibui_worker.settings import WorkerSettings

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "api" / "alembic.ini"


@pytest.fixture(scope="session")
def migrated(database_url: str) -> str:
    import os

    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = database_url
    try:
        from luibui_api.settings import get_settings

        get_settings.cache_clear()
        command.upgrade(Config(str(ALEMBIC_INI)), "head")
    finally:
        if previous is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = previous
    return database_url


@pytest.fixture
def engine(migrated: str) -> Iterator[Engine]:
    eng = create_engine(migrated)
    with eng.begin() as conn:
        conn.execute(text("DELETE FROM jobs"))
    yield eng
    eng.dispose()


@pytest.fixture(scope="session")
def worker_url(migrated: str) -> Iterator[str]:
    """A login with nothing but the privileges of ``luibui_worker`` (migration 0015, ADR-003).

    The worker under test uses it, so a statement the role may not run fails the tests."""
    admin = create_engine(migrated, isolation_level="AUTOCOMMIT")
    name = f"luibui_worker_test_{secrets.token_hex(6)}"
    passwort = secrets.token_hex(16)
    with admin.connect() as conn:
        conn.execute(text(f"CREATE ROLE {name} LOGIN PASSWORD '{passwort}' IN ROLE luibui_worker"))
    try:
        yield make_url(migrated).set(username=name, password=passwort).render_as_string(False)
    finally:
        with admin.connect() as conn:
            conn.execute(
                text("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = :n"),
                {"n": name},
            )
            conn.execute(text(f"DROP ROLE {name}"))
        admin.dispose()


@pytest.fixture
def worker_engine(worker_url: str) -> Iterator[Engine]:
    eng = create_engine(worker_url)
    yield eng
    eng.dispose()


@pytest.fixture
def scratch_root(tmp_path: Path) -> Path:
    root = tmp_path / "scratch"
    root.mkdir()
    return root


@pytest.fixture
def worker(engine: Engine, worker_engine: Engine, scratch_root: Path, worker_url: str) -> Worker:
    settings = WorkerSettings(
        worker_database_url=worker_url,  # type: ignore[arg-type]
        scratch_root=scratch_root,
        worker_id="test-worker",
        kill_grace_seconds=1.0,
        stale_grace_seconds=0,
    )
    return Worker(settings, engine=worker_engine, handlers=SELFTEST_HANDLERS)
