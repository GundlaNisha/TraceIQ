"""Small helpers for enforcing HTTP request resource limits."""

from fastapi import HTTPException, Request, status


async def read_limited_body(request: Request, max_bytes: int) -> bytes:
    """Read a request body without buffering more than its configured limit."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="Request body too large")
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid content length") from exc

    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > max_bytes:
            raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="Request body too large")
        body.extend(chunk)
    return bytes(body)
