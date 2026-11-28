import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.approval import consume_approval, request_approval
from app.mcp.policy.workspace import require_workspace_role
from app.modules.requirement.services.mcp_service import (
    list_workspace_requirements as list_requirements,
)
from app.modules.requirement.services.req_service import (
    create_requirement_for_actor,
    delete_requirement_for_actor,
    update_requirement_for_actor,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_requirements(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
        return await list_requirements(db, actor, limit, offset)


async def create_requirement(
    workspace_id: str,
    repository_id: str,
    title: str,
    text: str,
) -> dict[str, Any]:
    if len(title.strip()) > 512:
        raise ValueError("title must be at most 512 characters")
    if not title.strip() or not text.strip():
        raise ValueError("title and text are required")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        requirement = await create_requirement_for_actor(
            db,
            actor,
            uuid.UUID(repository_id),
            title.strip(),
            text.strip(),
        )
        return {
            "id": str(requirement.id),
            "title": requirement.title,
            "version_number": requirement.version_number,
            "workspace_id": str(requirement.workspace_id),
        }


async def update_requirement(
    workspace_id: str,
    requirement_id: str,
    title: str,
    text: str,
) -> dict[str, Any]:
    if len(title.strip()) > 512:
        raise ValueError("title must be at most 512 characters")
    if not title.strip() or not text.strip():
        raise ValueError("title and text are required")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        requirement = await update_requirement_for_actor(
            db,
            actor,
            uuid.UUID(requirement_id),
            title.strip(),
            text.strip(),
        )
        return {
            "id": str(requirement.id),
            "title": requirement.title,
            "version_number": requirement.version_number,
            "workspace_id": str(requirement.workspace_id),
        }


async def delete_requirement(
    workspace_id: str,
    requirement_id: str,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {"workspace_id": workspace_id, "requirement_id": requirement_id}
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")

    if approval_id is None:
        challenge = await request_approval(
            actor,
            "delete_requirement",
            arguments,
            "Permanently delete a requirement and its dependent analysis, review draft, and version records.",
        )
        return {
            "approval_required": True,
            "approval_id": challenge.approval_id,
            "expires_in": challenge.expires_in,
            "description": challenge.description,
        }

    if not await consume_approval(
        approval_id,
        actor,
        "delete_requirement",
        arguments,
    ):
        raise PermissionError("Approval is invalid, expired, or bound to different arguments")

    async with AsyncSessionLocal() as db:
        await delete_requirement_for_actor(db, actor, uuid.UUID(requirement_id))
        return {"deleted": True, "requirement_id": requirement_id}