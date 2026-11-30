import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import jwt

from app.core.config import settings

JwksFetcher = Callable[[], Awaitable[dict[str, Any]]]


class ClerkSessionVerifier:
    def __init__(
        self,
        issuer: str,
        jwks_url: str,
        jwks_fetcher: JwksFetcher | None = None,
        cache_seconds: int = 300,
    ) -> None:
        self._issuer = issuer
        self._jwks_url = jwks_url
        self._jwks_fetcher = jwks_fetcher
        self._cache_seconds = cache_seconds
        self._jwks: dict[str, Any] | None = None
        self._expires_at = 0.0
        self._lock = asyncio.Lock()

    @classmethod
    def from_settings(cls) -> "ClerkSessionVerifier":
        return cls(settings.clerk_jwt_issuer, settings.clerk_jwks_url)

    async def verify_user_id(self, token: str) -> str | None:
        claims = await self.verify_claims(token)
        subject = claims.get("sub") if claims else None
        return subject if isinstance(subject, str) and subject else None

    async def verify_claims(self, token: str) -> dict[str, Any] | None:
        if not self._issuer or not self._jwks_url or not token:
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
            claims = jwt.decode(
                token,
                jwt.PyJWK.from_dict(jwk).key,
                algorithms=["RS256"],
                issuer=self._issuer,
                options={"require": ["iss", "exp", "sub"], "verify_aud": False},
            )
            return claims
        except (jwt.PyJWTError, KeyError, TypeError, ValueError, httpx.HTTPError):
            return None

    async def _get_jwks(self, force: bool = False) -> dict[str, Any]:
        async with self._lock:
            if not force and self._jwks is not None and time.monotonic() < self._expires_at:
                return self._jwks
            if self._jwks_fetcher:
                jwks = await self._jwks_fetcher()
            else:
                async with httpx.AsyncClient(timeout=3.0) as client:
                    response = await client.get(self._jwks_url)
                    response.raise_for_status()
                    jwks = response.json()
            if not isinstance(jwks, dict) or not isinstance(jwks.get("keys"), list):
                raise TypeError("Invalid Clerk JWKS response")
            self._jwks = jwks
            self._expires_at = time.monotonic() + self._cache_seconds
            return jwks

    @staticmethod
    def _find_key(jwks: dict[str, Any], key_id: str) -> dict[str, Any] | None:
        return next(
            (
                key
                for key in jwks.get("keys", [])
                if isinstance(key, dict) and key.get("kid") == key_id
            ),
            None,
        )
