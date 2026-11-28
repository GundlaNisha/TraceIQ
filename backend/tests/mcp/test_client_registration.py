import pytest

from app.mcp.auth.clients import validate_client_metadata


def valid_metadata(**overrides):
    metadata = {
        "client_name": "TraceIQ client",
        "redirect_uris": ["https://client.example/callback"],
        "response_types": ["code"],
        "grant_types": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_method": "none",
        "scope": "read write",
    }
    metadata.update(overrides)
    return metadata


@pytest.mark.parametrize(
    "uri",
    [
        "http://attacker.example/callback",
        "https://client.example/callback#fragment",
        "https://user:pass@client.example/callback",
        "https://*.example/callback",
    ],
)
def test_registration_rejects_unsafe_redirects(uri: str) -> None:
    with pytest.raises(ValueError):
        validate_client_metadata(valid_metadata(redirect_uris=[uri]))


def test_registration_allows_https_and_loopback_and_requires_exact_match() -> None:
    uris = [
        "https://client.example/callback",
        "http://127.0.0.1:43123/callback",
    ]
    assert validate_client_metadata(valid_metadata(redirect_uris=uris)) == uris


@pytest.mark.parametrize(
    "overrides",
    [
        {"token_endpoint_auth_method": "private_key_jwt"},
        {"grant_types": ["implicit"]},
        {"scope": "read root"},
    ],
)
def test_registration_rejects_unsupported_client_metadata(overrides) -> None:
    with pytest.raises(ValueError):
        validate_client_metadata(valid_metadata(**overrides))

def test_registration_allows_sdk_supported_confidential_auth_method() -> None:
    metadata = valid_metadata(token_endpoint_auth_method="client_secret_basic")
    assert validate_client_metadata(metadata) == metadata["redirect_uris"]