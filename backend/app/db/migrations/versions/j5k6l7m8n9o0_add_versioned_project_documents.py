"""Store private, versioned text source documents for projects."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "j5k6l7m8n9o0"
down_revision: str | None = "i4j5k6l7m8n9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "project_documents",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("uploaded_by", sa.String(50), nullable=False),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("filename_key", sa.String(255), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["uploaded_by"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "project_id",
            "filename_key",
            "version_number",
            name="uq_project_documents_version",
        ),
    )
    op.create_index(
        "ix_project_documents_project_created",
        "project_documents",
        ["project_id", "created_at"],
    )


def downgrade() -> None:
    has_documents = (
        op.get_bind()
        .execute(sa.text("SELECT EXISTS (SELECT 1 FROM project_documents)"))
        .scalar_one()
    )
    if has_documents:
        raise RuntimeError(
            "Export project source documents before downgrading this migration"
        )
    op.drop_index(
        "ix_project_documents_project_created", table_name="project_documents"
    )
    op.drop_table("project_documents")
