import json
import socket

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.core.http import read_limited_body
from app.core.redaction import is_sensitive_path, redact_sensitive_text
from app.workers.repo_sync import validate_url


def test_redaction_masks_common_secrets_and_preserves_json() -> None:
    source = '{"api_key": "very-secret-value", "name": "safe"}'
    redacted = redact_sensitive_text(source)

    assert json.loads(redacted) == {"api_key": "[REDACTED]", "name": "safe"}
    assert "ghp_abcdefghijklmnopqrstuvwxyz1234567890" not in redact_sensitive_text(
        "ghp_abcdefghijklmnopqrstuvwxyz1234567890"
    )
    assert redact_sensitive_text('client_secret = os.getenv("CLIENT_SECRET")') == (
        'client_secret = os.getenv("CLIENT_SECRET")'
    )


@pytest.mark.parametrize(
    "path",
    ["service/.env.production", "config/service-account-prod.json", "keys/server.pem"],
)
def test_sensitive_credentials_are_excluded_from_index(path: str) -> None:
    assert is_sensitive_path(path)


def test_repository_urls_require_public_https_github_or_gitlab(monkeypatch) -> None:
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args, **kwargs: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("140.82.112.3", 443))],
    )
    validate_url("https://github.com/acme/project.git")

    for url in (
        "http://github.com/acme/project",
        "https://user:password@github.com/acme/project",
        "https://github.com.evil.example/acme/project",
        "https://github.com/acme/project/tree/main",
    ):
        with pytest.raises(ValueError):
            validate_url(url)


def test_repository_url_rejects_private_dns_results(monkeypatch) -> None:
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("140.82.112.3", 443)),
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443)),
        ],
    )
    with pytest.raises(ValueError, match="non-public IP"):
        validate_url("https://github.com/acme/project")


def _request(chunks: list[bytes]) -> Request:
    pending = list(chunks)

    async def receive():
        if pending:
            return {"type": "http.request", "body": pending.pop(0), "more_body": bool(pending)}
        return {"type": "http.request", "body": b"", "more_body": False}

    return Request(
        {"type": "http", "method": "POST", "path": "/webhook", "headers": [], "query_string": b""},
        receive,
    )


@pytest.mark.asyncio
async def test_webhook_body_limit_counts_streamed_chunks() -> None:
    request = _request([b"abcd", b"efgh"])
    assert await read_limited_body(request, max_bytes=8) == b"abcdefgh"

    oversized = _request([b"abcd", b"efgh"])
    with pytest.raises(HTTPException) as error:
        await read_limited_body(oversized, max_bytes=7)
    assert error.value.status_code == 413
