import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.workspace import require_workspace_role
from app.modules.repository.services.mcp_service import (
    list_workspace_repositories as list_repositories,
    reindex_workspace_repository as reindex_repository,
    sync_workspace_repository as sync_repository,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_repositories(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
        return await list_repositories(db, actor, limit, offset)


async def sync_workspace_repository(
    workspace_id: str,
    repository_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await sync_repository(db, actor, uuid.UUID(repository_id))


async def reindex_workspace_repository(
    workspace_id: str,
    repository_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await reindex_repository(db, actor, uuid.UUID(repository_id))
