"""Add AI usage and cost tracking ledger.

Revision ID: n9o0p1q2r3s4
Revises: m7n8o9p0q1r2
Create Date: 2026-12-03 12:30:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "n9o0p1q2r3s4"
down_revision: str | Sequence[str] | None = "m7n8o9p0q1r2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_usage_events",
        sa.Column(
            "id",
            sa.UUID(),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("workspace_id", sa.UUID(), nullable=True),
        sa.Column("user_id", sa.String(), nullable=True),
        sa.Column("repository_id", sa.UUID(), nullable=True),
        sa.Column("requirement_id", sa.UUID(), nullable=True),
        sa.Column("service", sa.String(length=32), nullable=False),
        sa.Column("operation", sa.String(length=32), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("model", sa.String(length=128), nullable=False),
        sa.Column("source_type", sa.String(length=32), nullable=True),
        sa.Column("source_id", sa.String(length=64), nullable=True),
        sa.Column("attempt", sa.Integer(), server_default="1", nullable=False),
        sa.Column("batch_index", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=16), server_default="success", nullable=False),
        sa.Column("prompt_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("completion_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("cached_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("total_tokens", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("input_cost", sa.Numeric(14, 8), server_default="0", nullable=False),
        sa.Column("output_cost", sa.Numeric(14, 8), server_default="0", nullable=False),
        sa.Column("total_cost", sa.Numeric(14, 8), server_default="0", nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="USD", nullable=False),
        sa.Column("input_price_per_1m", sa.Numeric(14, 8), nullable=True),
        sa.Column("output_price_per_1m", sa.Numeric(14, 8), nullable=True),
        sa.Column(
            "pricing_source",
            sa.String(length=24),
            server_default="unknown",
            nullable=False,
        ),
        sa.Column("estimated", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=True),
        sa.Column("request_hash", sa.String(length=64), nullable=True),
        sa.Column("event_key", sa.String(length=160), nullable=False),
        sa.Column(
            "meta",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["repository_id"], ["repositories.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["requirement_id"], ["requirements.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_ai_usage_events_workspace_created",
        "ai_usage_events",
        ["workspace_id", "created_at"],
    )
    op.create_index(
        "ix_ai_usage_events_repository_created",
        "ai_usage_events",
        ["repository_id", "created_at"],
    )
    op.create_index(
        "ix_ai_usage_events_requirement_created",
        "ai_usage_events",
        ["requirement_id", "created_at"],
    )
    op.create_index(
        "ix_ai_usage_events_service_created",
        "ai_usage_events",
        ["service", "created_at"],
    )
    op.create_index(
        "ix_ai_usage_events_source",
        "ai_usage_events",
        ["source_type", "source_id"],
    )
    op.create_index(
        "ix_ai_usage_events_event_key",
        "ai_usage_events",
        ["event_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_ai_usage_events_event_key", table_name="ai_usage_events")
    op.drop_index("ix_ai_usage_events_source", table_name="ai_usage_events")
    op.drop_index("ix_ai_usage_events_service_created", table_name="ai_usage_events")
    op.drop_index(
        "ix_ai_usage_events_requirement_created", table_name="ai_usage_events"
    )
    op.drop_index(
        "ix_ai_usage_events_repository_created", table_name="ai_usage_events"
    )
    op.drop_index(
        "ix_ai_usage_events_workspace_created", table_name="ai_usage_events"
    )
    op.drop_table("ai_usage_events")
