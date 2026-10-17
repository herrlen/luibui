"""database roles with least privilege for worker and ops (security review 17.10., finding 2)

- ``luibui_worker``: only what apps/worker touches (job queue, scan status and report, findings,
  finding status, refunds). No users, sessions, tokens, files, payments.
- ``luibui_ops``: reads everything (``pg_read_all_data``, for pg_dump) and may create its own
  databases (restore test); it can write nothing in luibui's database.

Both are created NOLOGIN. ``python -m luibui_api.db_rollen`` (API entrypoint) gives them LOGIN
and a password from WORKER_DB_PASSWORD / OPS_DB_PASSWORD (docs/adr/ADR-003-datenbankrollen.md).
Roles exist per cluster, grants per database. A new table the worker needs must be granted in
its own migration (apps/worker/tests run as luibui_worker and fail otherwise).

Revision ID: 0015
Revises: 0014
Create Date: 2026-10-17 12:00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

WORKER_GRANTS = {
    "jobs": "SELECT, UPDATE",
    "scans": "SELECT, UPDATE, DELETE",
    "findings": "SELECT, INSERT",
    "finding_status": "SELECT, INSERT, UPDATE",
    "credit_entries": "SELECT, INSERT",
}


def upgrade() -> None:
    # Creating roles needs CREATEROLE. Without it (a restricted migration user) nothing happens
    # here and the services keep using DATABASE_URL.
    op.execute("""
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolcreaterole)
      ) THEN
        RAISE NOTICE 'luibui: no CREATEROLE, database roles skipped';
        RETURN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'luibui_worker') THEN
        CREATE ROLE luibui_worker NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'luibui_ops') THEN
        CREATE ROLE luibui_ops NOLOGIN CREATEDB;
      END IF;
      GRANT pg_read_all_data TO luibui_ops;
    END
    $$
    """)
    grants = "".join(
        f"      GRANT {rechte} ON {tabelle} TO luibui_worker;\n"
        for tabelle, rechte in WORKER_GRANTS.items()
    )
    kopf = """
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'luibui_worker') THEN
        RETURN;
      END IF;
      EXECUTE format('GRANT CONNECT ON DATABASE %I TO luibui_worker, luibui_ops',
                     current_database());
      GRANT USAGE ON SCHEMA public TO luibui_worker, luibui_ops;
"""
    op.execute(kopf + grants + "    END\n    $$\n")  # fixed names from WORKER_GRANTS


def downgrade() -> None:
    op.execute("""
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'luibui_worker') THEN
        REVOKE ALL ON jobs, scans, findings, finding_status, credit_entries FROM luibui_worker;
        REVOKE USAGE ON SCHEMA public FROM luibui_worker, luibui_ops;
        EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM luibui_worker, luibui_ops',
                       current_database());
      END IF;
    END
    $$
    """)
