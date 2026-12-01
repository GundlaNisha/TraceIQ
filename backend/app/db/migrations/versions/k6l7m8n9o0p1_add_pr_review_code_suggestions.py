"""Persist structured code suggestions from PR reviews."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "k6l7m8n9o0p1"
down_revision: str | None = "j5k6l7m8n9o0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pr_reviews",
        sa.Column(
            "code_suggestions",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
    )
    op.alter_column("pr_reviews", "code_suggestions", server_default=None)


def downgrade() -> None:
    op.drop_column("pr_reviews", "code_suggestions")
