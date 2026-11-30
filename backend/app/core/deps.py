from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db
from app.mcp.auth.clerk import ClerkSessionVerifier
from app.modules.auth.models.user import User
from app.modules.auth.services.user_sync import upsert_user_from_jwt

_clerk_verifier = ClerkSessionVerifier.from_settings()


async def get_current_user(
    request: Request, db: AsyncSession = Depends(get_db)
) -> User:
    auth_header = request.headers.get("Authorization", "")
    scheme, separator, token = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not separator or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not settings.clerk_jwks_url or not settings.clerk_jwt_issuer:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication is not configured",
        )

    payload = await _clerk_verifier.verify_claims(token.strip())
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload["sub"]
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user or user.name == user.id:
        user = await upsert_user_from_jwt(db, payload)

    return user


async def get_current_user_optional(
    request: Request, db: AsyncSession = Depends(get_db)
) -> User | None:
    """Return the authenticated user if a valid bearer token is present, else None."""
    if not request.headers.get("Authorization"):
        return None
    return await get_current_user(request, db)


import uuid


def get_active_workspace_id(request: Request) -> uuid.UUID | None:
    """Extract optional X-Workspace-Id header from incoming request."""
    ws_header = request.headers.get("X-Workspace-Id")
    if not ws_header:
        return None
    try:
        return uuid.UUID(ws_header)
    except ValueError:
        return None

