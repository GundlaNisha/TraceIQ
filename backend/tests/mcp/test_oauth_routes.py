from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from mcp.shared.auth import OAuthClientInformationFull

from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.mcp.auth import routes as consent_routes
from app.modules.workspace.models.workspace import WorkspaceRole


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeDatabase:
    def __init__(self, member):
        self.member = member
        self.added = []

    async def execute(self, _statement):
        return FakeResult(self.member)

    def add(self, value):
        self.added.append(value)

    async def commit(self):
        return None


def build_client() -> OAuthClientInformationFull:
    return OAuthClientInformationFull(
        client_id="client_123",
        client_name="Test agent",
        redirect_uris=["https://client.example/callback?existing=1"],
        token_endpoint_auth_method="none",
        response_types=["code"],
        grant_types=["authorization_code", "refresh_token"],
        scope="read",
    )


def install_route_dependencies(monkeypatch, pending, member):
    monkeypatch.setattr(settings, "mcp_server_enabled", True)

    async def verify_user(_token):
        return "user_123"

    async def get_client(_client_id):
        return build_client()

    async def get_pending(_key):
        return pending

    async def pop_pending(_key):
        return pending

    async def create_code(_pending, user_id, workspace_id, scopes):
        assert user_id == "user_123"
        assert workspace_id == str(member.workspace_id)
        assert scopes == ["read"]
        return "issued-code", "client-state"

    monkeypatch.setattr(consent_routes.clerk_verifier, "verify_user_id", verify_user)
    monkeypatch.setattr(consent_routes.oauth_provider, "get_client", get_client)
    monkeypatch.setattr(consent_routes.oauth_provider, "create_authorization_code", create_code)
    monkeypatch.setattr(consent_routes.cache, "get", get_pending)
    monkeypatch.setattr(consent_routes.cache, "pop", pop_pending)

    database = FakeDatabase(member)

    async def override_get_db():
        yield database

    app.dependency_overrides[get_db] = override_get_db
    return database


def make_pending(workspace_id) -> dict:
    return {
        "client_id": "client_123",
        "scopes": ["read"],
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback?existing=1",
        "redirect_uri_provided_explicitly": True,
        "state": "client-state",
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": str(workspace_id),
    }


@pytest.mark.anyio
async def test_consent_approval_issues_code_to_registered_redirect(monkeypatch) -> None:
    workspace_id = uuid4()
    member = type("Member", (), {"workspace_id": workspace_id, "role": WorkspaceRole.viewer})()
    database = install_route_dependencies(monkeypatch, make_pending(workspace_id), member)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/oauth/authorize/complete",
            headers={"Authorization": "Bearer clerk-session"},
            json={"request_id": "a" * 32, "workspace_id": str(workspace_id), "approved": True},
        )

    app.dependency_overrides.pop(get_db, None)
    assert response.status_code == 200
    redirect = urlsplit(response.json()["redirect_url"])
    query = parse_qs(redirect.query)
    assert redirect.netloc == "client.example"
    assert query["existing"] == ["1"]
    assert query["code"] == ["issued-code"]
    assert query["state"] == ["client-state"]
    assert database.added


@pytest.mark.anyio
async def test_consent_denial_does_not_require_workspace(monkeypatch) -> None:
    workspace_id = uuid4()
    member = type("Member", (), {"workspace_id": workspace_id, "role": WorkspaceRole.viewer})()
    install_route_dependencies(monkeypatch, make_pending(workspace_id), member)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/oauth/authorize/complete",
            headers={"Authorization": "Bearer clerk-session"},
            json={"request_id": "b" * 32, "approved": False},
        )

    app.dependency_overrides.pop(get_db, None)
    assert response.status_code == 200
    query = parse_qs(urlsplit(response.json()["redirect_url"]).query)
    assert query["error"] == ["access_denied"]
    assert query["state"] == ["client-state"]