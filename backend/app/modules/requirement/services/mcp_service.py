from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement


async def list_workspace_requirements(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    result = await db.execute(
        select(Requirement, Repository.name.label("repository_name"))
        .join(Repository, Requirement.repository_id == Repository.id)
        .where(Requirement.workspace_id == actor.workspace_id)
        .order_by(Requirement.updated_at.desc(), Requirement.id)
        .limit(limit)
        .offset(offset)
    )
    rows = result.all()
    return {
        "items": [
            {
                "id": str(requirement.id),
                "title": requirement.title,
                "text": requirement.text[:2000],
                "repository_id": str(requirement.repository_id),
                "repository_name": repository_name,
                "version_number": requirement.version_number,
                "jira_issue_key": requirement.jira_issue_key,
                "jira_status": requirement.jira_status,
                "updated_at": requirement.updated_at.isoformat(),
            }
            for requirement, repository_name in rows
        ],
        "limit": limit,
        "offset": offset,
    }