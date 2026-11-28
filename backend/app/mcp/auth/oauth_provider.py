import hashlib
import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode
from uuid import UUID

from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizationParams,
    AuthorizeError,
    OAuthAuthorizationServerProvider,
    RefreshToken,
    RegistrationError,
    TokenError,
)
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken

from app.core.cache import cache
from app.core.config import settings
from app.core.crypto import decrypt_secret, encrypt_secret
from app.mcp.auth.clients import validate_client_metadata
from app.mcp.auth.token_issuer import MCPTokenIssuer
from app.modules.mcp.services.oauth_store import (
    OAuthStore,
    PostgresOAuthStore,
    StoredAccessGrant,
    StoredAuthorizationCode,
    StoredOAuthClient,
    StoredRefreshGrant,
)

AUTHORIZATION_CODE_TTL = 300
REFRESH_TOKEN_TTL = 30 * 24 * 60 * 60
CLIENT_TTL = 365 * 24 * 60 * 60


class WorkspaceAuthorizationCode(AuthorizationCode):
    workspace_id: str


class WorkspaceAccessToken(AccessToken):
    refresh_token_digest: str = ""


class WorkspaceRefreshToken(RefreshToken):
    workspace_id: str
    access_token_digest: str = ""


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _token_key(kind: str, token: str) -> str:
    return f"mcp:oauth:{kind}:{_token_digest(token)}"


class TraceIQOAuthProvider(
    OAuthAuthorizationServerProvider[
        WorkspaceAuthorizationCode, WorkspaceRefreshToken, WorkspaceAccessToken
    ]
):
    def __init__(self, store: OAuthStore | None = None) -> None:
        self._issuer = MCPTokenIssuer.from_settings()
        self._store: OAuthStore = store or PostgresOAuthStore()

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        try:
            stored = await self._store.get_client(client_id)
        except Exception:
            return None
        if stored is None:
            return None
        try:
            client_secret = (
                decrypt_secret(stored.encrypted_client_secret)
                if stored.encrypted_client_secret
                else None
            )
            return OAuthClientInformationFull.model_validate(
                {
                    "client_id": stored.client_id,
                    "client_name": stored.client_name,
                    "redirect_uris": stored.redirect_uris,
                    "grant_types": stored.grant_types,
                    "response_types": stored.response_types,
                    "scope": " ".join(stored.scopes) if stored.scopes else None,
                    "token_endpoint_auth_method": stored.token_endpoint_auth_method,
                    "client_secret": client_secret,
                }
            )
        except ValueError:
            return None

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        try:
            redirect_uris = validate_client_metadata(client_info.model_dump(mode="json"))
        except (TypeError, ValueError) as exc:
            raise RegistrationError("invalid_client_metadata", str(exc)) from exc
        if client_info.token_endpoint_auth_method == "none" and client_info.client_secret:
            raise RegistrationError("invalid_client_metadata", "Public clients cannot have a secret")
        if client_info.token_endpoint_auth_method != "none" and not client_info.client_secret:
            raise RegistrationError("invalid_client_metadata", "Confidential clients require a client secret")
        if not client_info.client_id or not client_info.client_name:
            raise RegistrationError("invalid_client_metadata", "client_id and client_name are required")

        encrypted_secret = (
            encrypt_secret(client_info.client_secret) if client_info.client_secret else None
        )
        stored_client = StoredOAuthClient(
            client_id=client_info.client_id,
            client_name=client_info.client_name,
            redirect_uris=redirect_uris,
            grant_types=list(client_info.grant_types or ["authorization_code", "refresh_token"]),
            response_types=list(client_info.response_types or ["code"]),
            scopes=client_info.scope.split() if client_info.scope else [],
            token_endpoint_auth_method=client_info.token_endpoint_auth_method or "none",
            encrypted_client_secret=encrypted_secret,
        )
        try:
            await self._store.save_client(stored_client)
        except Exception as exc:
            raise RegistrationError(
                "invalid_client_metadata", "Client registration storage is unavailable"
            ) from exc

        client_record = client_info.model_dump(mode="json", exclude_none=True)
        if encrypted_secret is not None:
            client_record["client_secret"] = encrypted_secret
        await cache.set(f"mcp:oauth:client:{client_info.client_id}", client_record, ttl=CLIENT_TTL)

    async def authorize(
        self,
        client: OAuthClientInformationFull,
        params: AuthorizationParams,
    ) -> str:
        if params.resource and params.resource != settings.mcp_resource_url:
            raise AuthorizeError("invalid_target", "Unsupported resource")
        scopes = params.scopes or ["read"]
        if any(scope not in {"read", "write", "admin", "external"} for scope in scopes):
            raise AuthorizeError("invalid_scope", "Unsupported scope")
        if not settings.frontend_url:
            raise AuthorizeError("temporarily_unavailable", "Consent UI is not configured")

        request_id = secrets.token_urlsafe(32)
        transaction = {
            "client_id": client.client_id,
            "scopes": scopes,
            "code_challenge": params.code_challenge,
            "redirect_uri": str(params.redirect_uri),
            "redirect_uri_provided_explicitly": params.redirect_uri_provided_explicitly,
            "state": params.state,
            "resource": params.resource or settings.mcp_resource_url,
        }
        if not await cache.set(
            f"mcp:oauth:request:{request_id}", transaction, ttl=AUTHORIZATION_CODE_TTL
        ):
            raise AuthorizeError("temporarily_unavailable", "Authorization storage is unavailable")
        query = urlencode({"request_id": request_id})
        return f"{settings.frontend_url.rstrip('/')}/mcp/authorize?{query}"

    async def load_authorization_code(
        self,
        client: OAuthClientInformationFull,
        authorization_code: str,
    ) -> WorkspaceAuthorizationCode | None:
        if not client.client_id or not authorization_code:
            return None
        try:
            stored = await self._store.get_active_authorization_code(
                code_hash=_token_digest(authorization_code),
                client_id=client.client_id,
            )
        except Exception:
            return None
        if stored is None:
            return None
        try:
            return WorkspaceAuthorizationCode.model_validate(
                {
                    "code": authorization_code,
                    "scopes": stored.scopes,
                    "expires_at": stored.expires_at.timestamp(),
                    "client_id": stored.client_id,
                    "code_challenge": stored.code_challenge,
                    "redirect_uri": stored.redirect_uri,
                    "redirect_uri_provided_explicitly": stored.redirect_uri_provided_explicitly,
                    "resource": stored.resource,
                    "subject": stored.user_id,
                    "workspace_id": str(stored.workspace_id),
                }
            )
        except ValueError:
            return None

    async def exchange_authorization_code(
        self,
        client: OAuthClientInformationFull,
        authorization_code: WorkspaceAuthorizationCode,
    ) -> OAuthToken:
        if not client.client_id:
            raise TokenError("invalid_grant", "Authorization code is invalid or already used")
        try:
            consumed = await self._store.consume_authorization_code(
                code_hash=_token_digest(authorization_code.code),
                client_id=client.client_id,
            )
        except Exception as exc:
            raise TokenError("invalid_grant", "Authorization code storage is unavailable") from exc
        await cache.delete(_token_key("code", authorization_code.code))
        if consumed is None:
            raise TokenError("invalid_grant", "Authorization code is invalid or already used")
        return await self._issue_token(
            client.client_id,
            consumed.user_id,
            str(consumed.workspace_id),
            consumed.scopes,
            consumed.resource,
        )

    async def load_refresh_token(
        self,
        client: OAuthClientInformationFull,
        refresh_token: str,
    ) -> WorkspaceRefreshToken | None:
        if not client.client_id or not refresh_token:
            return None
        try:
            stored = await self._store.get_active_refresh_grant(
                token_hash=_token_digest(refresh_token),
                client_id=client.client_id,
            )
        except Exception:
            return None
        if stored is None:
            return None
        try:
            return WorkspaceRefreshToken.model_validate(
                {
                    "token": refresh_token,
                    "client_id": stored.client_id,
                    "scopes": stored.scopes,
                    "expires_at": int(stored.expires_at.timestamp()),
                    "resource": stored.resource,
                    "subject": stored.user_id,
                    "workspace_id": str(stored.workspace_id),
                    "access_token_digest": stored.paired_token_hash or "",
                }
            )
        except ValueError:
            return None

    async def exchange_refresh_token(
        self,
        client: OAuthClientInformationFull,
        refresh_token: WorkspaceRefreshToken,
        scopes: list[str],
    ) -> OAuthToken:
        if not client.client_id:
            raise TokenError("invalid_grant", "Refresh token is invalid or already used")
        requested_scopes = scopes or list(refresh_token.scopes)
        if not set(requested_scopes).issubset(set(refresh_token.scopes)):
            raise TokenError("invalid_scope", "Requested scope exceeds the refresh-token grant")

        refresh_hash = _token_digest(refresh_token.token)
        try:
            rotated = await self._store.rotate_refresh_grant(
                token_hash=refresh_hash,
                client_id=client.client_id,
            )
        except Exception as exc:
            raise TokenError("invalid_grant", "Refresh-token rotation storage is unavailable") from exc
        if rotated is None:
            raise TokenError("invalid_grant", "Refresh token is invalid or already used")

        await cache.delete(f"mcp:oauth:refresh:{refresh_hash}")
        paired_access_hash = rotated.paired_token_hash or refresh_token.access_token_digest
        if paired_access_hash:
            await cache.delete(f"mcp:oauth:access:{paired_access_hash}")

        if not set(requested_scopes).issubset(set(rotated.scopes)):
            raise TokenError("invalid_scope", "Requested scope exceeds the refresh-token grant")

        return await self._issue_token(
            client.client_id,
            rotated.user_id,
            str(rotated.workspace_id),
            requested_scopes,
            rotated.resource,
        )

    async def load_access_token(self, token: str) -> WorkspaceAccessToken | None:
        claims = self._issuer.verify_access_token(token)
        if claims is None:
            return None
        token_hash = _token_digest(token)
        try:
            grant = await self._store.get_active_access_grant(token_hash=token_hash)
        except Exception:
            return None
        if grant is None:
            return None

        expires_at = int(grant.expires_at.timestamp())
        if expires_at <= int(time.time()):
            return None
        if (
            grant.client_id != claims["client_id"]
            or grant.user_id != claims["sub"]
            or sorted(grant.scopes) != sorted(claims["scope"].split())
            or grant.resource != settings.mcp_resource_url
            or str(grant.workspace_id) != claims["workspace_id"]
        ):
            return None

        try:
            return WorkspaceAccessToken(
                token=token,
                client_id=grant.client_id,
                scopes=list(grant.scopes),
                expires_at=expires_at,
                resource=grant.resource,
                subject=grant.user_id,
                refresh_token_digest=grant.paired_token_hash or "",
                claims={
                    "iss": settings.mcp_oauth_issuer,
                    "aud": grant.resource,
                    "workspace_id": str(grant.workspace_id),
                },
            )
        except ValueError:
            return None

    async def revoke_token(self, token: AccessToken | RefreshToken) -> None:
        token_hash = _token_digest(token.token)
        if isinstance(token, AccessToken):
            paired_hash = await self._store.revoke_access_grant(token_hash=token_hash)
            await cache.delete(f"mcp:oauth:access:{token_hash}")
            refresh_digest = paired_hash or getattr(token, "refresh_token_digest", "")
            if refresh_digest:
                await cache.delete(f"mcp:oauth:refresh:{refresh_digest}")
            return

        if isinstance(token, RefreshToken):
            paired_hash = await self._store.revoke_refresh_grant(token_hash=token_hash)
            await cache.delete(f"mcp:oauth:refresh:{token_hash}")
            access_digest = paired_hash or getattr(token, "access_token_digest", "")
            if access_digest:
                await cache.delete(f"mcp:oauth:access:{access_digest}")

    async def cleanup_expired_grants(self) -> dict[str, int]:
        return await self._store.cleanup_expired()

    async def create_authorization_code(
        self,
        transaction: dict[str, Any],
        user_id: str,
        workspace_id: str,
        scopes: list[str],
    ) -> tuple[str, str | None]:
        code = secrets.token_urlsafe(32)
        now = datetime.now(UTC)
        expires_at = now + timedelta(seconds=AUTHORIZATION_CODE_TTL)
        workspace_uuid = UUID(str(workspace_id))
        authorization_code = WorkspaceAuthorizationCode(
            code=code,
            scopes=scopes,
            expires_at=expires_at.timestamp(),
            client_id=transaction["client_id"],
            code_challenge=transaction["code_challenge"],
            redirect_uri=transaction["redirect_uri"],
            redirect_uri_provided_explicitly=transaction["redirect_uri_provided_explicitly"],
            resource=transaction["resource"],
            subject=user_id,
            workspace_id=str(workspace_uuid),
        )
        stored_code = StoredAuthorizationCode(
            code_hash=_token_digest(code),
            client_id=transaction["client_id"],
            user_id=user_id,
            workspace_id=workspace_uuid,
            scopes=list(scopes),
            code_challenge=transaction["code_challenge"],
            redirect_uri=str(transaction["redirect_uri"]),
            redirect_uri_provided_explicitly=bool(transaction["redirect_uri_provided_explicitly"]),
            resource=transaction["resource"],
            expires_at=expires_at,
        )
        try:
            await self._store.save_authorization_code(stored_code)
        except Exception as exc:
            raise RuntimeError("Authorization code storage is unavailable") from exc

        await cache.set(
            _token_key("code", code),
            authorization_code.model_dump(mode="json"),
            ttl=AUTHORIZATION_CODE_TTL,
        )
        return code, transaction.get("state")

    async def _issue_token(
        self,
        client_id: str,
        user_id: str,
        workspace_id: str,
        scopes: list[str],
        resource: str | None,
    ) -> OAuthToken:
        if not user_id or resource != settings.mcp_resource_url:
            raise TokenError("invalid_grant", "Authorization is not bound to this MCP resource")
        scopes = sorted(set(scopes))
        workspace_uuid = UUID(str(workspace_id))
        try:
            token, lifetime = self._issuer.issue_access_token(
                user_id, client_id, workspace_uuid, scopes
            )
        except (RuntimeError, ValueError) as exc:
            raise TokenError("invalid_grant", "MCP token issuer is unavailable") from exc

        now = datetime.now(UTC)
        access_expires_dt = now + timedelta(seconds=lifetime)
        refresh_expires_dt = now + timedelta(seconds=REFRESH_TOKEN_TTL)
        refresh_token = secrets.token_urlsafe(48)
        access_digest = _token_digest(token)
        refresh_digest = _token_digest(refresh_token)

        access_grant = StoredAccessGrant(
            token_hash=access_digest,
            client_id=client_id,
            user_id=user_id,
            workspace_id=workspace_uuid,
            scopes=scopes,
            resource=resource,
            paired_token_hash=refresh_digest,
            expires_at=access_expires_dt,
        )
        refresh_grant = StoredRefreshGrant(
            token_hash=refresh_digest,
            client_id=client_id,
            user_id=user_id,
            workspace_id=workspace_uuid,
            scopes=scopes,
            resource=resource,
            paired_token_hash=access_digest,
            expires_at=refresh_expires_dt,
        )
        try:
            await self._store.save_token_pair(access_grant, refresh_grant)
        except Exception as exc:
            raise TokenError("invalid_grant", "Token storage is unavailable") from exc

        access = WorkspaceAccessToken(
            token=token,
            client_id=client_id,
            scopes=scopes,
            expires_at=int(access_expires_dt.timestamp()),
            resource=resource,
            subject=user_id,
            refresh_token_digest=refresh_digest,
            claims={
                "iss": settings.mcp_oauth_issuer,
                "aud": resource,
                "workspace_id": str(workspace_uuid),
            },
        )
        refresh = WorkspaceRefreshToken(
            token=refresh_token,
            client_id=client_id,
            scopes=scopes,
            expires_at=int(refresh_expires_dt.timestamp()),
            resource=resource,
            subject=user_id,
            workspace_id=str(workspace_uuid),
            access_token_digest=access_digest,
        )
        await cache.set(_token_key("access", token), access.model_dump(mode="json"), ttl=lifetime)
        await cache.set(
            _token_key("refresh", refresh.token),
            refresh.model_dump(mode="json"),
            ttl=REFRESH_TOKEN_TTL,
        )
        return OAuthToken(
            access_token=token,
            expires_in=lifetime,
            scope=" ".join(scopes),
            refresh_token=refresh.token,
        )
