import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.workspace import require_workspace_role
from app.modules.agent.services.mcp_service import (
    create_actor_workspace_session,
    decide_actor_agent_approval,
    list_actor_workspace_sessions as list_sessions,
    send_actor_agent_message,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_agent_sessions(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
        return await list_sessions(db, actor, limit, offset)


async def create_agent_session(
    workspace_id: str,
    title: str | None = None,
    repository_id: str | None = None,
    requirement_id: str | None = None,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await create_actor_workspace_session(
            db,
            actor,
            title=title,
            repository_id=uuid.UUID(repository_id) if repository_id else None,
            requirement_id=uuid.UUID(requirement_id) if requirement_id else None,
        )


async def send_agent_message(
    workspace_id: str,
    session_id: str,
    content: str,
) -> dict[str, Any]:
    if not content.strip():
        raise ValueError("content is required")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await send_actor_agent_message(
            db, actor, session_id=uuid.UUID(session_id), content=content.strip()
        )


async def decide_agent_approval(
    workspace_id: str,
    session_id: str,
    approval_id: str,
    action: str,
    user_feedback: str | None = None,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await decide_actor_agent_approval(
            db,
            actor,
            session_id=uuid.UUID(session_id),
            approval_id=uuid.UUID(approval_id),
            action=action,
            user_feedback=user_feedback,
        )
