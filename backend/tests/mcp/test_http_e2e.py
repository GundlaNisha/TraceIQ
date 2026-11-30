import base64
from contextlib import asynccontextmanager
import hashlib
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
import pytest

from app.core.config import settings
from app.db.session import get_db
from app.main import mcp_protected_resource_metadata
from app.mcp.auth import routes as consent_routes
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider
from app.mcp.server import create_mcp_http_app, create_mcp_server
from app.modules.workspace.models.workspace import WorkspaceRole
from tests.mcp.test_oauth_provider import InMemoryOAuthStore, MemoryCache


class _FakeQueryResult:
    def __init__(self, *, rows=None, single=None):
        self._rows = rows or []
        self._single = single

    def all(self):
        return self._rows

    def scalar_one_or_none(self):
        return self._single


class _FakeConsentDB:
    def __init__(self, workspace, member):
        self.workspace = workspace
        self.member = member
        self.added = []
        self.calls = 0

    async def execute(self, _stmt):
        self.calls += 1
        if self.calls == 1:
            return _FakeQueryResult(rows=[(self.workspace, self.member)])
        return _FakeQueryResult(single=self.member)

    def add(self, item):
        self.added.append(item)

    async def commit(self):
        return None


@pytest.mark.anyio
async def test_full_mounted_fastapi_mcp_oauth_pkce_consent_tool_and_revoke_flow(monkeypatch) -> None:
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
    monkeypatch.setattr(settings, "mcp_oauth_signing_key_id", "e2e-key-1")
    monkeypatch.setattr(settings, "clerk_jwks_url", "http://localhost:8000/clerk-jwks")
    monkeypatch.setattr(settings, "clerk_jwt_issuer", "http://localhost:8000/clerk")
    monkeypatch.setattr(settings, "frontend_url", "http://localhost:3000")
    monkeypatch.setattr(settings, "allowed_origins", ["http://localhost:3000"])

    memory_cache = MemoryCache()
    store = InMemoryOAuthStore()
    monkeypatch.setattr("app.mcp.auth.oauth_provider.cache", memory_cache)
    monkeypatch.setattr("app.mcp.auth.routes.cache", memory_cache)

    shared_provider = TraceIQOAuthProvider(store=store)
    monkeypatch.setattr("app.mcp.server.TraceIQOAuthProvider", lambda: shared_provider)
    monkeypatch.setattr(consent_routes, "oauth_provider", shared_provider)

    workspace_id = uuid4()
    workspace_row = type("Workspace", (), {"id": workspace_id, "name": "TraceIQ Engineering"})()
    member_row = type("WorkspaceMember", (), {"workspace_id": workspace_id, "role": WorkspaceRole.owner})()
    fake_db = _FakeConsentDB(workspace_row, member_row)

    async def verify_clerk(_token: str) -> str:
        return "user_e2e_1"

    monkeypatch.setattr(consent_routes.clerk_verifier, "verify_user_id", verify_clerk)

    mcp_server = create_mcp_server()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        async with mcp_server.session_manager.run():
            yield

    mounted_app = FastAPI(lifespan=lifespan)
    mounted_app.include_router(consent_routes.router)
    mounted_app.add_api_route(
        "/.well-known/oauth-protected-resource",
        mcp_protected_resource_metadata,
        methods=["GET"],
    )
    mounted_app.mount("/", create_mcp_http_app(mcp_server))

    async def override_get_db():
        yield fake_db

    mounted_app.dependency_overrides[get_db] = override_get_db

    async with mounted_app.router.lifespan_context(mounted_app):
        async with AsyncClient(
            transport=ASGITransport(app=mounted_app), base_url="http://localhost:8000"
        ) as client:
            # 1. Discovery metadata & JWKS
            prm_root = await client.get("/.well-known/oauth-protected-resource")
            assert prm_root.status_code == 200
            assert prm_root.json()["resource"] == "http://localhost:8000/mcp"

            prm_mcp = await client.get("/.well-known/oauth-protected-resource/mcp")
            assert prm_mcp.status_code == 200

            asm = await client.get("/.well-known/oauth-authorization-server")
            assert asm.status_code == 200
            assert asm.json()["code_challenge_methods_supported"] == ["S256"]

            jwks = await client.get("/.well-known/jwks.json")
            assert jwks.status_code == 200
            assert jwks.json()["keys"][0]["kid"] == "e2e-key-1"

            # 2. Dynamic Client Registration
            redirect_uri = "http://127.0.0.1:49152/callback"
            reg = await client.post(
                "/register",
                json={
                    "client_name": "TraceIQ E2E MCP Client",
                    "redirect_uris": [redirect_uri],
                    "response_types": ["code"],
                    "grant_types": ["authorization_code", "refresh_token"],
                    "token_endpoint_auth_method": "none",
                    "scope": "read write",
                },
            )
            assert reg.status_code == 201
            client_id = reg.json()["client_id"]

            # 3. Authorization request -> Frontend Consent UI redirect
            verifier = "verifier-" + ("a" * 40)
            challenge = (
                base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
                .decode("ascii")
                .rstrip("=")
            )
            auth_res = await client.get(
                "/authorize",
                params={
                    "response_type": "code",
                    "client_id": client_id,
                    "redirect_uri": redirect_uri,
                    "code_challenge": challenge,
                    "code_challenge_method": "S256",
                    "state": "state-xyz",
                    "scope": "read write",
                    "resource": "http://localhost:8000/mcp",
                },
                follow_redirects=False,
            )
            assert auth_res.status_code in (302, 303, 307)
            consent_location = urlsplit(auth_res.headers["location"])
            assert consent_location.path == "/mcp/authorize"
            request_id = parse_qs(consent_location.query)["request_id"][0]

            # 4. Consent UI metadata lookup + approval
            req_info = await client.get(
                f"/oauth/authorize/requests/{request_id}",
                headers={"Authorization": "Bearer clerk-jwt"},
            )
            assert req_info.status_code == 200
            assert req_info.json()["workspaces"][0]["id"] == str(workspace_id)

            consent_done = await client.post(
                "/oauth/authorize/complete",
                headers={"Authorization": "Bearer clerk-jwt"},
                json={"request_id": request_id, "workspace_id": str(workspace_id), "approved": True},
            )
            assert consent_done.status_code == 200
            callback_url = urlsplit(consent_done.json()["redirect_url"])
            callback_query = parse_qs(callback_url.query)
            assert callback_query["state"] == ["state-xyz"]
            auth_code = callback_query["code"][0]

            # 5. Token exchange with PKCE verifier
            tok = await client.post(
                "/token",
                data={
                    "grant_type": "authorization_code",
                    "code": auth_code,
                    "redirect_uri": redirect_uri,
                    "client_id": client_id,
                    "code_verifier": verifier,
                    "resource": "http://localhost:8000/mcp",
                },
            )
            assert tok.status_code == 200
            access_token = tok.json()["access_token"]
            refresh_token = tok.json()["refresh_token"]

            # 6. /mcp unauthenticated & disallowed Origin rejections
            unauth = await client.post(
                "/mcp",
                headers={"Accept": "application/json, text/event-stream"},
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
            )
            assert unauth.status_code == 401

            bad_origin = await client.post(
                "/mcp",
                headers={
                    "Origin": "https://attacker.example",
                    "Authorization": f"Bearer {access_token}",
                    "Accept": "application/json, text/event-stream",
                },
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
            )
            assert bad_origin.status_code == 403

            # 7. Authenticated /mcp JSON-RPC initialize & tools/list
            headers = {
                "Authorization": f"Bearer {access_token}",
                "Origin": "http://localhost:3000",
                "Accept": "application/json, text/event-stream",
            }
            init_res = await client.post(
                "/mcp",
                headers=headers,
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {
                        "protocolVersion": "2025-03-26",
                        "capabilities": {},
                        "clientInfo": {"name": "e2e-test", "version": "1.0.0"},
                    },
                },
            )
            assert init_res.status_code == 200

            tools_res = await client.post(
                "/mcp",
                headers=headers,
                json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
            )
            assert tools_res.status_code == 200
            assert "trigger_impact_analysis" in tools_res.text
            assert "get_workspace_job_status" in tools_res.text

            # 8. Revocation blocks both bearer /mcp calls and refresh attempts
            rev = await client.post(
                "/revoke",
                data={
                    "token": access_token,
                    "token_type_hint": "access_token",
                    "client_id": client_id,
                    "client_secret": "",
                },
            )
            assert rev.status_code == 200

            after_revoke = await client.post(
                "/mcp",
                headers=headers,
                json={"jsonrpc": "2.0", "id": 3, "method": "tools/list", "params": {}},
            )
            assert after_revoke.status_code == 401

            refresh_after_revoke = await client.post(
                "/token",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token,
                    "client_id": client_id,
                    "resource": "http://localhost:8000/mcp",
                },
            )
            assert refresh_after_revoke.status_code == 400
