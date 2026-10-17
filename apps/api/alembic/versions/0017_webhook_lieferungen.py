"""received webhook deliveries per project, so a captured delivery cannot be replayed (SEC-9)

Revision ID: 0017
Revises: 0016
Create Date: 2026-10-17 15:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "webhook_lieferungen",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "project_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("liefer_id", sa.String(100), nullable=True),
        sa.Column("inhalt_sha256", sa.String(64), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("project_id", "inhalt_sha256", name="uq_webhook_lieferung_inhalt"),
    )
    op.create_index("ix_webhook_lieferungen_owner_id", "webhook_lieferungen", ["owner_id"])
    op.create_index(
        "uq_webhook_lieferung_id",
        "webhook_lieferungen",
        ["project_id", "liefer_id"],
        unique=True,
        postgresql_where=sa.text("liefer_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_webhook_lieferung_id", table_name="webhook_lieferungen")
    op.drop_index("ix_webhook_lieferungen_owner_id", table_name="webhook_lieferungen")
    op.drop_table("webhook_lieferungen")
