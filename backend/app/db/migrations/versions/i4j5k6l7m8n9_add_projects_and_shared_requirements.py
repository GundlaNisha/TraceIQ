"""Add projects, multi-repository links, and project-scoped requirements."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "i4j5k6l7m8n9"
down_revision: str | None = "h3i4j5k6l7m8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "projects",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("slug", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(), nullable=False),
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
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["workspaces.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("workspace_id", "slug", name="uq_projects_workspace_slug"),
    )
    op.create_index("ix_projects_workspace_id", "projects", ["workspace_id"])
    op.create_table(
        "project_repositories",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("repository_id", sa.Uuid(), nullable=False),
        sa.Column("linked_by", sa.String(), nullable=False),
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
        sa.ForeignKeyConstraint(["linked_by"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["repository_id"], ["repositories.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "project_id", "repository_id", name="uq_project_repositories_pair"
        ),
    )
    op.create_index(
        "ix_project_repositories_repository", "project_repositories", ["repository_id"]
    )
    op.add_column(
        "repositories",
        sa.Column("github_repository_id", sa.BigInteger(), nullable=True),
    )
    op.add_column(
        "repositories", sa.Column("github_owner", sa.String(255), nullable=True)
    )
    op.add_column(
        "repositories",
        sa.Column(
            "github_archived", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.create_index(
        "uq_repositories_github_repository_id",
        "repositories",
        ["github_repository_id"],
        unique=True,
        postgresql_where=sa.text("github_repository_id IS NOT NULL"),
    )
    op.add_column("requirements", sa.Column("project_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_requirements_project_id_projects",
        "requirements",
        "projects",
        ["project_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_requirements_project_id", "requirements", ["project_id"])
    op.create_table(
        "project_requirement_repositories",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("requirement_id", sa.Uuid(), nullable=False),
        sa.Column("repository_id", sa.Uuid(), nullable=False),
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
        sa.ForeignKeyConstraint(
            ["requirement_id"], ["requirements.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["repository_id"], ["repositories.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "requirement_id",
            "repository_id",
            name="uq_project_requirement_repositories_pair",
        ),
    )
    op.create_index(
        "ix_project_requirement_repositories_repository",
        "project_requirement_repositories",
        ["repository_id"],
    )
    # Preserve existing workspace organization: create one default project and link current resources.
    op.execute(
        sa.text("""
        INSERT INTO projects (id, workspace_id, name, slug, description, created_by, created_at, updated_at)
        SELECT gen_random_uuid(), w.id, left(w.name, 246) || ' Project', 'default', 'Default project created during project migration', w.created_by, now(), now()
        FROM workspaces w
        WHERE EXISTS (SELECT 1 FROM repositories r WHERE r.workspace_id = w.id)
           OR EXISTS (SELECT 1 FROM requirements q WHERE q.workspace_id = w.id)
    """)
    )
    op.execute(
        sa.text("""
        INSERT INTO project_repositories (id, project_id, repository_id, linked_by, created_at, updated_at)
        SELECT gen_random_uuid(), p.id, r.id, p.created_by, now(), now()
        FROM projects p JOIN repositories r ON r.workspace_id = p.workspace_id
        WHERE p.slug = 'default'
    """)
    )
    op.execute(
        sa.text("""
        UPDATE requirements q SET project_id = p.id
        FROM projects p WHERE p.workspace_id = q.workspace_id AND p.slug = 'default'
    """)
    )
    op.execute(
        sa.text("""
        INSERT INTO project_requirement_repositories (id, requirement_id, repository_id, created_at, updated_at)
        SELECT gen_random_uuid(), q.id, q.repository_id, now(), now()
        FROM requirements q WHERE q.project_id IS NOT NULL
        ON CONFLICT (requirement_id, repository_id) DO NOTHING
    """)
    )


def downgrade() -> None:
    op.drop_index(
        "ix_project_requirement_repositories_repository",
        table_name="project_requirement_repositories",
    )
    op.drop_table("project_requirement_repositories")
    op.drop_index("ix_requirements_project_id", table_name="requirements")
    op.drop_constraint(
        "fk_requirements_project_id_projects", "requirements", type_="foreignkey"
    )
    op.drop_column("requirements", "project_id")
    op.drop_index("uq_repositories_github_repository_id", table_name="repositories")
    op.drop_column("repositories", "github_archived")
    op.drop_column("repositories", "github_owner")
    op.drop_column("repositories", "github_repository_id")
    op.drop_index(
        "ix_project_repositories_repository", table_name="project_repositories"
    )
    op.drop_table("project_repositories")
    op.drop_index("ix_projects_workspace_id", table_name="projects")
    op.drop_table("projects")
