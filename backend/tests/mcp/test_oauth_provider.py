from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from mcp.server.auth.provider import TokenError
from mcp.shared.auth import OAuthClientInformationFull

from app.core.config import settings
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider, _token_key
from app.modules.mcp.services.oauth_store import (
    StoredAccessGrant,
    StoredAuthorizationCode,
    StoredOAuthClient,
    StoredRefreshGrant,
)


class MemoryCache:
    def __init__(self) -> None:
        self.values: dict[str, Any] = {}

    async def set(self, key: str, value: Any, ttl: int) -> bool:
        self.values[key] = value
        return True

    async def get(self, key: str) -> Any:
        return self.values.get(key)

    async def pop(self, key: str) -> Any:
        return self.values.pop(key, None)

    async def delete(self, key: str) -> bool:
        return self.values.pop(key, None) is not None


class InMemoryOAuthStore:
    def __init__(self) -> None:
        self.clients: dict[str, StoredOAuthClient] = {}
        self.codes: dict[str, tuple[StoredAuthorizationCode, datetime | None]] = {}
        self.access: dict[str, tuple[StoredAccessGrant, datetime | None]] = {}
        self.refresh: dict[str, tuple[StoredRefreshGrant, datetime | None, datetime | None]] = {}

    async def save_client(self, client: StoredOAuthClient) -> None:
        self.clients[client.client_id] = client

    async def get_client(self, client_id: str) -> StoredOAuthClient | None:
        return self.clients.get(client_id)

    async def save_authorization_code(self, record: StoredAuthorizationCode) -> None:
        self.codes[record.code_hash] = (record, None)

    async def get_active_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None:
        entry = self.codes.get(code_hash)
        if not entry:
            return None
        record, used_at = entry
        if used_at is not None or record.client_id != client_id or record.expires_at <= datetime.now(UTC):
            return None
        return record

    async def consume_authorization_code(
        self, *, code_hash: str, client_id: str
    ) -> StoredAuthorizationCode | None:
        record = await self.get_active_authorization_code(code_hash=code_hash, client_id=client_id)
        if record is None:
            return None
        self.codes[code_hash] = (record, datetime.now(UTC))
        return record

    async def save_token_pair(
        self, access: StoredAccessGrant, refresh: StoredRefreshGrant
    ) -> None:
        self.access[access.token_hash] = (access, None)
        self.refresh[refresh.token_hash] = (refresh, None, None)

    async def get_active_access_grant(self, *, token_hash: str) -> StoredAccessGrant | None:
        entry = self.access.get(token_hash)
        if not entry:
            return None
        record, revoked_at = entry
        if revoked_at is not None or record.expires_at <= datetime.now(UTC):
            return None
        return record

    async def get_active_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None:
        entry = self.refresh.get(token_hash)
        if not entry:
            return None
        record, rotated_at, revoked_at = entry
        if (
            rotated_at is not None
            or revoked_at is not None
            or record.client_id != client_id
            or record.expires_at <= datetime.now(UTC)
        ):
            return None
        return record

    async def rotate_refresh_grant(
        self, *, token_hash: str, client_id: str
    ) -> StoredRefreshGrant | None:
        record = await self.get_active_refresh_grant(token_hash=token_hash, client_id=client_id)
        if record is None:
            return None
        now = datetime.now(UTC)
        _, _, revoked_at = self.refresh[token_hash]
        self.refresh[token_hash] = (record, now, revoked_at)
        if record.paired_token_hash and record.paired_token_hash in self.access:
            access_record, access_revoked = self.access[record.paired_token_hash]
            self.access[record.paired_token_hash] = (access_record, access_revoked or now)
        return record

    async def revoke_access_grant(self, *, token_hash: str) -> str | None:
        entry = self.access.get(token_hash)
        if not entry:
            return None
        now = datetime.now(UTC)
        record, revoked_at = entry
        self.access[token_hash] = (record, revoked_at or now)
        if record.paired_token_hash and record.paired_token_hash in self.refresh:
            ref_record, rotated_at, ref_revoked = self.refresh[record.paired_token_hash]
            self.refresh[record.paired_token_hash] = (ref_record, rotated_at, ref_revoked or now)
        return record.paired_token_hash

    async def revoke_refresh_grant(self, *, token_hash: str) -> str | None:
        entry = self.refresh.get(token_hash)
        if not entry:
            return None
        now = datetime.now(UTC)
        record, rotated_at, revoked_at = entry
        self.refresh[token_hash] = (record, rotated_at, revoked_at or now)
        if record.paired_token_hash and record.paired_token_hash in self.access:
            acc_record, acc_revoked = self.access[record.paired_token_hash]
            self.access[record.paired_token_hash] = (acc_record, acc_revoked or now)
        return record.paired_token_hash

    async def cleanup_expired(self, *, now: datetime | None = None) -> dict[str, int]:
        cutoff = now or datetime.now(UTC)
        expired_codes = [k for k, (r, _) in self.codes.items() if r.expires_at <= cutoff]
        expired_access = [k for k, (r, _) in self.access.items() if r.expires_at <= cutoff]
        expired_refresh = [k for k, (r, _, _) in self.refresh.items() if r.expires_at <= cutoff]
        for k in expired_codes:
            del self.codes[k]
        for k in expired_access:
            del self.access[k]
        for k in expired_refresh:
            del self.refresh[k]
        return {
            "authorization_codes": len(expired_codes),
            "access_grants": len(expired_access),
            "refresh_grants": len(expired_refresh),
        }


@pytest.fixture
def oauth_provider(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    monkeypatch.setattr(settings, "mcp_oauth_issuer", "https://traceiq.example")
    monkeypatch.setattr(settings, "mcp_resource_url", "https://api.traceiq.example/mcp")
    monkeypatch.setattr(settings, "mcp_oauth_signing_key", private_pem)
    monkeypatch.setattr(settings, "mcp_oauth_signing_key_id", "test-key")
    memory_cache = MemoryCache()
    monkeypatch.setattr("app.mcp.auth.oauth_provider.cache", memory_cache)
    store = InMemoryOAuthStore()
    return TraceIQOAuthProvider(store=store), memory_cache


def make_client() -> OAuthClientInformationFull:
    return OAuthClientInformationFull(
        client_id="client_123",
        client_name="Test client",
        redirect_uris=["https://client.example/callback"],
        token_endpoint_auth_method="none",
        response_types=["code"],
        grant_types=["authorization_code", "refresh_token"],
        scope="read write",
    )


@pytest.mark.anyio
async def test_authorization_code_is_single_use_and_token_is_resource_bound(oauth_provider) -> None:
    provider, _ = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, state = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )

    assert state is None
    loaded = await provider.load_authorization_code(client, code)
    assert loaded is not None
    token_response = await provider.exchange_authorization_code(client, loaded)
    access = await provider.load_access_token(token_response.access_token)

    assert access is not None
    assert access.subject == "user_123"
    assert access.resource == "https://api.traceiq.example/mcp"
    assert access.claims["workspace_id"] == transaction["workspace_id"]
    with pytest.raises(TokenError):
        await provider.exchange_authorization_code(client, loaded)


@pytest.mark.anyio
async def test_registered_client_secret_is_encrypted_in_storage(oauth_provider) -> None:
    provider, memory_cache = oauth_provider
    client = make_client().model_copy(
        update={
            "token_endpoint_auth_method": "client_secret_basic",
            "client_secret": "client-secret-value",
        }
    )

    await provider.register_client(client)
    stored = memory_cache.values[f"mcp:oauth:client:{client.client_id}"]
    loaded = await provider.get_client(client.client_id)

    assert stored["client_secret"] != "client-secret-value"
    assert stored["client_secret"].startswith("enc:v1:")
    assert loaded is not None
    assert loaded.client_secret == "client-secret-value"


@pytest.mark.anyio
async def test_refresh_tokens_rotate_and_reject_replay(oauth_provider) -> None:
    provider, _ = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )
    authorization_code = await provider.load_authorization_code(client, code)
    assert authorization_code is not None
    first = await provider.exchange_authorization_code(client, authorization_code)

    refresh = await provider.load_refresh_token(client, first.refresh_token or "")
    assert refresh is not None
    second = await provider.exchange_refresh_token(client, refresh, ["read"])

    assert second.refresh_token != first.refresh_token
    assert await provider.load_refresh_token(client, first.refresh_token or "") is None
    assert await provider.load_access_token(first.access_token) is None
    with pytest.raises(TokenError):
        await provider.exchange_refresh_token(client, refresh, ["read"])


@pytest.mark.anyio
async def test_revoking_access_token_also_revokes_its_refresh_token(oauth_provider) -> None:
    provider, _ = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )
    authorization_code = await provider.load_authorization_code(client, code)
    assert authorization_code is not None
    token_response = await provider.exchange_authorization_code(client, authorization_code)
    access = await provider.load_access_token(token_response.access_token)
    assert access is not None

    await provider.revoke_token(access)

    assert await provider.load_access_token(token_response.access_token) is None
    assert await provider.load_refresh_token(client, token_response.refresh_token or "") is None


@pytest.mark.anyio
async def test_provider_rejects_forged_jwt_even_with_matching_cache_record(oauth_provider) -> None:
    provider, memory_cache = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )
    authorization_code = await provider.load_authorization_code(client, code)
    assert authorization_code is not None
    issued = await provider.exchange_authorization_code(client, authorization_code)
    access = await provider.load_access_token(issued.access_token)
    assert access is not None

    header, payload, signature = issued.access_token.split(".")
    replacement = "A" if signature[0] != "A" else "B"
    forged = f"{header}.{payload}.{replacement}{signature[1:]}"
    forged_record = access.model_dump(mode="json")
    forged_record["token"] = forged
    memory_cache.values[_token_key("access", forged)] = forged_record

    assert await provider.load_access_token(forged) is None


@pytest.mark.anyio
async def test_provider_rejects_resource_mismatch(oauth_provider) -> None:
    provider, _ = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://other.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )
    authorization_code = await provider.load_authorization_code(client, code)
    assert authorization_code is not None

    with pytest.raises(TokenError):
        await provider.exchange_authorization_code(client, authorization_code)


@pytest.mark.anyio
async def test_clients_and_grants_survive_redis_clear_and_provider_restart(oauth_provider) -> None:
    provider, memory_cache = oauth_provider
    client = make_client().model_copy(
        update={
            "token_endpoint_auth_method": "client_secret_basic",
            "client_secret": "super-secret",
        }
    )
    await provider.register_client(client)
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read", "write"]
    )
    auth_code = await provider.load_authorization_code(client, code)
    assert auth_code is not None
    tokens = await provider.exchange_authorization_code(client, auth_code)

    # Simulate Redis flush + fresh API worker process holding only the shared persistent store
    memory_cache.values.clear()
    restarted_provider = TraceIQOAuthProvider(store=provider._store)

    reloaded_client = await restarted_provider.get_client(client.client_id)
    assert reloaded_client is not None
    assert reloaded_client.client_secret == "super-secret"

    access = await restarted_provider.load_access_token(tokens.access_token)
    assert access is not None
    assert sorted(access.scopes) == ["read", "write"]

    refresh = await restarted_provider.load_refresh_token(client, tokens.refresh_token or "")
    assert refresh is not None

    await restarted_provider.revoke_token(access)
    assert await restarted_provider.load_access_token(tokens.access_token) is None
    assert await restarted_provider.load_refresh_token(client, tokens.refresh_token or "") is None


@pytest.mark.anyio
async def test_cleanup_expired_grants_removes_expired_entries(oauth_provider) -> None:
    provider, _ = oauth_provider
    client = make_client()
    transaction = {
        "client_id": client.client_id,
        "code_challenge": "challenge",
        "redirect_uri": "https://client.example/callback",
        "redirect_uri_provided_explicitly": True,
        "resource": "https://api.traceiq.example/mcp",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
    }
    code, _ = await provider.create_authorization_code(
        transaction, "user_123", transaction["workspace_id"], ["read"]
    )
    loaded = await provider.load_authorization_code(client, code)
    assert loaded is not None
    await provider.exchange_authorization_code(client, loaded)

    removed = await provider._store.cleanup_expired(now=datetime.now(UTC) + timedelta(days=31))
    assert removed == {"authorization_codes": 1, "access_grants": 1, "refresh_grants": 1}