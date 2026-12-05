import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context
from app.modules.project.mcp_service import (
    list_project_documents_service,
    list_workspace_projects_service,
)


async def list_workspace_projects(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await list_workspace_projects_service(db, actor, limit, offset)


async def list_project_documents(
    workspace_id: str,
    project_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await list_project_documents_service(db, actor, uuid.UUID(project_id))
