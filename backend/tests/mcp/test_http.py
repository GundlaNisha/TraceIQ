import pytest
from httpx import ASGITransport, AsyncClient
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from mcp.server import MCPServer
from mcp.server.auth.provider import AccessToken
from mcp.server.auth.settings import AuthSettings

from app.core.config import settings
from app.main import app
from app.mcp.server import create_mcp_http_app, create_mcp_server


class StaticTokenVerifier:
    def __init__(self, resource: str = "http://localhost:8000/mcp") -> None:
        self.resource = resource

    async def verify_token(self, token: str) -> AccessToken | None:
        if token != "integration-token":
            return None
        return AccessToken(
            token=token,
            client_id="test-client",
            scopes=["read"],
            resource=self.resource,
            subject="user_123",
        )


@pytest.mark.anyio
async def test_mcp_http_is_disabled_by_default() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "initialize"})

    assert response.status_code == 404


@pytest.mark.anyio
async def test_enabled_mcp_exposes_oauth_discovery_and_enforces_origin(monkeypatch) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    monkeypatch.setattr(settings, "mcp_server_enabled", True)
    monkeypatch.setattr(settings, "environment", "test")
    monkeypatch.setattr(settings, "mcp_oauth_issuer", "http://localhost:8000")
    monkeypatch.setattr(settings, "mcp_resource_url", "http://localhost:8000/mcp")
    monkeypatch.setattr(settings, "mcp_oauth_signing_key", private_pem)
    monkeypatch.setattr(settings, "mcp_oauth_signing_key_id", "integration-key")
    monkeypatch.setattr(settings, "clerk_jwks_url", "http://localhost:8000/clerk-jwks")
    monkeypatch.setattr(settings, "clerk_jwt_issuer", "http://localhost:8000/clerk")
    monkeypatch.setattr(settings, "frontend_url", "http://localhost:3000")
    monkeypatch.setattr(settings, "allowed_origins", ["https://client.example"])

    mcp_app = create_mcp_http_app(create_mcp_server())
    async with mcp_app.router.lifespan_context(mcp_app):
        async with AsyncClient(
            transport=ASGITransport(app=mcp_app), base_url="http://localhost:8000"
        ) as client:
            authorization_metadata = await client.get("/.well-known/oauth-authorization-server")
            resource_metadata = await client.get("/.well-known/oauth-protected-resource/mcp")
            jwks = await client.get("/.well-known/jwks.json")

    security_server = MCPServer(
        "TraceIQ security test",
        auth=AuthSettings(
            issuer_url="http://localhost:8000",
            resource_server_url="http://localhost:8000/mcp",
            validate_token_resource=True,
        ),
        token_verifier=StaticTokenVerifier(),
    )
    security_app = create_mcp_http_app(security_server)
    async with security_app.router.lifespan_context(security_app):
        async with AsyncClient(
            transport=ASGITransport(app=security_app), base_url="http://localhost:8000"
        ) as client:
            denied = await client.post(
                "/mcp",
                headers={
                    "Origin": "https://attacker.example",
                    "Authorization": "Bearer integration-token",
                },
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
            )

    assert authorization_metadata.status_code == 200
    assert authorization_metadata.json()["code_challenge_methods_supported"] == ["S256"]
    assert authorization_metadata.json()["registration_endpoint"] == "http://localhost:8000/register"
    assert resource_metadata.status_code == 200
    assert resource_metadata.json()["resource"] == "http://localhost:8000/mcp"
    assert jwks.status_code == 200
    assert jwks.json()["keys"][0]["kid"] == "integration-key"
    assert denied.status_code == 403


@pytest.mark.anyio
async def test_production_http_does_not_allow_localhost_browser_origins(monkeypatch) -> None:
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "mcp_resource_url", "https://api.traceiq.example/mcp")
    monkeypatch.setattr(settings, "allowed_origins", ["https://traceiq.example"])
    server = MCPServer(
        "TraceIQ production origin test",
        auth=AuthSettings(
            issuer_url="https://api.traceiq.example",
            resource_server_url="https://api.traceiq.example/mcp",
            validate_token_resource=True,
        ),
        token_verifier=StaticTokenVerifier("https://api.traceiq.example/mcp"),
    )
    mcp_app = create_mcp_http_app(server)

    async with mcp_app.router.lifespan_context(mcp_app):
        async with AsyncClient(
            transport=ASGITransport(app=mcp_app),
            base_url="https://api.traceiq.example",
        ) as client:
            response = await client.post(
                "/mcp",
                headers={
                    "Origin": "http://localhost:3000",
                    "Authorization": "Bearer integration-token",
                },
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
            )

    assert response.status_code == 403
