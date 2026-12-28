"""Redis-backed fixed-window rate limiter with bounded in-memory fallback."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import threading
import time
from typing import Any

from fastapi import Request

from app.core.config import settings
from app.core.metrics import metrics

logger = logging.getLogger(__name__)

_WINDOW_SECONDS = 60
_MAX_LOCAL_KEYS = 4096

_LOCAL_LOCK = threading.Lock()
_LOCAL_BUCKETS: dict[str, tuple[int, int]] = {}  # key -> (count, expires_at_epoch)

# Atomic fixed-window counter: increment and set TTL only on first hit.
_LUA_FIXED_WINDOW = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
"""


def _is_exempt(path: str, method: str) -> bool:
    if method.upper() == "OPTIONS":
        return True
    return path in {
        "/",
        "/health",
        "/api/v1/health/liveness",
        "/api/v1/health/readiness",
        "/docs",
        "/redoc",
        "/openapi.json",
    }


def classify_rate_limit(path: str, method: str) -> tuple[str, int] | None:
    """Return (tier, limit_per_minute) for a request, or None if exempt."""
    if not settings.rate_limit_enabled or _is_exempt(path, method):
        return None
    if path in {
        "/api/v1/github/webhook",
        "/api/v1/jira/webhook",
        "/api/v1/webhooks/clerk",
    }:
        return ("webhook", settings.rate_limit_webhook_per_minute)
    if method.upper() in {"POST", "PUT", "PATCH"} and (
        "/agent/" in path
        or "/impact" in path
        or "/analysis" in path
        or "/analyze" in path
        or "/pr-reviews" in path
        or path.endswith("/sync")
        or path.endswith("/reindex")
    ):
        return ("ai", settings.rate_limit_ai_per_minute)
    if path.startswith(("/api/", "/mcp")):
        return ("api", settings.rate_limit_api_per_minute)
    return None


def _client_hash(request: Request) -> str:
    raw_ip = request.client.host if request.client else "unknown"
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("X-Forwarded-For", "")
        if forwarded:
            # Reverse proxies (Nginx/Render) append the peer IP on the right;
            # reading the rightmost entry prevents client-spoofed left entries.
            parts = [part.strip() for part in forwarded.split(",") if part.strip()]
            if parts:
                raw_ip = parts[-1]
    return hashlib.sha256(raw_ip.encode("utf-8")).hexdigest()[:16]


def _check_local_bucket(key: str, limit: int, now: int) -> tuple[bool, int, int]:
    """Bounded in-memory fallback when Redis is unreachable."""
    expires_at = ((now // _WINDOW_SECONDS) + 1) * _WINDOW_SECONDS
    with _LOCAL_LOCK:
        if len(_LOCAL_BUCKETS) >= _MAX_LOCAL_KEYS:
            expired = [k for k, (_, exp) in _LOCAL_BUCKETS.items() if exp <= now]
            for k in expired:
                _LOCAL_BUCKETS.pop(k, None)
            if len(_LOCAL_BUCKETS) >= _MAX_LOCAL_KEYS:
                _LOCAL_BUCKETS.clear()

        count, current_exp = _LOCAL_BUCKETS.get(key, (0, expires_at))
        if current_exp <= now:
            count = 0
            current_exp = expires_at
        count += 1
        _LOCAL_BUCKETS[key] = (count, current_exp)

    allowed = count <= limit
    remaining = max(0, limit - count)
    return allowed, remaining, max(1, current_exp - now)


def reset_local_buckets() -> None:
    """Clear local fallback buckets (used by unit tests)."""
    with _LOCAL_LOCK:
        _LOCAL_BUCKETS.clear()


async def check_rate_limit(request: Request) -> dict[str, Any] | None:
    """Check rate limit for the incoming request.

    Returns metadata dict with ``allowed``, ``limit``, ``remaining``,
    ``retry_after``, and ``tier``, or ``None`` when the route is exempt.
    """
    classified = classify_rate_limit(request.url.path, request.method)
    if classified is None:
        return None

    tier, limit = classified
    now = int(time.time())
    bucket = now // _WINDOW_SECONDS
    key = f"traceiq:rl:{tier}:{bucket}:{_client_hash(request)}"

    # Use Redis only when not in eager/local test mode with no Redis needed, or fall back cleanly.
    used_fallback = False
    if settings.redis_url and settings.environment.lower() != "test":
        try:
            from app.core.cache import cache

            client = cache._get_client()
            result = await asyncio.wait_for(
                client.eval(_LUA_FIXED_WINDOW, 1, key, str(_WINDOW_SECONDS + 5)),
                timeout=0.5,
            )
            count = int(result[0])
            ttl = int(result[1]) if int(result[1]) > 0 else _WINDOW_SECONDS
            allowed = count <= limit
            remaining = max(0, limit - count)
            retry_after = max(1, ttl)
        except Exception:
            used_fallback = True
            allowed, remaining, retry_after = _check_local_bucket(key, limit, now)
    else:
        allowed, remaining, retry_after = _check_local_bucket(key, limit, now)

    outcome = "limited" if not allowed else ("fallback" if used_fallback else "allowed")
    metrics.record_rate_limit(tier, outcome)
    return {
        "allowed": allowed,
        "tier": tier,
        "limit": limit,
        "remaining": remaining,
        "retry_after": retry_after,
    }
