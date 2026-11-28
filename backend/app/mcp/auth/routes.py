from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from mcp.server.auth.provider import construct_redirect_uri
from pydantic import AnyUrl, BaseModel, Field, TypeAdapter
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.config import settings
from app.db.session import get_db
from app.mcp.auth.clerk import ClerkSessionVerifier
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider
from app.modules.audit.models.audit import AuditLog
from app.modules.workspace.models.workspace import Workspace, WorkspaceMember, WorkspaceRole

router = APIRouter(tags=["mcp-oauth"])
clerk_verifier = ClerkSessionVerifier.from_settings()
oauth_provider = TraceIQOAuthProvider()
ROLE_RANK = {
    WorkspaceRole.viewer: 0,
    WorkspaceRole.member: 1,
    WorkspaceRole.admin: 2,
    WorkspaceRole.owner: 3,
}
SCOPE_ROLE = {
    "read": WorkspaceRole.viewer,
    "write": WorkspaceRole.member,
    "external": WorkspaceRole.member,
    "admin": WorkspaceRole.admin,
}


class ConsentRequest(BaseModel):
    request_id: str = Field(min_length=20, max_length=128)
    workspace_id: UUID | None = None
    approved: bool


async def require_clerk_subject(request: Request) -> str:
    if not settings.mcp_server_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    subject = await clerk_verifier.verify_user_id(token)
    if subject is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Clerk session")
    return subject


@router.get("/oauth/authorize/requests/{request_id}")
async def get_authorization_request(
    request_id: str,
    user_id: str = Depends(require_clerk_subject),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    pending = await cache.get(f"mcp:oauth:request:{request_id}")
    if not isinstance(pending, dict):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Authorization request expired")
    client = await oauth_provider.get_client(str(pending.get("client_id", "")))
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="OAuth client not found")
    result = await db.execute(
        select(Workspace, WorkspaceMember)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user_id)
        .order_by(Workspace.name)
    )
    workspaces = [
        {"id": str(workspace.id), "name": workspace.name, "role": member.role.value}
        for workspace, member in result.all()
    ]
    return {
        "client_name": client.client_name or "MCP client",
        "scopes": pending.get("scopes", []),
        "workspaces": workspaces,
    }


@router.post("/oauth/authorize/complete")
async def complete_authorization(
    consent: ConsentRequest,
    user_id: str = Depends(require_clerk_subject),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    request_key = f"mcp:oauth:request:{consent.request_id}"
    pending = await cache.get(request_key)
    if not isinstance(pending, dict):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Authorization request expired")
    client = await oauth_provider.get_client(str(pending.get("client_id", "")))
    if client is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="OAuth client is no longer registered")

    redirect_value = TypeAdapter(AnyUrl).validate_python(pending.get("redirect_uri"))
    redirect_uri = client.validate_redirect_uri(redirect_value)
    if not consent.approved:
        if not isinstance(await cache.pop(request_key), dict):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Authorization request expired")
        return {
            "redirect_url": construct_redirect_uri(
                str(redirect_uri),
                error="access_denied",
                error_description="The TraceIQ user declined authorization",
                state=pending.get("state"),
            )
        }

    if consent.workspace_id is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a workspace to approve access")

    member_result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == consent.workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    member = member_result.scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Workspace membership required")

    scopes = pending.get("scopes", [])
    if not isinstance(scopes, list) or not scopes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No scopes were requested")
    if any(
        scope not in SCOPE_ROLE or ROLE_RANK[member.role] < ROLE_RANK[SCOPE_ROLE[scope]]
        for scope in scopes
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Workspace role cannot grant requested scopes")

    if not isinstance(await cache.pop(request_key), dict):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Authorization request expired")
    code, state = await oauth_provider.create_authorization_code(
        pending, user_id, str(consent.workspace_id), scopes
    )
    db.add(
        AuditLog(
            user_id=user_id,
            action="mcp.oauth.consent",
            resource_type="workspace",
            resource_id=str(consent.workspace_id),
        )
    )
    await db.commit()
    return {"redirect_url": construct_redirect_uri(str(redirect_uri), code=code, state=state)}