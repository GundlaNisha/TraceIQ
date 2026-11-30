"""Add autonomous and permission execution modes to agent sessions."""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "h3i4j5k6l7m8"
down_revision: str | None = "g2h3i4j5k6l7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "agent_sessions",
        sa.Column("execution_mode", sa.String(length=24), nullable=False, server_default="permission"),
    )


def downgrade() -> None:
    op.drop_column("agent_sessions", "execution_mode")
