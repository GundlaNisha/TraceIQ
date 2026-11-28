import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.audit.models.audit import AuditLog
from app.modules.auth.models.user import User
from app.modules.workspace.models.workspace import (
    WorkspaceInvitation,
    WorkspaceMember,
    WorkspaceRole,
)

ALLOWED_ASSIGNABLE_ROLES = {
    "viewer": WorkspaceRole.viewer,
    "member": WorkspaceRole.member,
    "admin": WorkspaceRole.admin,
}


async def list_workspace_members(
    db: AsyncSession,
    workspace_id: UUID,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    result = await db.execute(
        select(WorkspaceMember.user_id, WorkspaceMember.role, WorkspaceMember.created_at)
        .where(WorkspaceMember.workspace_id == workspace_id)
        .order_by(WorkspaceMember.created_at, WorkspaceMember.user_id)
        .limit(limit)
        .offset(offset)
    )
    return {
        "items": [
            {
                "user_id": user_id,
                "role": role.value,
                "joined_at": joined_at.isoformat(),
            }
            for user_id, role, joined_at in result.all()
        ],
        "limit": limit,
        "offset": offset,
    }


async def invite_workspace_member_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    *,
    email: str,
    role: str = "member",
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
    resolved_role = ALLOWED_ASSIGNABLE_ROLES.get(role)
    if resolved_role is None:
        raise ValueError("role must be viewer, member, or admin")

    existing_user = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if existing_user is not None:
        existing_member = (
            await db.execute(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == actor.workspace_id,
                    WorkspaceMember.user_id == existing_user.id,
                )
            )
        ).scalar_one_or_none()
        if existing_member is not None:
            raise ValueError("User is already a member of this workspace")

    expires_at = (datetime.now(UTC) + timedelta(days=7)).replace(tzinfo=None)
    invitation = WorkspaceInvitation(
        workspace_id=actor.workspace_id,
        email=email.strip().lower(),
        role=resolved_role,
        token=secrets.token_urlsafe(32),
        invited_by=actor.user_id,
        expires_at=expires_at,
    )
    db.add(invitation)
    await db.flush()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.workspace.invite",
            resource_type="workspace_invitation",
            resource_id=str(invitation.id),
        )
    )
    await db.commit()
    await cache.invalidate_workspace(actor.workspace_id, "invites")
    return {
        "id": str(invitation.id),
        "workspace_id": str(actor.workspace_id),
        "email": invitation.email,
        "role": resolved_role.value,
        "expires_at": invitation.expires_at.isoformat(),
    }


async def update_workspace_member_role_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    *,
    target_user_id: str,
    role: str,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
    resolved_role = ALLOWED_ASSIGNABLE_ROLES.get(role)
    if resolved_role is None:
        raise ValueError("role must be viewer, member, or admin")

    target = (
        await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == actor.workspace_id,
                WorkspaceMember.user_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if target is None:
        raise LookupError("Workspace member not found")
    if target.role == WorkspaceRole.owner:
        raise PermissionError("Cannot modify the workspace owner's role")

    target.role = resolved_role
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.workspace.role_update",
            resource_type="workspace_member",
            resource_id=target_user_id,
        )
    )
    await db.commit()
    await cache.invalidate_workspace(actor.workspace_id, "members")
    await cache.invalidate_workspace(actor.workspace_id, "summary")
    await cache.invalidate_user(target_user_id)
    return {
        "workspace_id": str(actor.workspace_id),
        "user_id": target_user_id,
        "role": target.role.value,
    }


async def remove_workspace_member_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    *,
    target_user_id: str,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
    target = (
        await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == actor.workspace_id,
                WorkspaceMember.user_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if target is None:
        raise LookupError("Workspace member not found")
    if target.role == WorkspaceRole.owner:
        raise PermissionError("Cannot remove the workspace owner")

    await db.delete(target)
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.workspace.member_remove",
            resource_type="workspace_member",
            resource_id=target_user_id,
        )
    )
    await db.commit()
    await cache.invalidate_workspace(actor.workspace_id)
    await cache.invalidate_user(target_user_id)
    return {
        "workspace_id": str(actor.workspace_id),
        "user_id": target_user_id,
        "removed": True,
    }
