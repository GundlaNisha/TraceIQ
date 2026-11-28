import json
import time
import uuid
from typing import Any
from uuid import UUID

import jwt
from cryptography.hazmat.primitives import serialization

from app.core.config import settings

ALLOWED_SCOPES = frozenset({"read", "write", "admin", "external"})


class MCPTokenIssuer:
    def __init__(
        self,
        issuer: str,
        audience: str,
        private_key_pem: str,
        key_id: str,
        token_ttl_seconds: int = 900,
    ) -> None:
        self._issuer = issuer.rstrip("/")
        self._audience = audience
        self._private_key_pem = private_key_pem.replace("\\n", "\n")
        self._key_id = key_id
        self._token_ttl_seconds = token_ttl_seconds

    @classmethod
    def from_settings(cls) -> "MCPTokenIssuer":
        return cls(
            issuer=settings.mcp_oauth_issuer,
            audience=settings.mcp_resource_url,
            private_key_pem=settings.mcp_oauth_signing_key,
            key_id=settings.mcp_oauth_signing_key_id,
            token_ttl_seconds=settings.mcp_access_token_ttl_seconds,
        )

    def issue_access_token(
        self, user_id: str, client_id: str, workspace_id: UUID | str, scopes: list[str]
    ) -> tuple[str, int]:
        if not self._issuer or not self._audience or not self._key_id:
            raise RuntimeError("MCP token issuer configuration is incomplete")
        if not self._private_key_pem:
            raise RuntimeError("MCP signing key is not configured")
        if not user_id or not client_id or not scopes:
            raise ValueError("Token subject, client, workspace, and scopes are required")
        workspace_id = str(UUID(str(workspace_id)))
        if any(scope not in ALLOWED_SCOPES for scope in scopes):
            raise ValueError("Unsupported MCP scope")
        if not 60 <= self._token_ttl_seconds <= 3600:
            raise ValueError("MCP access-token lifetime must be between 60 and 3600 seconds")

        issued_at = int(time.time())
        expires_at = issued_at + self._token_ttl_seconds
        token = jwt.encode(
            {
                "iss": self._issuer,
                "aud": self._audience,
                "sub": user_id,
                "workspace_id": workspace_id,
                "client_id": client_id,
                "scope": " ".join(sorted(set(scopes))),
                "iat": issued_at,
                "exp": expires_at,
                "jti": uuid.uuid4().hex,
            },
            self._private_key_pem,
            algorithm="RS256",
            headers={"kid": self._key_id, "typ": "at+jwt"},
        )
        return token, self._token_ttl_seconds

    def jwks(self) -> dict[str, list[dict[str, Any]]]:
        if not self._private_key_pem or not self._key_id:
            raise RuntimeError("MCP signing key is not configured")
        private_key = serialization.load_pem_private_key(
            self._private_key_pem.encode("ascii"), password=None
        )
        public_jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key()))
        public_jwk.update({"kid": self._key_id, "alg": "RS256", "use": "sig"})
        return {"keys": [public_jwk]}

    def verify_access_token(self, token: str) -> dict[str, Any] | None:
        if not self._issuer or not self._audience or not self._private_key_pem:
            return None
        try:
            private_key = serialization.load_pem_private_key(
                self._private_key_pem.encode("ascii"), password=None
            )
            claims = jwt.decode(
                token,
                private_key.public_key(),
                algorithms=["RS256"],
                issuer=self._issuer,
                audience=self._audience,
                options={
                    "require": ["iss", "aud", "exp", "sub", "client_id", "scope", "workspace_id"]
                },
            )
            if not isinstance(claims.get("sub"), str) or not claims["sub"]:
                return None
            if not isinstance(claims.get("client_id"), str) or not claims["client_id"]:
                return None
            if not isinstance(claims.get("scope"), str):
                return None
            scopes = claims["scope"].split()
            if not scopes or any(scope not in ALLOWED_SCOPES for scope in scopes):
                return None
            UUID(str(claims["workspace_id"]))
            return claims
        except (jwt.PyJWTError, TypeError, ValueError):
            return None