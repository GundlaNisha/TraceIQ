"""Tiered health endpoints.

- Liveness (public): minimal ``{"status": "alive"}`` with no dependency
  checks and no internal detail, safe for container/LB probes.
- Readiness (public): binary ``ready`` / ``not_ready`` based only on the
  critical dependencies (database, and Redis when Celery is not eager).
  Service names, versions, and errors are never exposed publicly.
- Comprehensive (authenticated): full per-service breakdown for operators.
  Values are coarse status strings only (``healthy`` / ``unhealthy`` /
  ``configured`` / ``not_configured`` / ``eager`` / ``degraded``) — no URLs,
  hosts, credentials, bucket names, provider models, or error text.
"""

import asyncio
import logging
import time
from collections.abc import Iterable
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.config import settings
from app.core.deps import get_current_user
from app.db.session import get_db
from app.integrations.storage.object_storage import check_object_storage_health
from app.modules.auth.models.user import User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/health", tags=["health"])

_START_TIME = time.time()

_CHECK_TIMEOUT_SECONDS = 2.0
_NO_STORE = {"Cache-Control": "no-store"}


async def _database_status(db: AsyncSession) -> str:
    if not settings.database_url:
        return "not_configured"
    try:
        await asyncio.wait_for(
            db.execute(text("SELECT 1")), timeout=_CHECK_TIMEOUT_SECONDS
        )
        return "healthy"
    except Exception as exc:
        logger.warning("Health database probe failed (%s).", type(exc).__name__)
        return "unhealthy"


async def _redis_status() -> str:
    if not settings.redis_url:
        return "not_configured"
    try:
        reachable = await asyncio.wait_for(
            cache.ping(), timeout=_CHECK_TIMEOUT_SECONDS
        )
    except Exception as exc:
        logger.warning("Health redis probe failed (%s).", type(exc).__name__)
        return "unhealthy"
    return "healthy" if reachable else "unhealthy"


def _celery_status(redis_status: str) -> str:
    if settings.is_celery_eager:
        return "eager"
    return "healthy" if redis_status == "healthy" else "unhealthy"


def _ai_status() -> str:
    try:
        from app.ai.providers.multi_provider import ai_router

        providers = ai_router.get_status()["providers"]
    except Exception as exc:
        logger.warning("Health AI probe failed (%s).", type(exc).__name__)
        return "unhealthy"
    if not any(p["configured"] for p in providers.values()):
        return "not_configured"
    return "healthy" if any(p["healthy"] for p in providers.values()) else "degraded"


async def _frontend_status() -> str:
    """Probe the operator-configured frontend URL (never user input)."""
    if not settings.frontend_url:
        return "not_configured"
    parsed = urlparse(settings.frontend_url)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.netloc
        or parsed.username
        or parsed.password
    ):
        return "unhealthy"
    try:
        async with httpx.AsyncClient(
            timeout=_CHECK_TIMEOUT_SECONDS, follow_redirects=False
        ) as client:
            response = await client.get(
                f"{settings.frontend_url.rstrip('/')}/api/health"
            )
        return "healthy" if response.status_code == status.HTTP_200_OK else "unhealthy"
    except Exception as exc:
        logger.warning("Health frontend probe failed (%s).", type(exc).__name__)
        return "unhealthy"


def _configured_status(values: Iterable[str]) -> str:
    present = [bool(v and v.strip()) for v in values]
    if all(present):
        return "configured"
    if not any(present):
        return "not_configured"
    return "unhealthy"


async def check_readiness(db: AsyncSession) -> bool:
    """Critical-dependency readiness shared by the public probe endpoints."""
    database, redis = await asyncio.gather(_database_status(db), _redis_status())
    if database != "healthy":
        return False
    return settings.is_celery_eager or redis == "healthy"


@router.get("", summary="Comprehensive Service Health Check")
async def health_check(
    _current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    """Authenticated operator view of every service this deployment uses.

    Only coarse status strings are returned. External SaaS integrations
    (Clerk, GitHub, Jira) are reported as ``configured`` rather than live
    pinged, avoiding third-party calls, credential use, and latency here.
    """
    database, redis, object_storage, frontend = await asyncio.gather(
        _database_status(db),
        _redis_status(),
        check_object_storage_health(),
        _frontend_status(),
    )
    services_status: dict[str, str] = {
        "backend": "healthy",
        "frontend": frontend,
        "database": database,
        "redis": redis,
        "celery": _celery_status(redis),
        "object_storage": object_storage,
        "ai": _ai_status(),
        "clerk": _configured_status(
            (settings.clerk_jwks_url, settings.clerk_jwt_issuer)
        ),
        "github": _configured_status(
            (
                settings.github_app_id,
                settings.github_private_key,
                settings.github_webhook_secret,
            )
        ),
        "jira": _configured_status(
            (
                settings.jira_oauth_client_id,
                settings.jira_oauth_client_secret,
                settings.jira_oauth_redirect_uri,
            )
        ),
    }

    critical_failed = database != "healthy" or (
        not settings.is_celery_eager and redis != "healthy"
    )
    optional_failed = any(
        services_status[name] in {"unhealthy", "degraded"}
        for name in ("frontend", "object_storage", "ai", "clerk", "github", "jira")
    )

    if critical_failed:
        overall, status_code = "unhealthy", status.HTTP_503_SERVICE_UNAVAILABLE
    elif optional_failed:
        overall, status_code = "degraded", status.HTTP_200_OK
    else:
        overall, status_code = "healthy", status.HTTP_200_OK

    response_payload = {
        "status": overall,
        "version": "1.0.0",
        "uptime_seconds": int(time.time() - _START_TIME),
        "timestamp": datetime.now(UTC).isoformat(),
        "services": services_status,
    }

    return JSONResponse(
        content=response_payload, status_code=status_code, headers=_NO_STORE
    )


@router.get("/liveness", summary="Quick Liveness Probe")
async def liveness_probe() -> dict[str, str]:
    """Lightweight probe for Kubernetes/ECS liveness checks."""
    return {"status": "alive"}


@router.get("/readiness", summary="Public Readiness Probe")
async def readiness_probe(
    db: AsyncSession = Depends(get_db),
) -> Any:
    """Binary readiness for load balancers — reveals no internal detail."""
    ready = await check_readiness(db)
    return JSONResponse(
        content={"status": "ready" if ready else "not_ready"},
        status_code=status.HTTP_200_OK
        if ready
        else status.HTTP_503_SERVICE_UNAVAILABLE,
        headers=_NO_STORE,
    )


@router.get("/ai", summary="AI Multi-Provider Status and Telemetry")
async def ai_provider_status(
    _current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Check AI provider availability, cooldown status, and routing telemetry."""
    from app.ai.providers.multi_provider import ai_router

    return ai_router.get_status()


@router.get("/metrics", summary="Authenticated Operator Metrics Snapshot")
async def operator_metrics(
    _current_user: User = Depends(get_current_user),
) -> Any:
    """Bounded operational metrics (HTTP, worker tasks, webhooks, rate limits, DB pool)."""
    from app.core.metrics import metrics

    return JSONResponse(content=metrics.snapshot(), headers=_NO_STORE)
