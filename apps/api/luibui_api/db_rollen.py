"""Give the worker and ops database roles LOGIN and their password (ADR-003).

Runs in the API entrypoint after the migrations, with the API's (owner) connection. Roles come
from migration 0015. A role whose variable is empty stays as it is, so the services can keep
using DATABASE_URL until the release flow has created the passwords. Never prints a password.

    python -m luibui_api.db_rollen
"""

import logging
import os
import sys
from typing import Any

from psycopg import sql
from sqlalchemy import Connection, create_engine, text

from luibui_api.settings import get_settings

log = logging.getLogger("luibui_api.db_rollen")

ROLLEN = {"luibui_worker": "WORKER_DB_PASSWORD", "luibui_ops": "OPS_DB_PASSWORD"}
MIN_LAENGE = 32


class RollenError(Exception):
    pass


def passwoerter_setzen(conn: Connection, passwoerter: dict[str, str]) -> list[str]:
    """Set LOGIN and password for each role with a non-empty password. Returns the roles set."""
    gesetzt: list[str] = []
    for rolle, passwort in passwoerter.items():
        if not passwort:
            continue
        if rolle not in ROLLEN:
            raise RollenError(f"unbekannte Rolle {rolle}")
        if len(passwort) < MIN_LAENGE:
            raise RollenError(f"Passwort für {rolle} kürzer als {MIN_LAENGE} Zeichen")
        vorhanden = conn.execute(
            text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": rolle}
        ).first()
        if vorhanden is None:
            raise RollenError(f"Rolle {rolle} fehlt (Migration 0015 ohne CREATEROLE?)")
        # Utility statements take no bind parameters; quote with psycopg, never by hand.
        stmt = sql.SQL("ALTER ROLE {} WITH LOGIN PASSWORD {}").format(
            sql.Identifier(rolle), sql.Literal(passwort)
        )
        raw: Any = conn.connection.dbapi_connection  # a psycopg.Connection
        with raw.cursor() as cur:  # no parameters: nothing in the password is a placeholder
            cur.execute(stmt)
        gesetzt.append(rolle)
    return gesetzt


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    passwoerter = {rolle: os.environ.get(var, "") for rolle, var in ROLLEN.items()}
    if not any(passwoerter.values()):
        return 0
    engine = create_engine(get_settings().database_url.get_secret_value())
    try:
        with engine.begin() as conn:
            gesetzt = passwoerter_setzen(conn, passwoerter)
    except RollenError as exc:
        log.error("database roles: %s", exc)
        return 1
    finally:
        engine.dispose()
    log.info("database roles with login: %s", ", ".join(gesetzt))
    return 0


if __name__ == "__main__":
    sys.exit(main())
