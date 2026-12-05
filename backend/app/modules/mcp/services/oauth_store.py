from collections.abc import Callable
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol
from uuid import UUID

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import AsyncSessionLocal
from app.modules.mcp.models.oauth import (
    MCPAccessGrant,
    MCPAuthorizationCode,
    MCPOAuthClient,
    MCPRefreshGrant,
)

SessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


@dataclass(frozen=True)
class StoredOAuthClient:
    """Persisted OAuth dynamic client registration record."""

    client_id: str
    client_name: str
    redirect_uris: list[str]
    grant_types: list[str]
    response_types: list[str]
    scopes: list[str]
    token_endpoint_auth_method: str
    encrypted_client_secret: str | None


@dataclass(frozen=True)
class StoredAuthorizationCode:
    """Persisted single-use authorization code record."""

    code_hash: str
    client_id: str
    user_id: str
    workspace_id: UUID
    scopes: list[str]
    code_challenge: str
    redirect_uri: str
    redirect_uri_provided_explicitly: bool
    resource: str
    expires_at: datetime


@dataclass(frozen=True)
class StoredAccessGrant:
    """Persisted MCP access grant record."""

    token_hash: str
    client_id: str
    user_id: str
    workspace_id: UUID
    scopes: list[str]
    resource: str
    paired_token_hash: str | None
    expires_at: datetime


@dataclass(frozen=True)
class StoredRefreshGrant:
    """Persisted MCP refresh grant record."""

    token_hash: str
    client_id: str
    user_id: str
    workspace_id: UUID
    scopes: list[str]
    resource: str
    paired_token_hash: str | None
    expires_at: datetime


class OAuthStore(Protocol):
    """Storage interface backing MCP OAuth clients, codes, and grants."""

    async def save_client(self, client: StoredOAuthClient) -> None: ...

    async def get_client(self, client_id: str) -> StoredOAuthClient | None: ...

    async def save_authorization_code(self, record: StoredAuthorizationCode) -> None: ...

    async def get_active_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None: ...

    async def consume_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None: ...

    async def save_token_pair(
        self, access: StoredAccessGrant, refresh: StoredRefreshGrant
    ) -> None: ...

    async def get_active_access_grant(
        self, *, token_hash: str
    ) -> StoredAccessGrant | None: ...

    async def get_active_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None: ...

    async def rotate_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None: ...

    async def revoke_access_grant(self, *, token_hash: str) -> str | None: ...

    async def revoke_refresh_grant(self, *, token_hash: str) -> str | None: ...

    async def cleanup_expired(self, *, now: datetime | None = None) -> dict[str, int]: ...


def _to_stored_client(row: MCPOAuthClient) -> StoredOAuthClient:
    return StoredOAuthClient(
        client_id=row.client_id,
        client_name=row.client_name,
        redirect_uris=list(row.redirect_uris),
        grant_types=list(row.grant_types),
        response_types=list(row.response_types),
        scopes=list(row.scopes),
        token_endpoint_auth_method=row.token_endpoint_auth_method,
        encrypted_client_secret=row.encrypted_client_secret,
    )


def _to_stored_code(row: MCPAuthorizationCode) -> StoredAuthorizationCode:
    return StoredAuthorizationCode(
        code_hash=row.code_hash,
        client_id=row.client_id,
        user_id=row.user_id,
        workspace_id=row.workspace_id,
        scopes=list(row.scopes),
        code_challenge=row.code_challenge,
        redirect_uri=row.redirect_uri,
        redirect_uri_provided_explicitly=row.redirect_uri_provided_explicitly,
        resource=row.resource,
        expires_at=row.expires_at,
    )


def _to_stored_access(row: MCPAccessGrant) -> StoredAccessGrant:
    return StoredAccessGrant(
        token_hash=row.token_hash,
        client_id=row.client_id,
        user_id=row.user_id,
        workspace_id=row.workspace_id,
        scopes=list(row.scopes),
        resource=row.resource,
        paired_token_hash=row.paired_token_hash,
        expires_at=row.expires_at,
    )


def _to_stored_refresh(row: MCPRefreshGrant) -> StoredRefreshGrant:
    return StoredRefreshGrant(
        token_hash=row.token_hash,
        client_id=row.client_id,
        user_id=row.user_id,
        workspace_id=row.workspace_id,
        scopes=list(row.scopes),
        resource=row.resource,
        paired_token_hash=row.paired_token_hash,
        expires_at=row.expires_at,
    )


class PostgresOAuthStore:
    """PostgreSQL-backed OAuth persistence with atomic code use and refresh rotation."""

    def __init__(self, session_factory: SessionFactory | None = None) -> None:
        self._session_factory = session_factory or AsyncSessionLocal

    async def save_client(self, client: StoredOAuthClient) -> None:
        values = {
            "client_id": client.client_id,
            "client_name": client.client_name,
            "redirect_uris": client.redirect_uris,
            "grant_types": client.grant_types,
            "response_types": client.response_types,
            "scopes": client.scopes,
            "token_endpoint_auth_method": client.token_endpoint_auth_method,
            "encrypted_client_secret": client.encrypted_client_secret,
        }
        stmt = (
            pg_insert(MCPOAuthClient)
            .values(**values)
            .on_conflict_do_update(
                index_elements=[MCPOAuthClient.client_id],
                set_={
                    **{k: v for k, v in values.items() if k != "client_id"},
                    "updated_at": datetime.now(UTC).replace(tzinfo=None),
                },
            )
        )
        async with self._session_factory() as db:
            await db.execute(stmt)
            await db.commit()

    async def get_client(self, client_id: str) -> StoredOAuthClient | None:
        async with self._session_factory() as db:
            row = (
                await db.execute(
                    select(MCPOAuthClient).where(MCPOAuthClient.client_id == client_id)
                )
            ).scalar_one_or_none()
            return _to_stored_client(row) if row is not None else None

    async def save_authorization_code(self, record: StoredAuthorizationCode) -> None:
        async with self._session_factory() as db:
            db.add(
                MCPAuthorizationCode(
                    code_hash=record.code_hash,
                    client_id=record.client_id,
                    user_id=record.user_id,
                    workspace_id=record.workspace_id,
                    scopes=record.scopes,
                    code_challenge=record.code_challenge,
                    redirect_uri=record.redirect_uri,
                    redirect_uri_provided_explicitly=record.redirect_uri_provided_explicitly,
                    resource=record.resource,
                    expires_at=record.expires_at,
                )
            )
            await db.commit()

    async def get_active_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None:
        now = datetime.now(UTC)
        async with self._session_factory() as db:
            row = (
                await db.execute(
                    select(MCPAuthorizationCode).where(
                        MCPAuthorizationCode.code_hash == code_hash,
                        MCPAuthorizationCode.client_id == client_id,
                        MCPAuthorizationCode.used_at.is_(None),
                        MCPAuthorizationCode.expires_at > now,
                    )
                )
            ).scalar_one_or_none()
            return _to_stored_code(row) if row is not None else None

    async def consume_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None:
        now = datetime.now(UTC)
        stmt = (
            update(MCPAuthorizationCode)
            .where(
                MCPAuthorizationCode.code_hash == code_hash,
                MCPAuthorizationCode.client_id == client_id,
                MCPAuthorizationCode.used_at.is_(None),
                MCPAuthorizationCode.expires_at > now,
            )
            .values(used_at=now)
            .returning(MCPAuthorizationCode)
        )
        async with self._session_factory() as db:
            row = (await db.execute(stmt)).scalar_one_or_none()
            await db.commit()
            return _to_stored_code(row) if row is not None else None

    async def save_token_pair(
        self, access: StoredAccessGrant, refresh: StoredRefreshGrant
    ) -> None:
        async with self._session_factory() as db:
            db.add(
                MCPAccessGrant(
                    token_hash=access.token_hash,
                    client_id=access.client_id,
                    user_id=access.user_id,
                    workspace_id=access.workspace_id,
                    scopes=access.scopes,
                    resource=access.resource,
                    paired_token_hash=access.paired_token_hash,
                    expires_at=access.expires_at,
                )
            )
            db.add(
                MCPRefreshGrant(
                    token_hash=refresh.token_hash,
                    client_id=refresh.client_id,
                    user_id=refresh.user_id,
                    workspace_id=refresh.workspace_id,
                    scopes=refresh.scopes,
                    resource=refresh.resource,
                    paired_token_hash=refresh.paired_token_hash,
                    expires_at=refresh.expires_at,
                )
            )
            await db.commit()

    async def get_active_access_grant(
        self, *, token_hash: str
    ) -> StoredAccessGrant | None:
        now = datetime.now(UTC)
        async with self._session_factory() as db:
            row = (
                await db.execute(
                    select(MCPAccessGrant).where(
                        MCPAccessGrant.token_hash == token_hash,
                        MCPAccessGrant.revoked_at.is_(None),
                        MCPAccessGrant.expires_at > now,
                    )
                )
            ).scalar_one_or_none()
            return _to_stored_access(row) if row is not None else None

    async def get_active_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None:
        now = datetime.now(UTC)
        async with self._session_factory() as db:
            row = (
                await db.execute(
                    select(MCPRefreshGrant).where(
                        MCPRefreshGrant.token_hash == token_hash,
                        MCPRefreshGrant.client_id == client_id,
                        MCPRefreshGrant.rotated_at.is_(None),
                        MCPRefreshGrant.revoked_at.is_(None),
                        MCPRefreshGrant.expires_at > now,
                    )
                )
            ).scalar_one_or_none()
            return _to_stored_refresh(row) if row is not None else None

    async def rotate_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None:
        now = datetime.now(UTC)
        rotate_stmt = (
            update(MCPRefreshGrant)
            .where(
                MCPRefreshGrant.token_hash == token_hash,
                MCPRefreshGrant.client_id == client_id,
                MCPRefreshGrant.rotated_at.is_(None),
                MCPRefreshGrant.revoked_at.is_(None),
                MCPRefreshGrant.expires_at > now,
            )
            .values(rotated_at=now)
            .returning(MCPRefreshGrant)
        )
        async with self._session_factory() as db:
            row = (await db.execute(rotate_stmt)).scalar_one_or_none()
            if row is not None and row.paired_token_hash:
                await db.execute(
                    update(MCPAccessGrant)
                    .where(
                        MCPAccessGrant.token_hash == row.paired_token_hash,
                        MCPAccessGrant.revoked_at.is_(None),
                    )
                    .values(revoked_at=now)
                )
            await db.commit()
            return _to_stored_refresh(row) if row is not None else None

    async def revoke_access_grant(self, *, token_hash: str) -> str | None:
        now = datetime.now(UTC)
        stmt = (
            update(MCPAccessGrant)
            .where(MCPAccessGrant.token_hash == token_hash)
            .values(revoked_at=func.coalesce(MCPAccessGrant.revoked_at, now))
            .returning(MCPAccessGrant.paired_token_hash)
        )
        async with self._session_factory() as db:
            paired_hash = (await db.execute(stmt)).scalar_one_or_none()
            if paired_hash:
                await db.execute(
                    update(MCPRefreshGrant)
                    .where(MCPRefreshGrant.token_hash == paired_hash)
                    .values(revoked_at=func.coalesce(MCPRefreshGrant.revoked_at, now))
                )
            await db.commit()
            return paired_hash

    async def revoke_refresh_grant(self, *, token_hash: str) -> str | None:
        now = datetime.now(UTC)
        stmt = (
            update(MCPRefreshGrant)
            .where(MCPRefreshGrant.token_hash == token_hash)
            .values(revoked_at=func.coalesce(MCPRefreshGrant.revoked_at, now))
            .returning(MCPRefreshGrant.paired_token_hash)
        )
        async with self._session_factory() as db:
            paired_hash = (await db.execute(stmt)).scalar_one_or_none()
            if paired_hash:
                await db.execute(
                    update(MCPAccessGrant)
                    .where(MCPAccessGrant.token_hash == paired_hash)
                    .values(revoked_at=func.coalesce(MCPAccessGrant.revoked_at, now))
                )
            await db.commit()
            return paired_hash

    async def cleanup_expired(self, *, now: datetime | None = None) -> dict[str, int]:
        cutoff = now or datetime.now(UTC)
        async with self._session_factory() as db:
            codes = await db.execute(
                delete(MCPAuthorizationCode).where(MCPAuthorizationCode.expires_at <= cutoff)
            )
            access = await db.execute(
                delete(MCPAccessGrant).where(MCPAccessGrant.expires_at <= cutoff)
            )
            refresh = await db.execute(
                delete(MCPRefreshGrant).where(MCPRefreshGrant.expires_at <= cutoff)
            )
            await db.commit()
            return {
                "authorization_codes": codes.rowcount or 0,
                "access_grants": access.rowcount or 0,
                "refresh_grants": refresh.rowcount or 0,
            }
