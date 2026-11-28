from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.approval import issue_approval_challenge, verify_and_audit_approval
from app.mcp.policy.workspace import require_workspace_role
from app.modules.workspace.models.workspace import WorkspaceRole
from app.modules.workspace.services.mcp_service import (
    invite_workspace_member_for_actor,
    list_workspace_members as get_workspace_members,
    remove_workspace_member_for_actor,
    update_workspace_member_role_for_actor,
)


async def list_workspace_members(
    workspace_id: str,
    limit: int = 50,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
        return await get_workspace_members(db, actor.workspace_id, limit, offset)


async def invite_workspace_member(
    workspace_id: str,
    email: str,
    role: str = "member",
    approval_id: str | None = None,
) -> dict[str, Any]:
    cleaned_email = email.strip().lower()
    if "@" not in cleaned_email:
        raise ValueError("A valid email address is required")

    arguments = {"workspace_id": workspace_id, "email": cleaned_email, "role": role}
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "invite_workspace_member",
            arguments,
            f"Invite {cleaned_email} to workspace {workspace_id} as {role}.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
        await verify_and_audit_approval(
            db, actor, "invite_workspace_member", arguments, approval_id
        )
        return await invite_workspace_member_for_actor(
            db, actor, email=cleaned_email, role=role
        )


async def update_workspace_member_role(
    workspace_id: str,
    target_user_id: str,
    role: str,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {
        "workspace_id": workspace_id,
        "target_user_id": target_user_id,
        "role": role,
    }
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "update_workspace_member_role",
            arguments,
            f"Change role of member {target_user_id} in workspace {workspace_id} to {role}.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
        await verify_and_audit_approval(
            db, actor, "update_workspace_member_role", arguments, approval_id
        )
        return await update_workspace_member_role_for_actor(
            db, actor, target_user_id=target_user_id, role=role
        )


async def remove_workspace_member(
    workspace_id: str,
    target_user_id: str,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {"workspace_id": workspace_id, "target_user_id": target_user_id}
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "remove_workspace_member",
            arguments,
            f"Remove member {target_user_id} from workspace {workspace_id}.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
        await verify_and_audit_approval(
            db, actor, "remove_workspace_member", arguments, approval_id
        )
        return await remove_workspace_member_for_actor(
            db, actor, target_user_id=target_user_id
        )
