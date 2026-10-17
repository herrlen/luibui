"""TOTP: last used time step (replay protection) and failed codes with growing waits (SEC-6)

Revision ID: 0016
Revises: 0015
Create Date: 2026-10-17 14:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("totp_letzter_schritt", sa.BigInteger(), nullable=True))
    op.add_column(
        "users",
        sa.Column("totp_fehlversuche", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "users", sa.Column("totp_gesperrt_bis", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("users", "totp_gesperrt_bis")
    op.drop_column("users", "totp_fehlversuche")
    op.drop_column("users", "totp_letzter_schritt")
