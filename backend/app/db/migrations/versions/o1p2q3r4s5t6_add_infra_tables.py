"""Add infrastructure tables for dead-letter tasks and webhook delivery inbox.

Revision ID: o1p2q3r4s5t6
Revises: n9o0p1q2r3s4
Create Date: 2026-12-28 09:50:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "o1p2q3r4s5t6"
down_revision: str | Sequence[str] | None = "n9o0p1q2r3s4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "failed_tasks",
        sa.Column(
            "id",
            sa.UUID(),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("task_id", sa.String(length=128), nullable=False),
        sa.Column("task_name", sa.String(length=255), nullable=False),
        sa.Column("queue", sa.String(length=64), server_default="sync", nullable=False),
        sa.Column("correlation_id", sa.String(length=128), nullable=True),
        sa.Column("args_summary", sa.String(length=512), nullable=True),
        sa.Column("error_class", sa.String(length=128), nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("retries", sa.Integer(), server_default="0", nullable=False),
        sa.Column("status", sa.String(length=32), server_default="dead", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_failed_tasks_task_id", "failed_tasks", ["task_id"])
    op.create_index("ix_failed_tasks_task_name", "failed_tasks", ["task_name"])
    op.create_index("ix_failed_tasks_correlation_id", "failed_tasks", ["correlation_id"])
    op.create_index("ix_failed_tasks_status", "failed_tasks", ["status"])
    op.create_index(
        "ix_failed_tasks_status_created_at", "failed_tasks", ["status", "created_at"]
    )

    op.create_table(
        "webhook_deliveries",
        sa.Column(
            "id",
            sa.UUID(),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("delivery_id", sa.String(length=255), nullable=False),
        sa.Column("event_type", sa.String(length=128), nullable=True),
        sa.Column("payload_sha256", sa.String(length=64), nullable=False),
        sa.Column(
            "status", sa.String(length=32), server_default="received", nullable=False
        ),
        sa.Column("error_class", sa.String(length=128), nullable=True),
        sa.Column(
            "received_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider", "delivery_id", name="uq_webhook_deliveries_provider_delivery"
        ),
    )
    op.create_index(
        "ix_webhook_deliveries_provider_received_at",
        "webhook_deliveries",
        ["provider", "received_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_webhook_deliveries_provider_received_at",
        table_name="webhook_deliveries",
    )
    op.drop_table("webhook_deliveries")

    op.drop_index("ix_failed_tasks_status_created_at", table_name="failed_tasks")
    op.drop_index("ix_failed_tasks_status", table_name="failed_tasks")
    op.drop_index("ix_failed_tasks_correlation_id", table_name="failed_tasks")
    op.drop_index("ix_failed_tasks_task_name", table_name="failed_tasks")
    op.drop_index("ix_failed_tasks_task_id", table_name="failed_tasks")
    op.drop_table("failed_tasks")
