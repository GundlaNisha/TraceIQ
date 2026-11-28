import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from mcp.server.auth.provider import AccessToken

from app.mcp.auth.actor import ActorContext, require_scopes
from app.mcp.auth.clerk import ClerkSessionVerifier
from app.mcp.auth.token_issuer import MCPTokenIssuer
from app.mcp.auth.token_verifier import MCPTokenVerifier
from app.mcp.policy.workspace import require_workspace_role
from app.modules.workspace.models.workspace import WorkspaceRole

ISSUER = "https://traceiq.example"
AUDIENCE = "https://api.traceiq.example/mcp"
KEY_ID = "test-key"


@pytest.fixture
def signing_material() -> tuple[Any, dict[str, Any]]:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key()))
    public_jwk.update({"kid": KEY_ID, "alg": "RS256", "use": "sig"})
    return private_key, {"keys": [public_jwk]}


def make_token(private_key: Any, **overrides: Any) -> str:
    claims: dict[str, Any] = {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "sub": "user_123",
        "workspace_id": "8b77c294-875f-4716-9079-c83ac76a6bfe",
        "client_id": "client_123",
        "scope": "read write",
        "exp": datetime.now(UTC) + timedelta(minutes=5),
    }
    claims.update(overrides)
    return jwt.encode(
        claims,
        private_key,
        algorithm="RS256",
        headers={"kid": KEY_ID},
    )


@pytest.mark.anyio
async def test_verifier_accepts_valid_audience_bound_token(signing_material) -> None:
    private_key, jwks = signing_material

    async def fetch_jwks() -> dict[str, Any]:
        return jwks

    verifier = MCPTokenVerifier(ISSUER, AUDIENCE, "https://traceiq.example/jwks", fetch_jwks)
    verified = await verifier.verify_token(make_token(private_key))

    assert verified is not None
    assert verified.subject == "user_123"
    assert verified.resource == AUDIENCE
    assert set(verified.scopes) == {"read", "write"}


@pytest.mark.anyio
@pytest.mark.parametrize(
    "overrides",
    [
        {"iss": "https://attacker.example"},
        {"aud": "https://other.example/mcp"},
        {"exp": datetime.now(UTC) - timedelta(minutes=1)},
        {"scope": "read root"},
    ],
)
async def test_verifier_rejects_invalid_claims(signing_material, overrides) -> None:
    private_key, jwks = signing_material

    async def fetch_jwks() -> dict[str, Any]:
        return jwks

    verifier = MCPTokenVerifier(ISSUER, AUDIENCE, "https://traceiq.example/jwks", fetch_jwks)
    assert await verifier.verify_token(make_token(private_key, **overrides)) is None


@pytest.mark.anyio
async def test_verifier_fails_closed_without_resource_configuration() -> None:
    verifier = MCPTokenVerifier("", AUDIENCE, "https://traceiq.example/jwks")
    assert await verifier.verify_token("not-a-token") is None


@pytest.mark.anyio
async def test_clerk_session_verifier_checks_signature_issuer_and_expiry(signing_material) -> None:
    private_key, jwks = signing_material

    async def fetch_jwks() -> dict[str, Any]:
        return jwks

    verifier = ClerkSessionVerifier(ISSUER, "https://traceiq.example/clerk-jwks", fetch_jwks)
    valid_token = jwt.encode(
        {
            "iss": ISSUER,
            "sub": "user_123",
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": KEY_ID},
    )
    wrong_issuer = jwt.encode(
        {
            "iss": "https://attacker.example",
            "sub": "user_123",
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": KEY_ID},
    )

    assert await verifier.verify_user_id(valid_token) == "user_123"
    assert await verifier.verify_user_id(wrong_issuer) is None
    assert await verifier.verify_user_id("malformed") is None


@pytest.mark.anyio
async def test_issuer_mints_tokens_accepted_by_the_resource_verifier() -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    issuer = MCPTokenIssuer(ISSUER, AUDIENCE, private_pem, KEY_ID)
    token, lifetime = issuer.issue_access_token(
        "user_123", "client_123", "8b77c294-875f-4716-9079-c83ac76a6bfe", ["read"]
    )
    jwks = issuer.jwks()

    async def fetch_jwks() -> dict[str, Any]:
        return jwks

    verifier = MCPTokenVerifier(ISSUER, AUDIENCE, "https://traceiq.example/jwks", fetch_jwks)
    verified = await verifier.verify_token(token)

    assert lifetime == 900
    assert verified is not None
    assert verified.subject == "user_123"


def test_actor_context_requires_scopes_and_bound_workspace() -> None:
    workspace_id = uuid4()
    token = AccessToken(
        token="opaque",
        client_id="client_123",
        scopes=["read"],
        subject="user_123",
    )

    actor = ActorContext.from_access_token(token, str(workspace_id))
    require_scopes(actor, "read")

    with pytest.raises(PermissionError):
        require_scopes(actor, "write")

    bound_token = AccessToken(
        token="opaque",
        client_id="client_123",
        scopes=["read"],
        subject="user_123",
        claims={"workspace_id": str(workspace_id)},
    )
    with pytest.raises(PermissionError):
        ActorContext.from_access_token(bound_token, uuid4())


class FakeResult:
    def __init__(self, value: Any) -> None:
        self.value = value

    def scalar_one_or_none(self) -> Any:
        return self.value


class FakeSession:
    def __init__(self, member: Any) -> None:
        self.member = member

    async def execute(self, _statement: Any) -> FakeResult:
        return FakeResult(self.member)


@pytest.mark.anyio
async def test_workspace_role_is_revalidated_for_each_call() -> None:
    workspace_id = uuid4()
    actor = ActorContext("user_123", workspace_id, frozenset({"read"}))
    member = type("Member", (), {"role": WorkspaceRole.viewer})()

    authorized = await require_workspace_role(
        FakeSession(member), actor, workspace_id, WorkspaceRole.viewer
    )
    assert authorized is member

    with pytest.raises(PermissionError):
        await require_workspace_role(
            FakeSession(member), actor, workspace_id, WorkspaceRole.admin
        )

    with pytest.raises(PermissionError):
        await require_workspace_role(FakeSession(member), actor, uuid4())