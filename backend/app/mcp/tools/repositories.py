import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.workspace import require_workspace_role
from app.modules.repository.services.mcp_service import (
    list_workspace_repositories as list_repositories,
    read_workspace_repository_file,
    reindex_workspace_repository as reindex_repository,
    search_workspace_repository_code,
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


async def search_workspace_code(
    workspace_id: str,
    repository_id: str,
    query: str,
    top_k: int = 8,
) -> dict[str, Any]:
    if not query.strip():
        raise ValueError("query is required")
    if not 1 <= top_k <= 25:
        raise ValueError("top_k must be 1-25")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await search_workspace_repository_code(
            db, actor, uuid.UUID(repository_id), query.strip(), top_k=top_k
        )


async def read_repository_file(
    workspace_id: str,
    repository_id: str,
    file_path: str,
    start_line: int | None = None,
    end_line: int | None = None,
) -> dict[str, Any]:
    if not file_path.strip():
        raise ValueError("file_path is required")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await read_workspace_repository_file(
            db,
            actor,
            uuid.UUID(repository_id),
            file_path.strip(),
            start_line=start_line,
            end_line=end_line,
        )
