from collections.abc import Mapping
from urllib.parse import urlsplit

from app.mcp.auth.token_issuer import ALLOWED_SCOPES

MAX_CLIENT_REDIRECT_URIS = 10
MAX_CLIENT_NAME_LENGTH = 128


def validate_client_metadata(metadata: Mapping[str, object]) -> list[str]:
    client_name = metadata.get("client_name")
    if not isinstance(client_name, str) or not client_name.strip():
        raise ValueError("client_name is required")
    if len(client_name) > MAX_CLIENT_NAME_LENGTH:
        raise ValueError("client_name is too long")

    token_auth_method = metadata.get("token_endpoint_auth_method", "none")
    if token_auth_method not in {"none", "client_secret_basic", "client_secret_post"}:
        raise ValueError("Unsupported OAuth client authentication method")
    response_types = metadata.get("response_types", ["code"])
    if not isinstance(response_types, list) or set(response_types) != {"code"}:
        raise ValueError("Only the authorization code response type is supported")
    grant_types = metadata.get("grant_types", ["authorization_code", "refresh_token"])
    if (
        not isinstance(grant_types, list)
        or "authorization_code" not in grant_types
        or not set(grant_types).issubset({"authorization_code", "refresh_token"})
    ):
        raise ValueError("Only authorization_code and refresh_token grants are supported")

    redirect_uris = metadata.get("redirect_uris")
    if not isinstance(redirect_uris, list) or not 1 <= len(redirect_uris) <= MAX_CLIENT_REDIRECT_URIS:
        raise ValueError("Between 1 and 10 redirect_uris are required")

    validated: list[str] = []
    for redirect_uri in redirect_uris:
        if not isinstance(redirect_uri, str):
            raise TypeError("redirect_uris must contain strings")
        parsed = urlsplit(redirect_uri)
        if (
            parsed.scheme not in {"https", "http"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.fragment
            or "*" in redirect_uri
        ):
            raise ValueError("Invalid redirect URI")
        if parsed.scheme == "http" and parsed.hostname.lower() not in {
            "localhost",
            "127.0.0.1",
            "::1",
        }:
            raise ValueError("HTTP redirects are allowed only for loopback clients")
        if redirect_uri in validated:
            raise ValueError("Duplicate redirect URI")
        validated.append(redirect_uri)

    requested_scopes = metadata.get("scope")
    if requested_scopes is not None and (
        not isinstance(requested_scopes, str)
        or not set(requested_scopes.split()).issubset(ALLOWED_SCOPES)
    ):
        raise ValueError("Unsupported client scope")
    return validated