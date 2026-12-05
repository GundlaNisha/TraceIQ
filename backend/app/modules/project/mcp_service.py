from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.project.models import Project, ProjectDocument, ProjectRepository
from app.modules.repository.models.repo import Repository
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_projects_service(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    projects = (
        await db.execute(
            select(Project)
            .where(Project.workspace_id == actor.workspace_id)
            .order_by(Project.name, Project.id)
            .limit(limit)
            .offset(offset)
        )
    ).scalars().all()

    items: list[dict[str, Any]] = []
    for project in projects:
        repos = (
            await db.execute(
                select(Repository.id, Repository.name)
                .join(ProjectRepository, ProjectRepository.repository_id == Repository.id)
                .where(ProjectRepository.project_id == project.id)
            )
        ).all()
        doc_count = (
            await db.execute(
                select(func.count())
                .select_from(ProjectDocument)
                .where(ProjectDocument.project_id == project.id)
            )
        ).scalar_one()
        items.append(
            {
                "id": str(project.id),
                "name": project.name,
                "slug": project.slug,
                "description": project.description,
                "repositories": [{"id": str(rid), "name": rname} for rid, rname in repos],
                "document_count": doc_count,
            }
        )

    return {"items": items, "limit": limit, "offset": offset}


async def list_project_documents_service(
    db: AsyncSession,
    actor: ActorContext,
    project_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    project = await db.get(Project, project_id)
    if project is None or project.workspace_id != actor.workspace_id:
        raise PermissionError("Project is outside the authorized workspace")

    docs = (
        await db.execute(
            select(ProjectDocument)
            .where(ProjectDocument.project_id == project_id)
            .order_by(ProjectDocument.updated_at.desc())
        )
    ).scalars().all()
    return {
        "project_id": str(project.id),
        "project_name": project.name,
        "items": [
            {
                "id": str(doc.id),
                "title": doc.title,
                "file_name": doc.file_name,
                "version_number": doc.version_number,
                "content_preview": (doc.extracted_text or "")[:1500],
                "updated_at": doc.updated_at.isoformat() if doc.updated_at else None,
            }
            for doc in docs
        ],
    }
