import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from mcp.server.auth.provider import TokenError
from mcp.shared.auth import OAuthClientInformationFull

from app.core.config import settings
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider
from app.modules.mcp.services.oauth_store import PostgresOAuthStore


def _make_session_factory(db_session):
    @asynccontextmanager
    async def _factory():
        yield db_session

    return _factory


def _configure_issuer(monkeypatch) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    monkeypatch.setattr(settings, "mcp_oauth_issuer", "https://traceiq.example")
    monkeypatch.setattr(settings, "mcp_resource_url", "https://api.traceiq.example/mcp")
    monkeypatch.setattr(settings, "mcp_oauth_signing_key", private_pem)
    monkeypatch.setattr(settings, "mcp_oauth_signing_key_id", "pg-test-key")


@pytest.mark.anyio
async def test_postgres_oauth_store_persists_across_provider_restart(monkeypatch, db_session) -> None:
    _configure_issuer(monkeypatch)
    workspace_id = str(uuid4())
    session_factory = _make_session_factory(db_session)
    provider_a = TraceIQOAuthProvider(store=PostgresOAuthStore(session_factory))

    client = OAuthClientInformationFull(
        client_id=f"client_{uuid4().hex[:12]}",
        client_name="Persistent Client",
        redirect_uris=["https://client.example/callback"],
        token_endpoint_auth_method="client_secret_basic",
        client_secret="persisted-secret",
        response_types=["code"],
        grant_types=["authorization_code", "refresh_token"],
        scope="read write",
    )
    await provider_a.register_client(client)

    code, _ = await provider_a.create_authorization_code(
        {
            "client_id": client.client_id,
            "code_challenge": "challenge",
            "redirect_uri": "https://client.example/callback",
            "redirect_uri_provided_explicitly": True,
            "resource": "https://api.traceiq.example/mcp",
        },
        user_id="user_pg_1",
        workspace_id=workspace_id,
        scopes=["read", "write"],
    )

    provider_b = TraceIQOAuthProvider(store=PostgresOAuthStore(session_factory))
    loaded_client = await provider_b.get_client(client.client_id)
    assert loaded_client is not None
    assert loaded_client.client_secret == "persisted-secret"

    auth_code = await provider_b.load_authorization_code(loaded_client, code)
    assert auth_code is not None
    issued = await provider_b.exchange_authorization_code(loaded_client, auth_code)

    # Second use of the same authorization code must fail atomically
    with pytest.raises(TokenError):
        await provider_b.exchange_authorization_code(loaded_client, auth_code)

    # Fresh instance validates access and refresh tokens strictly from Postgres
    provider_c = TraceIQOAuthProvider(store=PostgresOAuthStore(session_factory))
    assert await provider_c.load_access_token(issued.access_token) is not None
    refresh = await provider_c.load_refresh_token(loaded_client, issued.refresh_token or "")
    assert refresh is not None

    rotated = await provider_c.exchange_refresh_token(loaded_client, refresh, ["read"])
    assert await provider_c.load_access_token(issued.access_token) is None
    with pytest.raises(TokenError):
        await provider_c.exchange_refresh_token(loaded_client, refresh, ["read"])

    new_access = await provider_c.load_access_token(rotated.access_token)
    assert new_access is not None
    assert new_access.scopes == ["read"]

    await provider_c.revoke_token(new_access)
    assert await provider_c.load_access_token(rotated.access_token) is None
    assert await provider_c.load_refresh_token(loaded_client, rotated.refresh_token or "") is None

    removed = await provider_c._store.cleanup_expired(now=datetime.now(UTC) + timedelta(days=31))
    assert removed["authorization_codes"] >= 1
    assert removed["access_grants"] >= 2
    assert removed["refresh_grants"] >= 2


@pytest.mark.anyio
async def test_postgres_oauth_store_concurrent_code_exchange_allows_single_winner(
    monkeypatch, db_session
) -> None:
    _configure_issuer(monkeypatch)
    session_factory = _make_session_factory(db_session)
    provider = TraceIQOAuthProvider(store=PostgresOAuthStore(session_factory))
    client = OAuthClientInformationFull(
        client_id=f"client_{uuid4().hex[:12]}",
        client_name="Race Client",
        redirect_uris=["https://client.example/callback"],
        token_endpoint_auth_method="none",
        response_types=["code"],
        grant_types=["authorization_code", "refresh_token"],
        scope="read",
    )
    await provider.register_client(client)
    code, _ = await provider.create_authorization_code(
        {
            "client_id": client.client_id,
            "code_challenge": "challenge",
            "redirect_uri": "https://client.example/callback",
            "redirect_uri_provided_explicitly": True,
            "resource": "https://api.traceiq.example/mcp",
        },
        user_id="user_race",
        workspace_id=str(uuid4()),
        scopes=["read"],
    )
    loaded = await provider.load_authorization_code(client, code)
    assert loaded is not None

    results = await asyncio.gather(
        provider.exchange_authorization_code(client, loaded),
        provider.exchange_authorization_code(client, loaded),
        return_exceptions=True,
    )
    successes = [r for r in results if not isinstance(r, Exception)]
    errors = [r for r in results if isinstance(r, TokenError)]
    assert len(successes) == 1
    assert len(errors) == 1
