"""Dead-letter persistence and transient retry helpers for Celery workers."""

from __future__ import annotations

import logging
import re
from typing import Any

import httpx
from sqlalchemy.exc import OperationalError

logger = logging.getLogger(__name__)

# Transient infrastructure exceptions safe to retry automatically with backoff.
TRANSIENT_WORKER_EXCEPTIONS: tuple[type[BaseException], ...] = (
    OperationalError,
    TimeoutError,
    ConnectionError,
    httpx.TimeoutException,
    httpx.TransportError,
)

_SENSITIVE_KEY_PARTS = (
    "secret",
    "token",
    "password",
    "passwd",
    "authorization",
    "api_key",
    "apikey",
    "private_key",
    "diff",
    "body",
    "payload",
    "content",
    "credential",
)

_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"x-access-token:[^@\s/]+@", re.IGNORECASE),
    re.compile(r"://[^:/@\s]*:[^@\s/]+@"),
    re.compile(r"Bearer\s+[A-Za-z0-9._\-]+", re.IGNORECASE),
    re.compile(r"\b(?:ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]+\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\b(?:sk|nvapi|gsk|whsec)[_-][A-Za-z0-9_\-]{12,}\b"),
    re.compile(r"(?i)(password|token|secret|api_key)=([^&\s]+)"),
)


def scrub_sensitive_text(value: str | None, *, max_length: int = 1000) -> str | None:
    """Remove likely credentials/tokens and bound string length before logging or storage."""
    if value is None:
        return None
    cleaned = str(value)
    for pattern in _SECRET_PATTERNS:
        if "password|token|secret|api_key" in pattern.pattern:
            cleaned = pattern.sub(r"\1=[REDACTED]", cleaned)
        elif pattern.pattern.startswith("x-access-token"):
            cleaned = pattern.sub("x-access-token:[REDACTED]@", cleaned)
        elif pattern.pattern.startswith("://"):
            cleaned = pattern.sub("://[REDACTED]@", cleaned)
        else:
            cleaned = pattern.sub("[REDACTED]", cleaned)
    if len(cleaned) > max_length:
        return cleaned[: max_length - 3] + "..."
    return cleaned


def sanitize_task_args(
    args: tuple[Any, ...] | list[Any] | None = None,
    kwargs: dict[str, Any] | None = None,
    *,
    max_length: int = 512,
) -> str:
    """Produce a safe, bounded argument summary with zero secrets or large blobs."""
    parts: list[str] = []
    for item in args or ():
        if isinstance(item, (int, float, bool)) or item is None:
            parts.append(repr(item))
        elif isinstance(item, str) and len(item) <= 80:
            parts.append(scrub_sensitive_text(item, max_length=80) or "")
        else:
            parts.append(f"<{type(item).__name__}>")

    for key, val in (kwargs or {}).items():
        if any(part in key.lower() for part in _SENSITIVE_KEY_PARTS):
            parts.append(f"{key}=[REDACTED]")
        elif isinstance(val, (int, float, bool)) or val is None:
            parts.append(f"{key}={val!r}")
        elif isinstance(val, str) and len(val) <= 80:
            parts.append(f"{key}={scrub_sensitive_text(val, max_length=80)}")
        else:
            parts.append(f"{key}=<{type(val).__name__}>")

    summary = ", ".join(parts)
    if len(summary) > max_length:
        return summary[: max_length - 3] + "..."
    return summary


def resolve_task_queue(task_name: str, task_routes: dict[str, dict[str, str]], default: str) -> str:
    route = task_routes.get(task_name)
    if isinstance(route, dict) and route.get("queue"):
        return route["queue"]
    if task_name.startswith("app.workers.agent_tasks."):
        return "ai_reviews"
    return default


async def record_failed_task(
    *,
    task_id: str,
    task_name: str,
    queue: str,
    error_class: str,
    error_message: str | None = None,
    args_summary: str | None = None,
    retries: int = 0,
    correlation_id: str | None = None,
) -> None:
    """Best-effort dead-letter persistence. Never raises."""
    try:
        from app.core.infra_models import FailedTask
        from app.db.session import get_worker_session

        async with get_worker_session() as session:
            session.add(
                FailedTask(
                    task_id=str(task_id)[:128],
                    task_name=str(task_name)[:255],
                    queue=str(queue)[:64],
                    correlation_id=str(correlation_id)[:128] if correlation_id else None,
                    args_summary=scrub_sensitive_text(args_summary, max_length=512),
                    error_class=str(error_class)[:128],
                    error_message=scrub_sensitive_text(error_message, max_length=1000),
                    retries=max(0, int(retries)),
                    status="dead",
                )
            )
            await session.commit()
    except Exception as exc:
        logger.warning(
            "Failed to persist dead-letter task %s (%s): %s",
            task_name,
            task_id,
            type(exc).__name__,
        )
