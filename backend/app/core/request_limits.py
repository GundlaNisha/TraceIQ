from collections.abc import Awaitable, Callable
from typing import Any

from starlette.responses import JSONResponse

MAX_PROJECT_DOCUMENT_REQUEST_BYTES = 10 * 1_048_576 + 65_536


class ProjectDocumentUploadLimitMiddleware:
    """Bound multipart upload bodies before Starlette spools file parts to disk."""

    def __init__(
        self,
        app: Callable[..., Awaitable[Any]],
        max_bytes: int,
        allowed_origins: list[str],
    ):
        self.app = app
        self.max_bytes = max_bytes
        self.allowed_origins = set(allowed_origins)

    async def __call__(
        self,
        scope: dict[str, Any],
        receive: Callable[..., Awaitable[Any]],
        send: Callable[..., Awaitable[Any]],
    ) -> None:
        path = scope.get("path", "")
        if (
            scope.get("type") != "http"
            or scope.get("method") != "POST"
            or not path.startswith("/api/v1/workspaces/")
            or "/projects/" not in path
            or not path.endswith("/documents")
        ):
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length:
            try:
                if int(content_length) > self.max_bytes:
                    await self._reject(scope, receive, send, headers)
                    return
            except ValueError:
                await self._reject(scope, receive, send, headers)
                return

        total_bytes = 0
        exceeded = False

        async def bounded_receive() -> dict[str, Any]:
            nonlocal total_bytes, exceeded
            if exceeded:
                return {"type": "http.disconnect"}
            message = await receive()
            if message.get("type") == "http.request":
                total_bytes += len(message.get("body", b""))
                if total_bytes > self.max_bytes:
                    exceeded = True
                    return {"type": "http.disconnect"}
            return message

        async def bounded_send(message: dict[str, Any]) -> None:
            if not exceeded:
                await send(message)

        try:
            await self.app(scope, bounded_receive, bounded_send)
        except Exception:
            if not exceeded:
                raise
        if exceeded:
            await self._reject(scope, receive, send, headers)

    async def _reject(
        self,
        scope: dict[str, Any],
        receive: Callable[..., Awaitable[Any]],
        send: Callable[..., Awaitable[Any]],
        headers: dict[bytes, bytes],
    ) -> None:
        response_headers = {"X-Content-Type-Options": "nosniff"}
        origin = headers.get(b"origin", b"").decode("latin1")
        if origin in self.allowed_origins:
            response_headers["Access-Control-Allow-Origin"] = origin
            response_headers["Vary"] = "Origin"
        response = JSONResponse(
            {"detail": "Source document upload exceeds the 10 MiB batch limit"},
            status_code=413,
            headers=response_headers,
        )
        await response(scope, receive, send)
