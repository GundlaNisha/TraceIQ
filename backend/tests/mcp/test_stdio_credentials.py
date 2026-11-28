import asyncio
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.core.config import Settings
from app.mcp import stdio
from app.mcp.auth.actor import _stdio_token_getter, get_actor_context
from app.mcp.auth.token_issuer import MCPTokenIssuer
from app.mcp.auth.token_verifier import MCPTokenVerifier


def _make_issuer():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    return MCPTokenIssuer(
        issuer="https://traceiq.example",
        audience="https://api.traceiq.example/mcp",
        private_key_pem=private_pem,
        key_id="stdio-key",
        token_ttl_seconds=300,
    )


def test_settings_celery_eager_respects_explicit_and_use_celery() -> None:
    distributed = Settings(environment="production", use_celery=True, celery_always_eager=False)
    eager_fallback = Settings(environment="production", use_celery=False, celery_always_eager=None)
    explicit_eager = Settings(environment="production", use_celery=True, celery_always_eager=True)

    assert distributed.is_celery_eager is False
    assert eager_fallback.is_celery_eager is True
    assert explicit_eager.is_celery_eager is True


def test_credential_file_is_owner_only_and_round_trips(monkeypatch, tmp_path) -> None:
    config_home = tmp_path / "config"
    monkeypatch.setenv("XDG_CONFIG_HOME", str(config_home))
    monkeypatch.setattr(stdio, "keyring", None)

    stdio._store_credentials({"access_token": "test-token", "refresh_token": "refresh-token"})
    path = stdio._credential_file()

    assert oct(path.stat().st_mode & 0o777) == "0o600"
    loaded = stdio._load_stored_credentials()
    assert loaded is not None
    assert loaded["version"] == stdio.CREDENTIAL_SCHEMA_VERSION
    assert loaded["access_token"] == "test-token"


def test_credential_validation_rejects_bad_schema_versions(monkeypatch, tmp_path) -> None:
    config_home = tmp_path / "config"
    monkeypatch.setenv("XDG_CONFIG_HOME", str(config_home))
    monkeypatch.setattr(stdio, "keyring", None)

    with pytest.raises(RuntimeError, match="Unsupported MCP credential schema version"):
        stdio._store_credentials({"version": 99, "access_token": "test-token"})


@pytest.mark.anyio
async def test_stdio_auto_refreshes_expired_access_token_and_logout_revokes(monkeypatch, tmp_path) -> None:
    config_home = tmp_path / "config"
    monkeypatch.setenv("XDG_CONFIG_HOME", str(config_home))
    monkeypatch.setenv("TRACEIQ_MCP_TOKEN", "")
    monkeypatch.setenv("TRACEIQ_MCP_TOKEN_FILE", "")
    monkeypatch.setattr(stdio, "keyring", None)

    issuer = _make_issuer()
    workspace_id = "8b77c294-875f-4716-9079-c83ac76a6bfe"
    old_token, _ = issuer.issue_access_token("user_1", "client_1", workspace_id, ["read"])
    fresh_token, ttl = issuer.issue_access_token("user_1", "client_1", workspace_id, ["read", "write"])

    revoked_payloads: list[dict[str, str]] = []
    token_requests: list[dict[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/token":
            parsed = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
            token_requests.append(parsed)
            return httpx.Response(
                200,
                json={
                    "access_token": fresh_token,
                    "refresh_token": "rotated-refresh-2",
                    "expires_in": ttl,
                    "token_type": "Bearer",
                    "scope": "read write",
                },
            )
        if request.url.path == "/revoke":
            parsed = {
                k: v[0]
                for k, v in parse_qs(
                    request.content.decode(), keep_blank_values=True
                ).items()
            }
            revoked_payloads.append(parsed)
            return httpx.Response(200)
        return httpx.Response(404)

    stdio._store_credentials(
        {
            "version": stdio.CREDENTIAL_SCHEMA_VERSION,
            "client_id": "client_1",
            "access_token": old_token,
            "refresh_token": "initial-refresh-1",
            "issuer": "https://traceiq.example",
            "resource": "https://api.traceiq.example/mcp",
            "scope": "read write",
            "expires_at": int(time.time()) - 10,
        }
    )

    async def fetch_jwks():
        return issuer.jwks()

    verifier = MCPTokenVerifier(
        issuer="https://traceiq.example",
        audience="https://api.traceiq.example/mcp",
        jwks_url="https://traceiq.example/.well-known/jwks.json",
        jwks_fetcher=fetch_jwks,
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        verified, creds = await stdio._resolve_access_token(verifier, http_client=client)
        assert verified is not None
        assert verified.token == fresh_token
        assert creds is not None and creds["refresh_token"] == "rotated-refresh-2"
        assert token_requests[0]["grant_type"] == "refresh_token"
        assert token_requests[0]["refresh_token"] == "initial-refresh-1"

        stored = stdio._load_stored_credentials()
        assert stored is not None and stored["refresh_token"] == "rotated-refresh-2"

        await stdio._logout(http_client=client)

    assert revoked_payloads == [
        {
            "token": "rotated-refresh-2",
            "token_type_hint": "refresh_token",
            "client_id": "client_1",
            "client_secret": "",
        }
    ]
    assert stdio._load_stored_credentials() is None


@pytest.mark.anyio
async def test_stdio_login_keeps_callback_port_open_without_rebind_race(monkeypatch, tmp_path) -> None:
    config_home = tmp_path / "config"
    monkeypatch.setenv("XDG_CONFIG_HOME", str(config_home))
    monkeypatch.setenv("MCP_OAUTH_ISSUER", "https://traceiq.example")
    monkeypatch.setenv("MCP_RESOURCE_URL", "https://api.traceiq.example/mcp")
    monkeypatch.setattr(stdio, "keyring", None)

    issuer = _make_issuer()
    fresh_token, ttl = issuer.issue_access_token(
        "user_login", "dcr_client_1", "8b77c294-875f-4716-9079-c83ac76a6bfe", ["read"]
    )

    seen_redirect_uri = ""

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal seen_redirect_uri
        if request.url.path == "/register":
            seen_redirect_uri = request.read().decode()
            return httpx.Response(201, json={"client_id": "dcr_client_1"})
        if request.url.path == "/token":
            return httpx.Response(
                200,
                json={
                    "access_token": fresh_token,
                    "refresh_token": "refresh-login-1",
                    "expires_in": ttl,
                },
            )
        return httpx.Response(404)

    async def trigger_callback(browser_url_capture: list[str]) -> None:
        # Simulate clicking through consent URL after login prints it
        while not seen_redirect_uri:
            await asyncio.sleep(0.01)
        import json

        redirect_uri = json.loads(seen_redirect_uri)["redirect_uris"][0]
        #Wait for login call to inspect state? Better: read state from browser.open patch!
        while not browser_url_capture:
            await asyncio.sleep(0.01)
        state = parse_qs(urlsplit(browser_url_capture[0]).query)["state"][0]
        async with httpx.AsyncClient() as real_http:
            resp = await real_http.get(f"{redirect_uri}?code=auth_code_1&state={state}")
            assert resp.status_code == 200

    opened_urls: list[str] = []
    monkeypatch.setattr(stdio.webbrowser, "open", lambda url: opened_urls.append(url) or True)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        callback_task = asyncio.create_task(trigger_callback(opened_urls))
        creds = await stdio._login(http_client=client, open_browser=True, callback_timeout=5.0)
        await callback_task

    assert creds["client_id"] == "dcr_client_1"
    assert creds["access_token"] == fresh_token
    assert creds["refresh_token"] == "refresh-login-1"


@pytest.mark.anyio
async def test_stdio_token_holder_propagates_refreshed_token_across_tasks() -> None:
    issuer = _make_issuer()
    workspace_id = "8b77c294-875f-4716-9079-c83ac76a6bfe"
    verifier = MCPTokenVerifier(
        issuer="https://traceiq.example",
        audience="https://api.traceiq.example/mcp",
        jwks_url="https://traceiq.example/.well-known/jwks.json",
        jwks_fetcher=lambda: asyncio.sleep(0, result=issuer.jwks()),
    )
    tok1, _ = issuer.issue_access_token("user_1", "client_1", workspace_id, ["read"])
    tok2, _ = issuer.issue_access_token("user_1", "client_1", workspace_id, ["read", "write"])
    verified1 = await verifier.verify_token(tok1)
    verified2 = await verifier.verify_token(tok2)

    state = stdio._StdioTokenState(current=verified1)
    handle = _stdio_token_getter.set(state.get)
    try:
        async def child_tool_call():
            return get_actor_context(workspace_id)

        actor1 = await asyncio.create_task(child_tool_call())
        assert actor1.scopes == frozenset({"read"})

        state.current = verified2
        actor2 = await asyncio.create_task(child_tool_call())
        assert actor2.scopes == frozenset({"read", "write"})
    finally:
        _stdio_token_getter.reset(handle)
