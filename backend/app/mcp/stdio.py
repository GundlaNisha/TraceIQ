import argparse
import asyncio
import base64
from dataclasses import dataclass
import hashlib
import json
import logging
import os
import secrets
import stat
import sys
import time
import webbrowser
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

import httpx
from mcp.server.auth.provider import AccessToken

try:
    import keyring
except ImportError:
    keyring = None

logging.basicConfig(stream=sys.stderr, level=logging.INFO, force=True)
logger = logging.getLogger(__name__)

from app.mcp.auth.actor import _stdio_access_token, _stdio_token_getter  # noqa: E402
from app.mcp.auth.token_verifier import MCPTokenVerifier  # noqa: E402
from app.mcp.server import create_mcp_server  # noqa: E402

KEYRING_SERVICE = "traceiq-mcp"
KEYRING_ACCOUNT = "oauth-credentials"
CREDENTIAL_SCHEMA_VERSION = 1
REFRESH_LEEWAY_SECONDS = 60
CALLBACK_TIMEOUT_SECONDS = 300


@dataclass
class _StdioTokenState:
    current: AccessToken | None = None

    def get(self) -> AccessToken | None:
        return self.current


def _credential_file() -> Path:
    return Path(os.getenv("XDG_CONFIG_HOME", str(Path.home() / ".config"))) / "traceiq" / "mcp-credentials.json"


def _validate_credentials(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise TypeError("Invalid MCP credential payload")
    version = payload.get("version", CREDENTIAL_SCHEMA_VERSION)
    if not isinstance(version, int) or isinstance(version, bool) or version != CREDENTIAL_SCHEMA_VERSION:
        raise RuntimeError(f"Unsupported MCP credential schema version: {version}")
    access_token = payload.get("access_token")
    if not isinstance(access_token, str) or not access_token.strip():
        raise RuntimeError("MCP credentials are missing a valid access_token")
    for optional_str in ("refresh_token", "client_id", "issuer", "resource", "scope"):
        value = payload.get(optional_str)
        if value is not None and not isinstance(value, str):
            raise RuntimeError(f"Invalid credential field: {optional_str}")
    expires_at = payload.get("expires_at")
    if expires_at is not None and (not isinstance(expires_at, (int, float)) or isinstance(expires_at, bool)):
        raise RuntimeError("Invalid credential field: expires_at")
    return {**payload, "version": CREDENTIAL_SCHEMA_VERSION}


def _load_stored_credentials() -> dict[str, Any] | None:
    if keyring:
        try:
            raw = keyring.get_password(KEYRING_SERVICE, KEYRING_ACCOUNT)
            if raw:
                return _validate_credentials(json.loads(raw))
        except RuntimeError:
            raise
        except Exception:
            pass

    path = _credential_file()
    if path.exists():
        if stat.S_IMODE(path.stat().st_mode) & 0o077:
            raise RuntimeError("The MCP credential file must be accessible only to its owner")
        return _validate_credentials(json.loads(path.read_text(encoding="utf-8")))
    return None


def _store_credentials(credentials: dict[str, Any]) -> None:
    normalized = _validate_credentials(credentials)
    raw = json.dumps(normalized, separators=(",", ":"))
    if keyring:
        try:
            keyring.set_password(KEYRING_SERVICE, KEYRING_ACCOUNT, raw)
            return
        except Exception:
            pass

    path = _credential_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    fd = os.open(tmp_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, raw.encode("utf-8"))
        os.chmod(tmp_path, 0o600)
    finally:
        os.close(fd)
    os.replace(tmp_path, path)


def _clear_credentials() -> None:
    if keyring:
        try:
            keyring.delete_password(KEYRING_SERVICE, KEYRING_ACCOUNT)
        except Exception:
            pass

    path = _credential_file()
    if path.exists():
        path.unlink()


def _read_explicit_token() -> str | None:
    token = os.environ.get("TRACEIQ_MCP_TOKEN")
    token_file = os.environ.get("TRACEIQ_MCP_TOKEN_FILE")
    if token and token_file:
        raise RuntimeError("Configure only one of TRACEIQ_MCP_TOKEN or TRACEIQ_MCP_TOKEN_FILE")
    if token:
        return token
    if token_file:
        path = Path(token_file).expanduser()
        if stat.S_IMODE(path.stat().st_mode) & 0o077:
            raise RuntimeError("The MCP credential file must be accessible only to its owner")
        raw = path.read_text(encoding="utf-8")
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            return raw.strip()
        if not isinstance(parsed, dict):
            return raw.strip()
        return _validate_credentials(parsed).get("access_token")
    return None


async def _refresh_credentials(
    credentials: dict[str, Any],
    *,
    http_client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    issuer = (credentials.get("issuer") or os.getenv("MCP_OAUTH_ISSUER") or "").rstrip("/")
    resource = credentials.get("resource") or os.getenv("MCP_RESOURCE_URL") or ""
    client_id = credentials.get("client_id") or ""
    refresh_token = credentials.get("refresh_token") or ""
    if not (issuer and resource and client_id and refresh_token):
        raise RuntimeError("Stored MCP credentials cannot be refreshed; run traceiq-mcp login")

    form_data: dict[str, str] = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
        "resource": resource,
    }
    if credentials.get("scope"):
        form_data["scope"] = str(credentials["scope"])

    async def _post(client: httpx.AsyncClient) -> dict[str, Any]:
        response = await client.post(f"{issuer}/token", data=form_data)
        response.raise_for_status()
        return response.json()

    try:
        if http_client is not None:
            tokens = await _post(http_client)
        else:
            async with httpx.AsyncClient(timeout=10.0) as client:
                tokens = await _post(client)
    except Exception as exc:
        from app.core.config import settings

        if settings.mcp_oauth_signing_key and settings.database_url:
            try:
                from app.mcp.auth.oauth_provider import TraceIQOAuthProvider

                provider = TraceIQOAuthProvider()
                client_info = await provider.get_client(client_id)
                if client_info:
                    loaded_refresh = await provider.load_refresh_token(refresh_token)
                    if loaded_refresh:
                        requested_scopes = (
                            form_data.get("scope", "").split() if form_data.get("scope") else []
                        )
                        token_result = await provider.exchange_refresh_token(
                            client_info, loaded_refresh, requested_scopes
                        )
                        tokens = {
                            "access_token": token_result.access_token,
                            "refresh_token": token_result.refresh_token,
                            "expires_in": token_result.expires_in,
                            "scope": (
                                " ".join(token_result.scope)
                                if isinstance(token_result.scope, list)
                                else token_result.scope
                            ),
                        }
                    else:
                        raise
                else:
                    raise
            except Exception:
                raise exc from None
        else:
            raise

    expires_in = tokens.get("expires_in")
    expires_at = (
        int(time.time()) + int(expires_in)
        if isinstance(expires_in, (int, float))
        else None
    )
    updated: dict[str, Any] = {
        "version": CREDENTIAL_SCHEMA_VERSION,
        "client_id": client_id,
        "access_token": tokens["access_token"],
        "refresh_token": tokens.get("refresh_token") or refresh_token,
        "issuer": issuer,
        "resource": resource,
        "scope": tokens.get("scope") or credentials.get("scope", ""),
    }
    if expires_at is not None:
        updated["expires_at"] = expires_at
    _store_credentials(updated)
    return updated


async def _resolve_access_token(
    verifier: MCPTokenVerifier,
    *,
    http_client: httpx.AsyncClient | None = None,
) -> tuple[AccessToken | None, dict[str, Any] | None]:
    explicit = _read_explicit_token()
    if explicit:
        verified = await verifier.verify_token(explicit)
        if verified is None:
            raise RuntimeError("The configured MCP access token is invalid or expired")
        return verified, None

    credentials = _load_stored_credentials()
    if not credentials:
        return None, None

    expires_at = credentials.get("expires_at")
    needs_refresh = isinstance(expires_at, (int, float)) and expires_at <= (
        time.time() + REFRESH_LEEWAY_SECONDS
    )
    verified = None if needs_refresh else await verifier.verify_token(credentials["access_token"])

    if verified is None and credentials.get("refresh_token"):
        try:
            credentials = await _refresh_credentials(credentials, http_client=http_client)
            verified = await verifier.verify_token(credentials["access_token"])
        except Exception as exc:
            raise RuntimeError("MCP access token expired and automatic refresh failed; run traceiq-mcp login") from exc

    if verified is None:
        raise RuntimeError("The configured MCP access token is invalid or expired")
    return verified, credentials


async def _refresh_loop(
    state: _StdioTokenState,
    credentials: dict[str, Any],
    verifier: MCPTokenVerifier,
) -> None:
    current_creds = credentials
    while current_creds.get("refresh_token"):
        expires_at = (
            state.current.expires_at
            if state.current and state.current.expires_at
            else current_creds.get("expires_at")
        )
        wait_seconds = (
            max(5.0, float(expires_at) - time.time() - REFRESH_LEEWAY_SECONDS)
            if isinstance(expires_at, (int, float))
            else 300.0
        )
        await asyncio.sleep(wait_seconds)
        try:
            current_creds = await _refresh_credentials(current_creds)
            verified = await verifier.verify_token(current_creds["access_token"])
            if verified is not None:
                state.current = verified
        except Exception as exc:
            logger.warning("Failed to refresh stdio MCP access token in background: %s", exc)


async def _serve() -> None:
    verifier = MCPTokenVerifier.from_settings()
    local_token, credentials = await _resolve_access_token(verifier)
    token_state = _StdioTokenState(current=local_token)

    token_handle = _stdio_access_token.set(local_token)
    getter_handle = _stdio_token_getter.set(token_state.get)
    refresh_task: asyncio.Task[None] | None = None
    if credentials and credentials.get("refresh_token"):
        refresh_task = asyncio.create_task(_refresh_loop(token_state, credentials, verifier))
    try:
        await create_mcp_server().run_stdio_async()
    finally:
        if refresh_task is not None:
            refresh_task.cancel()
            await asyncio.gather(refresh_task, return_exceptions=True)
        _stdio_token_getter.reset(getter_handle)
        _stdio_access_token.reset(token_handle)


async def _start_loopback_callback_server(
    expected_state: str,
) -> tuple[asyncio.AbstractServer, int, asyncio.Future[str]]:
    future: asyncio.Future[str] = asyncio.get_running_loop().create_future()

    async def handle(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            request_line = await reader.readline()
            while await reader.readline() not in (b"\r\n", b"\n", b""):
                pass
            parts = request_line.decode("ascii", errors="replace").split(" ")
            target = parts[1] if len(parts) > 1 else "/"
            params = parse_qs(urlparse(target).query)
            returned_state = params.get("state", [None])[0]
            if returned_state != expected_state:
                status_line = b"HTTP/1.1 400 Bad Request\r\n"
                body = b"TraceIQ authorization state mismatch. You can close this window."
            elif params.get("error"):
                status_line = b"HTTP/1.1 200 OK\r\n"
                body = b"TraceIQ authorization was denied. You can close this window."
                if not future.done():
                    future.set_exception(RuntimeError("Authorization was denied"))
            else:
                code = params.get("code", [None])[0]
                if not code:
                    status_line = b"HTTP/1.1 400 Bad Request\r\n"
                    body = b"TraceIQ authorization response was missing a code."
                else:
                    status_line = b"HTTP/1.1 200 OK\r\n"
                    body = b"TraceIQ authorization completed. You can close this window."
                    if not future.done():
                        future.set_result(code)

            writer.write(status_line)
            writer.write(b"Content-Type: text/plain; charset=utf-8\r\n")
            writer.write(b"Connection: close\r\n\r\n")
            writer.write(body)
            await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()

    server = await asyncio.start_server(handle, "127.0.0.1", 0)
    port = server.sockets[0].getsockname()[1]
    return server, port, future


async def _login(
    *,
    http_client: httpx.AsyncClient | None = None,
    open_browser: bool = True,
    callback_timeout: float = CALLBACK_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    issuer = os.getenv("MCP_OAUTH_ISSUER") or os.getenv("PUBLIC_BACKEND_URL")
    resource = os.getenv("MCP_RESOURCE_URL")
    if not issuer or not resource:
        raise RuntimeError("Set MCP_OAUTH_ISSUER and MCP_RESOURCE_URL before login")
    issuer = issuer.rstrip("/")

    state = secrets.token_urlsafe(24)
    server, callback_port, code_future = await _start_loopback_callback_server(state)
    redirect_uri = f"http://127.0.0.1:{callback_port}/callback"

    async def _run_exchange(client: httpx.AsyncClient) -> dict[str, Any]:
        registration = await client.post(
            f"{issuer}/register",
            json={
                "client_name": "TraceIQ local MCP",
                "redirect_uris": [redirect_uri],
                "response_types": ["code"],
                "grant_types": ["authorization_code", "refresh_token"],
                "token_endpoint_auth_method": "none",
                "scope": "read write admin external",
            },
        )
        registration.raise_for_status()
        client_data = registration.json()
        client_id = client_data["client_id"]

        verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        authorize_params = {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": state,
            "scope": "read write admin external",
            "resource": resource,
        }
        authorize_url = f"{issuer}/authorize?{urlencode(authorize_params)}"

        print("Open this URL in your browser to approve TraceIQ MCP access:", file=sys.stderr)
        print(authorize_url, file=sys.stderr)
        if open_browser:
            webbrowser.open(authorize_url)

        code = await asyncio.wait_for(code_future, timeout=callback_timeout)
        token_response = await client.post(
            f"{issuer}/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
                "client_id": client_id,
                "code_verifier": verifier,
                "resource": resource,
            },
        )
        token_response.raise_for_status()
        tokens = token_response.json()
        expires_in = tokens.get("expires_in")
        credentials: dict[str, Any] = {
            "version": CREDENTIAL_SCHEMA_VERSION,
            "client_id": client_id,
            "access_token": tokens["access_token"],
            "refresh_token": tokens.get("refresh_token", ""),
            "issuer": issuer,
            "resource": resource,
            "scope": tokens.get("scope", "read write admin external"),
        }
        if isinstance(expires_in, (int, float)):
            credentials["expires_at"] = int(time.time()) + int(expires_in)
        _store_credentials(credentials)
        return credentials

    async with server:
        if http_client is not None:
            credentials = await _run_exchange(http_client)
        else:
            async with httpx.AsyncClient(timeout=10.0) as client:
                credentials = await _run_exchange(client)

    print("TraceIQ MCP login completed.", file=sys.stderr)
    return credentials


async def _logout(*, http_client: httpx.AsyncClient | None = None) -> None:
    try:
        credentials = _load_stored_credentials()
    except Exception:
        credentials = None

    if credentials and credentials.get("issuer") and credentials.get("client_id"):
        issuer = str(credentials["issuer"]).rstrip("/")
        client_id = str(credentials["client_id"])
        token = credentials.get("refresh_token") or credentials.get("access_token")
        hint = "refresh_token" if credentials.get("refresh_token") else "access_token"
        if token:
            data = {
                "token": str(token),
                "token_type_hint": hint,
                "client_id": client_id,
                "client_secret": str(credentials.get("client_secret") or ""),
            }
            try:
                if http_client is not None:
                    await http_client.post(f"{issuer}/revoke", data=data)
                else:
                    async with httpx.AsyncClient(timeout=5.0) as client:
                        await client.post(f"{issuer}/revoke", data=data)
            except Exception as exc:
                logger.warning("Remote OAuth token revocation failed; clearing local credentials: %s", exc)

    _clear_credentials()


def main() -> None:
    parser = argparse.ArgumentParser(prog="traceiq-mcp")
    subcommands = parser.add_subparsers(dest="command")
    subcommands.add_parser("login")
    subcommands.add_parser("logout")
    subcommands.add_parser("status")
    args = parser.parse_args()

    if args.command == "login":
        asyncio.run(_login())
    elif args.command == "logout":
        asyncio.run(_logout())
        print("TraceIQ MCP credentials removed.", file=sys.stderr)
    elif args.command == "status":
        try:
            credentials = _load_stored_credentials()
        except Exception as exc:
            print(f"TraceIQ MCP login: invalid ({exc})", file=sys.stderr)
            raise SystemExit(1) from exc
        if not credentials:
            print("TraceIQ MCP login: not configured", file=sys.stderr)
        else:
            issuer = credentials.get("issuer", "unknown")
            expires_at = credentials.get("expires_at")
            expired = isinstance(expires_at, (int, float)) and expires_at <= time.time()
            state_label = "expired (refreshable)" if expired and credentials.get("refresh_token") else "configured"
            print(f"TraceIQ MCP login: {state_label} ({issuer})", file=sys.stderr)
    else:
        asyncio.run(_serve())


if __name__ == "__main__":
    main()
