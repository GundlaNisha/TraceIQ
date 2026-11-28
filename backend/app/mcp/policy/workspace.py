from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

ROLE_RANK = {
    WorkspaceRole.viewer: 0,
    WorkspaceRole.member: 1,
    WorkspaceRole.admin: 2,
    WorkspaceRole.owner: 3,
}


async def require_workspace_role(
    db: AsyncSession,
    actor: ActorContext,
    workspace_id: UUID,
    minimum_role: WorkspaceRole = WorkspaceRole.viewer,
) -> WorkspaceMember:
    if workspace_id != actor.workspace_id:
        raise PermissionError("Workspace does not match the authorized actor context")

    result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == actor.user_id,
        )
    )
    member = result.scalar_one_or_none()
    if member is None or ROLE_RANK[member.role] < ROLE_RANK[minimum_role]:
        raise PermissionError("Insufficient workspace permissions")
    return member