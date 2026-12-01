from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.project.models import Project, ProjectDocument, ProjectRepository

MAX_PROJECT_DOCUMENTS_PER_CONTEXT = 200
MAX_PROJECT_DOCUMENT_EXCERPT_CHARS = 4_000


async def load_project_document_context(
    db: AsyncSession,
    repository_id: uuid.UUID,
    *,
    preferred_project_id: uuid.UUID | None = None,
    max_chars: int = 24_000,
) -> list[dict[str, str]]:
    """Load latest source-document versions shared by the repository's projects.

    When a linked requirement identifies its project, prefer that project to
    avoid pulling unrelated project context into the operation. If there is no
    preferred project, include documents from each project that contains the
    repository, bounded by document and character limits.
    """
    if max_chars <= 0:
        return []

    project_rows = await db.execute(
        select(Project.id, Project.name)
        .join(ProjectRepository, ProjectRepository.project_id == Project.id)
        .where(ProjectRepository.repository_id == repository_id)
        .order_by(Project.name, Project.id)
    )
    projects = {project_id: name for project_id, name in project_rows.all()}
    if preferred_project_id is not None:
        if preferred_project_id not in projects:
            return []
        project_ids = [preferred_project_id]
    else:
        project_ids = list(projects)
    if not project_ids:
        return []

    ranked_versions = (
        select(
            ProjectDocument.id.label("document_id"),
            func.row_number()
            .over(
                partition_by=(ProjectDocument.project_id, ProjectDocument.filename_key),
                order_by=(
                    ProjectDocument.version_number.desc(),
                    ProjectDocument.created_at.desc(),
                ),
            )
            .label("version_rank"),
        )
        .where(ProjectDocument.project_id.in_(project_ids))
        .subquery()
    )
    result = await db.execute(
        select(
            ProjectDocument.project_id,
            ProjectDocument.filename,
            ProjectDocument.version_number,
            func.substr(ProjectDocument.content, 1, MAX_PROJECT_DOCUMENT_EXCERPT_CHARS),
        )
        .join(ranked_versions, ranked_versions.c.document_id == ProjectDocument.id)
        .where(ranked_versions.c.version_rank == 1)
        .order_by(ProjectDocument.project_id, ProjectDocument.filename_key)
        .limit(MAX_PROJECT_DOCUMENTS_PER_CONTEXT)
    )

    rows = result.all()
    documents: list[dict[str, str]] = []
    remaining_chars = max_chars
    for index, (project_id, filename, version_number, content) in enumerate(rows):
        if remaining_chars <= 0:
            break
        documents_left = len(rows) - index
        excerpt_budget = min(
            MAX_PROJECT_DOCUMENT_EXCERPT_CHARS,
            max(1, remaining_chars // documents_left),
        )
        excerpt = str(content or "")[
            :excerpt_budget
        ]
        if not excerpt.strip():
            continue
        documents.append(
            {
                "project": projects.get(project_id, "Project"),
                "filename": filename,
                "version": str(version_number),
                "content": excerpt,
            }
        )
        remaining_chars -= len(excerpt)
    return documents
