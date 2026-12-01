import secrets
import uuid
from datetime import UTC, datetime, timedelta
from re import sub

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache, cached
from app.core.deps import get_current_user, get_current_user_optional
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.repository.models.repo import Repository
from app.modules.repository.schemas.repo import RepoResponse
from app.modules.requirement.models.req import Requirement
from app.modules.requirement.schemas.req_schemas import ReqResponse
from app.modules.workspace.models.workspace import (
    Workspace,
    WorkspaceInvitation,
    WorkspaceMember,
    WorkspaceRole,
)
from app.modules.workspace.schemas.workspace import (
    InviteCreate,
    MemberRoleUpdate,
    UserInvitationResponse,
    WorkspaceCreate,
    WorkspaceInvitePreview,
    WorkspaceInviteResponse,
    WorkspaceMemberResponse,
    WorkspaceRepoAssign,
    WorkspaceResponse,
    WorkspaceSummaryResponse,
    WorkspaceUpdate,
)

router = APIRouter(prefix="/api/v1/workspaces", tags=["workspaces"])

INVITE_EXPIRE_DAYS = 7


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _slugify(name: str) -> str:
    slug = name.strip().lower()
    slug = sub(r"[^a-z0-9]+", "-", slug).strip("-")
    return slug[:80]


async def _get_member(
    workspace_id: uuid.UUID,
    user_id: str,
    db: AsyncSession,
) -> WorkspaceMember | None:
    result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    return result.scalar_one_or_none()


async def require_workspace_member(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceMember:
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")
    return member


async def require_workspace_admin(
    workspace_id: uuid.UUID,
    member: WorkspaceMember = Depends(require_workspace_member),
) -> WorkspaceMember:
    _require_role(member, WorkspaceRole.admin)
    return member


def _require_role(member: WorkspaceMember | None, minimum: WorkspaceRole) -> None:
    """Raise ForbiddenError if member does not have at least the required role."""
    hierarchy = [
        WorkspaceRole.viewer,
        WorkspaceRole.member,
        WorkspaceRole.admin,
        WorkspaceRole.owner,
    ]
    if member is None or hierarchy.index(member.role) < hierarchy.index(minimum):
        raise ForbiddenError("Insufficient workspace permissions")


# ---------------------------------------------------------------------------
# Workspace CRUD
# ---------------------------------------------------------------------------


@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    body: WorkspaceCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new workspace. The creator becomes the owner."""
    base_slug = _slugify(body.name)

    # Ensure unique slug
    slug = base_slug
    suffix = 1
    while True:
        existing = await db.execute(select(Workspace).where(Workspace.slug == slug))
        if not existing.scalar_one_or_none():
            break
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    workspace = Workspace(
        name=body.name.strip(),
        slug=slug,
        description=body.description,
        created_by=current_user.id,
    )
    db.add(workspace)
    await db.flush()  # get workspace.id

    # Add creator as owner member
    owner_member = WorkspaceMember(
        workspace_id=workspace.id,
        user_id=current_user.id,
        role=WorkspaceRole.owner,
    )
    db.add(owner_member)
    await db.commit()
    await db.refresh(workspace)
    await cache.invalidate_user(current_user.id)
    return workspace


@router.get("", response_model=list[WorkspaceResponse])
@cached(ttl=300, prefix="user:{current_user.id}:workspaces")
async def list_workspaces(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all workspaces the current user is a member of."""
    result = await db.execute(
        select(Workspace)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == current_user.id)
        .order_by(Workspace.created_at.desc())
    )
    return result.scalars().all()


@router.get(
    "/{workspace_id}",
    response_model=WorkspaceResponse,
    dependencies=[Depends(require_workspace_member)],
)
@cached(ttl=300, prefix="ws:{workspace_id}:detail")
async def get_workspace(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a workspace by ID (must be a member)."""
    workspace = await db.get(Workspace, workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")
    return workspace


@router.get(
    "/{workspace_id}/summary",
    response_model=WorkspaceSummaryResponse,
    dependencies=[Depends(require_workspace_member)],
)
@cached(ttl=120, prefix="ws:{workspace_id}:summary")
async def get_workspace_summary(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a summary of workspace resources (counts for repos, requirements, members, and user role)."""
    workspace = await db.get(Workspace, workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")

    member_count_res = await db.execute(
        select(func.count(WorkspaceMember.id)).where(
            WorkspaceMember.workspace_id == workspace_id
        )
    )
    member_count = member_count_res.scalar() or 0

    repo_count_res = await db.execute(
        select(func.count(Repository.id)).where(
            Repository.workspace_id == workspace_id
        )
    )
    repo_count = repo_count_res.scalar() or 0

    req_count_res = await db.execute(
        select(func.count(Requirement.id)).where(
            Requirement.workspace_id == workspace_id
        )
    )
    req_count = req_count_res.scalar() or 0

    return WorkspaceSummaryResponse(
        workspace=WorkspaceResponse.model_validate(workspace),
        member_count=member_count,
        repository_count=repo_count,
        requirement_count=req_count,
        user_role=member.role.value if hasattr(member.role, "value") else str(member.role),
    )


@router.patch("/{workspace_id}", response_model=WorkspaceResponse)
async def update_workspace(
    workspace_id: uuid.UUID,
    body: WorkspaceUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update workspace name / description. Requires admin or owner role."""
    workspace = await db.get(Workspace, workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")
    member = await _get_member(workspace_id, current_user.id, db)
    _require_role(member, WorkspaceRole.admin)

    if body.name is not None:
        workspace.name = body.name.strip()
    if body.description is not None:
        workspace.description = body.description

    await db.commit()
    await db.refresh(workspace)
    await cache.invalidate_workspace(workspace_id)
    await cache.invalidate_user(current_user.id)
    return workspace


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a workspace. Owner only."""
    workspace = await db.get(Workspace, workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")
    member = await _get_member(workspace_id, current_user.id, db)
    _require_role(member, WorkspaceRole.owner)

    member_ids = list(
        (await db.scalars(
            select(WorkspaceMember.user_id).where(
                WorkspaceMember.workspace_id == workspace_id
            )
        )).all()
    )

    await db.delete(workspace)
    await db.commit()
    await cache.invalidate_workspace(workspace_id)
    for member_id in member_ids:
        await cache.invalidate_user(member_id)
    await cache.delete_pattern("repo:*:detail*")


# ---------------------------------------------------------------------------
# Workspace Repositories & Requirements
# ---------------------------------------------------------------------------


@router.get(
    "/{workspace_id}/repositories",
    response_model=list[RepoResponse],
    dependencies=[Depends(require_workspace_member)],
)
@cached(ttl=300, prefix="ws:{workspace_id}:repos")
async def list_workspace_repositories(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all repositories linked to this workspace."""
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")

    result = await db.execute(
        select(Repository)
        .where(Repository.workspace_id == workspace_id)
        .order_by(Repository.created_at.desc())
    )
    return result.scalars().all()


@router.post("/{workspace_id}/repositories", response_model=RepoResponse)
async def assign_repository_to_workspace(
    workspace_id: uuid.UUID,
    body: WorkspaceRepoAssign,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Link an existing repository to this workspace. Requires admin or owner role."""
    member = await _get_member(workspace_id, current_user.id, db)
    _require_role(member, WorkspaceRole.admin)

    repo = await db.get(Repository, body.repository_id)
    if not repo:
        raise NotFoundError("Repository not found")

    repo.workspace_id = workspace_id
    await db.commit()
    await db.refresh(repo)
    await cache.invalidate_workspace(workspace_id)
    await cache.delete_pattern(f"repo:{body.repository_id}:detail*")
    await cache.invalidate_user(current_user.id, "repos")
    return repo


@router.delete("/{workspace_id}/repositories/{repository_id}", response_model=RepoResponse)
async def unlink_repository_from_workspace(
    workspace_id: uuid.UUID,
    repository_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Unlink a repository from this workspace (sets workspace_id to NULL). Requires admin+."""
    member = await _get_member(workspace_id, current_user.id, db)
    _require_role(member, WorkspaceRole.admin)

    repo = await db.get(Repository, repository_id)
    if not repo:
        raise NotFoundError("Repository not found")
    if repo.workspace_id != workspace_id:
        raise HTTPException(status_code=400, detail="Repository is not in this workspace")

    repo.workspace_id = None
    await db.commit()
    await db.refresh(repo)
    await cache.invalidate_workspace(workspace_id)
    await cache.delete_pattern(f"repo:{repository_id}:detail*")
    await cache.invalidate_user(current_user.id, "repos")
    return repo


@router.get(
    "/{workspace_id}/requirements",
    response_model=list[ReqResponse],
    dependencies=[Depends(require_workspace_member)],
)
@cached(ttl=300, prefix="ws:{workspace_id}:requirements")
async def list_workspace_requirements(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all requirements belonging to this workspace."""
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")

    result = await db.execute(
        select(Requirement)
        .where(Requirement.workspace_id == workspace_id)
        .order_by(Requirement.created_at.desc())
    )
    return result.scalars().all()


# ---------------------------------------------------------------------------
# Member management
# ---------------------------------------------------------------------------


@router.get(
    "/{workspace_id}/members",
    response_model=list[WorkspaceMemberResponse],
    dependencies=[Depends(require_workspace_member)],
)
@cached(ttl=300, prefix="ws:{workspace_id}:members")
async def list_members(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all members of a workspace with joined user profile details."""
    member = await _get_member(workspace_id, current_user.id, db)
    if not member:
        raise ForbiddenError("Not a member of this workspace")

    result = await db.execute(
        select(WorkspaceMember, User)
        .outerjoin(User, WorkspaceMember.user_id == User.id)
        .where(WorkspaceMember.workspace_id == workspace_id)
        .order_by(WorkspaceMember.created_at)
    )

    members_list: list[WorkspaceMemberResponse] = []
    for wm, u in result.all():
        members_list.append(
            WorkspaceMemberResponse(
                id=wm.id,
                workspace_id=wm.workspace_id,
                user_id=wm.user_id,
                user_name=u.name if u else None,
                user_email=u.email if u else None,
                user_image=u.image if u else None,
                role=wm.role.value if hasattr(wm.role, "value") else str(wm.role),
                invited_by=wm.invited_by,
                created_at=wm.created_at,
            )
        )
    return members_list


@router.patch("/{workspace_id}/members/{target_user_id}", response_model=WorkspaceMemberResponse)
async def update_member_role(
    workspace_id: uuid.UUID,
    target_user_id: str,
    body: MemberRoleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change a member's role. Requires admin+. Cannot demote the owner."""
    actor = await _get_member(workspace_id, current_user.id, db)
    _require_role(actor, WorkspaceRole.admin)

    target = await _get_member(workspace_id, target_user_id, db)
    if not target:
        raise NotFoundError("Member not found")
    if target.role == WorkspaceRole.owner:
        raise HTTPException(status_code=400, detail="Cannot change the workspace owner's role")

    target.role = WorkspaceRole(body.role)
    await db.commit()
    await db.refresh(target)
    await cache.invalidate_workspace(workspace_id)
    await cache.invalidate_user(target_user_id)

    # Fetch user info for response
    u = await db.get(User, target_user_id)
    return WorkspaceMemberResponse(
        id=target.id,
        workspace_id=target.workspace_id,
        user_id=target.user_id,
        user_name=u.name if u else None,
        user_email=u.email if u else None,
        user_image=u.image if u else None,
        role=target.role.value if hasattr(target.role, "value") else str(target.role),
        invited_by=target.invited_by,
        created_at=target.created_at,
    )


@router.delete("/{workspace_id}/members/{target_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    workspace_id: uuid.UUID,
    target_user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove a member. Admins can remove others; members can remove themselves."""
    actor = await _get_member(workspace_id, current_user.id, db)
    if not actor:
        raise ForbiddenError("Not a member of this workspace")

    target = await _get_member(workspace_id, target_user_id, db)
    if not target:
        raise NotFoundError("Member not found")

    # Self-removal is always allowed; removing others requires admin+
    if target_user_id != current_user.id:
        _require_role(actor, WorkspaceRole.admin)

    if target.role == WorkspaceRole.owner:
        raise HTTPException(status_code=400, detail="Cannot remove the workspace owner")

    await db.delete(target)
    await db.commit()
    await cache.invalidate_workspace(workspace_id)
    await cache.invalidate_user(target_user_id)
    await cache.delete_pattern(f"repo:*:detail:principal:{target_user_id}")


# ---------------------------------------------------------------------------
# Invitations
# ---------------------------------------------------------------------------


@router.post("/{workspace_id}/invite", response_model=WorkspaceInviteResponse)
async def invite_member(
    workspace_id: uuid.UUID,
    body: InviteCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Invite someone by email. Returns the invite record including the token (for link sharing)."""
    actor = await _get_member(workspace_id, current_user.id, db)
    _require_role(actor, WorkspaceRole.admin)

    workspace = await db.get(Workspace, workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")

    # Check if the email is already a member
    user_result = await db.execute(
        select(User).where(func.lower(User.email) == body.email.strip().lower())
    )
    existing_user = user_result.scalar_one_or_none()
    if existing_user:
        existing_member = await _get_member(workspace_id, existing_user.id, db)
        if existing_member:
            raise HTTPException(status_code=409, detail="User is already a member of this workspace")

    token = secrets.token_urlsafe(32)
    invitation = WorkspaceInvitation(
        workspace_id=workspace_id,
        email=body.email,
        role=WorkspaceRole(body.role),
        token=token,
        invited_by=current_user.id,
        expires_at=(datetime.now(UTC) + timedelta(days=INVITE_EXPIRE_DAYS)).replace(tzinfo=None),
    )
    db.add(invitation)
    await db.commit()
    await db.refresh(invitation)
    await cache.invalidate_workspace(workspace_id, "invites")
    if existing_user:
        await cache.invalidate_user(existing_user.id, "invites")
    return invitation


@router.get("/invites/me", response_model=list[UserInvitationResponse])
@cached(ttl=180, prefix="user:{current_user.id}:invites")
async def list_my_invitations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List pending workspace invitations sent to the authenticated user's email."""
    if not current_user.email:
        return []

    now = datetime.now(UTC).replace(tzinfo=None)
    result = await db.execute(
        select(WorkspaceInvitation, Workspace, User)
        .join(Workspace, WorkspaceInvitation.workspace_id == Workspace.id)
        .outerjoin(User, WorkspaceInvitation.invited_by == User.id)
        .where(
            func.lower(WorkspaceInvitation.email) == current_user.email.lower(),
            WorkspaceInvitation.accepted_at.is_(None),
            WorkspaceInvitation.expires_at > now,
        )
        .order_by(WorkspaceInvitation.created_at.desc())
    )

    invitations_list: list[UserInvitationResponse] = []
    for inv, ws, inviter in result.all():
        invitations_list.append(
            UserInvitationResponse(
                id=inv.id,
                workspace_id=ws.id,
                workspace_name=ws.name,
                workspace_slug=ws.slug,
                workspace_description=ws.description,
                email=inv.email,
                role=inv.role.value if hasattr(inv.role, "value") else str(inv.role),
                token=inv.token,
                invited_by_name=inviter.name if inviter else None,
                invited_by_email=inviter.email if inviter else None,
                created_at=inv.created_at,
                expires_at=inv.expires_at,
            )
        )
    return invitations_list


@router.get("/join/{token}", response_model=WorkspaceInvitePreview)
@router.get("/invites/{token}/preview", response_model=WorkspaceInvitePreview)
async def preview_invite(
    token: str,
    current_user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Preview a workspace invitation without modifying state.
    Safe, idempotent, and accessible both before and after user authentication.
    """
    result = await db.execute(
        select(WorkspaceInvitation).where(WorkspaceInvitation.token == token)
    )
    invitation = result.scalar_one_or_none()
    if not invitation:
        raise NotFoundError("Invitation not found or invalid token")

    workspace = await db.get(Workspace, invitation.workspace_id)
    if not workspace:
        raise NotFoundError("Workspace not found")

    inviter = await db.get(User, invitation.invited_by)
    now = datetime.now(UTC)
    is_expired = invitation.expires_at.replace(tzinfo=UTC) < now
    already_accepted = invitation.accepted_at is not None

    is_current_user_member = False
    current_user_role = None

    if current_user:
        member = await _get_member(invitation.workspace_id, current_user.id, db)
        if member:
            is_current_user_member = True
            current_user_role = (
                member.role.value if hasattr(member.role, "value") else str(member.role)
            )

    return WorkspaceInvitePreview(
        workspace_id=workspace.id,
        workspace_name=workspace.name,
        workspace_slug=workspace.slug,
        workspace_description=workspace.description,
        email=invitation.email,
        role=invitation.role.value if hasattr(invitation.role, "value") else str(invitation.role),
        invited_by_name=inviter.name if inviter else None,
        invited_by_email=inviter.email if inviter else None,
        created_at=invitation.created_at,
        expires_at=invitation.expires_at,
        is_expired=is_expired,
        already_accepted=already_accepted,
        is_current_user_member=is_current_user_member,
        current_user_role=current_user_role,
    )


@router.post("/join/{token}", response_model=WorkspaceResponse)
@router.post("/join/{token}/accept", response_model=WorkspaceResponse)
async def accept_invite(
    token: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Explicitly accept a workspace invitation via token. Adds the current user as a member."""
    result = await db.execute(
        select(WorkspaceInvitation).where(WorkspaceInvitation.token == token)
    )
    invitation = result.scalar_one_or_none()

    if not invitation:
        raise NotFoundError("Invitation not found or invalid token")
    if invitation.accepted_at is not None:
        raise HTTPException(status_code=410, detail="Invitation has already been accepted")
    if invitation.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise HTTPException(status_code=410, detail="Invitation has expired")

    # Check if already a member
    existing = await _get_member(invitation.workspace_id, current_user.id, db)
    if existing:
        raise HTTPException(status_code=409, detail="You are already a member of this workspace")

    member = WorkspaceMember(
        workspace_id=invitation.workspace_id,
        user_id=current_user.id,
        role=invitation.role,
        invited_by=invitation.invited_by,
    )
    db.add(member)

    invitation.accepted_at = datetime.now(UTC).replace(tzinfo=None)
    await db.commit()
    await cache.invalidate_workspace(invitation.workspace_id)
    await cache.invalidate_user(current_user.id)

    workspace = await db.get(Workspace, invitation.workspace_id)
    return workspace


@router.post("/join/{token}/decline")
async def decline_invite(
    token: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Explicitly decline a workspace invitation. Invalidates the token."""
    result = await db.execute(
        select(WorkspaceInvitation).where(WorkspaceInvitation.token == token)
    )
    invitation = result.scalar_one_or_none()

    if not invitation:
        raise NotFoundError("Invitation not found or invalid token")
    if invitation.accepted_at is not None:
        raise HTTPException(
            status_code=400,
            detail="Cannot decline an invitation that has already been accepted",
        )

    await db.delete(invitation)
    await db.commit()
    await cache.invalidate_user(current_user.id, "invites")
    return {"status": "success", "message": "Invitation declined successfully"}


@router.get(
    "/{workspace_id}/invites",
    response_model=list[WorkspaceInviteResponse],
    dependencies=[Depends(require_workspace_admin)],
)
@cached(ttl=180, prefix="ws:{workspace_id}:invites")
async def list_invites(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all pending invitations for a workspace (admin+)."""
    actor = await _get_member(workspace_id, current_user.id, db)
    _require_role(actor, WorkspaceRole.admin)

    result = await db.execute(
        select(WorkspaceInvitation)
        .where(
            WorkspaceInvitation.workspace_id == workspace_id,
            WorkspaceInvitation.accepted_at.is_(None),
        )
        .order_by(WorkspaceInvitation.created_at.desc())
    )
    return result.scalars().all()


@router.delete("/{workspace_id}/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(
    workspace_id: uuid.UUID,
    invite_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke/cancel a pending invitation. Requires workspace admin+."""
    actor = await _get_member(workspace_id, current_user.id, db)
    _require_role(actor, WorkspaceRole.admin)

    inv = await db.get(WorkspaceInvitation, invite_id)
    if not inv or inv.workspace_id != workspace_id:
        raise NotFoundError("Invitation not found")

    await db.delete(inv)
    await db.commit()
    await cache.invalidate_workspace(workspace_id, "invites")
