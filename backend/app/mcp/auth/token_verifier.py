import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

import httpx
import jwt
from mcp.server.auth.provider import AccessToken, TokenVerifier

from app.core.config import settings

JwksFetcher = Callable[[], Awaitable[dict[str, Any]]]


class MCPTokenVerifier(TokenVerifier):
    def __init__(
        self,
        issuer: str,
        audience: str,
        jwks_url: str,
        jwks_fetcher: JwksFetcher | None = None,
        cache_seconds: int = 300,
    ) -> None:
        self._issuer = issuer.rstrip("/")
        self._audience = audience
        self._jwks_url = jwks_url
        self._jwks_fetcher = jwks_fetcher or self._fetch_jwks
        self._cache_seconds = cache_seconds
        self._jwks: dict[str, Any] | None = None
        self._jwks_expires_at = 0.0
        self._jwks_lock = asyncio.Lock()

    @classmethod
    def from_settings(cls) -> "MCPTokenVerifier":
        jwks_url = settings.mcp_oauth_jwks_url or (
            f"{settings.mcp_oauth_issuer.rstrip('/')}/.well-known/jwks.json"
            if settings.mcp_oauth_issuer
            else ""
        )
        jwks_fetcher: JwksFetcher | None = None
        if settings.mcp_oauth_signing_key and settings.mcp_oauth_signing_key_id:
            from app.mcp.auth.token_issuer import MCPTokenIssuer

            async def _local_jwks_fetcher() -> dict[str, Any]:
                try:
                    async with httpx.AsyncClient(timeout=1.5) as client:
                        response = await client.get(jwks_url)
                        response.raise_for_status()
                        jwks = response.json()
                        if isinstance(jwks, dict) and isinstance(jwks.get("keys"), list):
                            return jwks
                except Exception:
                    pass
                return MCPTokenIssuer.from_settings().jwks()

            jwks_fetcher = _local_jwks_fetcher

        return cls(
            issuer=settings.mcp_oauth_issuer,
            audience=settings.mcp_resource_url,
            jwks_url=jwks_url,
            jwks_fetcher=jwks_fetcher,
        )

    async def verify_token(self, token: str) -> AccessToken | None:
        if not self._issuer or not self._audience or not self._jwks_url or not token:
            return None

        try:
            header = jwt.get_unverified_header(token)
            if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
                return None

            jwks = await self._get_jwks()
            jwk = self._find_key(jwks, header["kid"])
            if jwk is None:
                jwks = await self._get_jwks(force=True)
                jwk = self._find_key(jwks, header["kid"])
            if jwk is None:
                return None

            payload = jwt.decode(
                token,
                jwt.PyJWK.from_dict(jwk).key,
                algorithms=["RS256"],
                issuer=self._issuer,
                audience=self._audience,
                options={
                    "require": ["iss", "aud", "exp", "sub", "scope", "workspace_id"]
                },
            )
            subject = payload.get("sub")
            client_id = payload.get("client_id")
            scope_value = payload.get("scope")
            if not isinstance(subject, str) or not subject:
                return None
            if not isinstance(client_id, str) or not client_id:
                return None
            if not isinstance(scope_value, str):
                return None
            workspace_id = UUID(payload["workspace_id"])

            scopes = scope_value.split()
            if not scopes or any(scope not in {"read", "write", "admin", "external"} for scope in scopes):
                return None

            return AccessToken(
                token=token,
                client_id=client_id,
                scopes=scopes,
                expires_at=int(payload["exp"]),
                resource=self._audience,
                subject=subject,
                claims={**payload, "workspace_id": str(workspace_id)},
            )
        except (jwt.PyJWTError, KeyError, TypeError, ValueError, httpx.HTTPError):
            return None

    async def _fetch_jwks(self) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(self._jwks_url)
            response.raise_for_status()
            jwks = response.json()
        if not isinstance(jwks, dict) or not isinstance(jwks.get("keys"), list):
            raise TypeError("Invalid JWKS response")
        return jwks

    async def _get_jwks(self, force: bool = False) -> dict[str, Any]:
        async with self._jwks_lock:
            if not force and self._jwks is not None and time.monotonic() < self._jwks_expires_at:
                return self._jwks
            self._jwks = await self._jwks_fetcher()
            self._jwks_expires_at = time.monotonic() + self._cache_seconds
            return self._jwks

    @staticmethod
    def _find_key(jwks: dict[str, Any], key_id: str) -> dict[str, Any] | None:
        for key in jwks.get("keys", []):
            if isinstance(key, dict) and key.get("kid") == key_id:
                return key
        return None