import asyncio
import logging
import time
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from alembic.config import Config
from alembic import command
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.request_limits import (
    MAX_PROJECT_DOCUMENT_REQUEST_BYTES,
    ProjectDocumentUploadLimitMiddleware,
)
from app.db.session import get_db
from app.mcp.auth.routes import router as mcp_oauth_router
from app.mcp.server import create_mcp_http_app, create_mcp_server
from app.modules.auth.routes.auth import router as auth_router
from app.modules.auth.routes.webhook import router as webhook_router
from app.modules.dashboard.routes.dashboard import router as dashboard_router
from app.modules.github.routes.callback import router as github_callback_router
from app.modules.github.routes.checks import router as github_checks_router
from app.modules.github.routes.prs import router as github_prs_router
from app.modules.github.routes.webhook import router as github_webhook_router
from app.modules.health.routes.health import router as health_router
from app.modules.impact.routes.analysis import router as analysis_router
from app.modules.agent.routes.agent_router import router as agent_router
from app.modules.jira.routes.jira import router as jira_router
from app.modules.repository.routes.repo import router as repo_router
from app.modules.requirement.routes.req import router as req_router
from app.modules.retrieval.routes.search import router as search_router
from app.modules.review.routes.pr_review import router as pr_review_router
from app.modules.traceability.routes.traceability import router as traceability_router
from app.modules.usage.routes.usage import router as usage_router
from app.modules.workspace.routes.workspace import router as workspace_router
from app.modules.project.routes import router as project_router

logger = logging.getLogger(__name__)

_START_TIME = time.time()
settings.validate_api_production_config()
mcp_server = create_mcp_server() if settings.mcp_server_enabled else None


def _run_migrations(*, required: bool = False) -> None:
    try:
        alembic_cfg = Config("alembic.ini")
        command.upgrade(alembic_cfg, "head")
        logger.info("Alembic database migrations applied successfully.")
    except Exception as e:
        logger.warning("Alembic auto-migration failed (%s).", type(e).__name__)
        if required:
            raise


from app.core.cache import cache


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.database_url:
        if mcp_server is not None or is_production:
            # Production services must not accept traffic against an outdated schema.
            # The migration runner uses a PostgreSQL advisory lock across replicas.
            await asyncio.to_thread(_run_migrations, required=True)
        else:
            asyncio.create_task(asyncio.to_thread(_run_migrations))
    try:
        if mcp_server is None:
            yield
        else:
            async with mcp_server.session_manager.run():
                yield
    finally:
        await cache.close()


is_production = settings.environment.lower() == "production"
app = FastAPI(
    title="TraceIQ API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
)

raw_allowed = (
    settings.allowed_origins
    if isinstance(settings.allowed_origins, list)
    else [s.strip() for s in settings.allowed_origins.split(",") if s.strip()]
    if settings.allowed_origins
    else []
)
cors_origins = list(
    dict.fromkeys(
        (
            ["http://localhost:3000", "http://127.0.0.1:3000"]
            if not is_production
            else []
        )
        + ([settings.frontend_url.rstrip("/")] if settings.frontend_url else [])
        + [origin.rstrip("/") for origin in raw_allowed]
    )
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Authorization", "Content-Type", "X-Workspace-Id"],
)
app.add_middleware(
    ProjectDocumentUploadLimitMiddleware,
    max_bytes=MAX_PROJECT_DOCUMENT_REQUEST_BYTES,
    allowed_origins=cors_origins,
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
    )
    if is_production:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    if request.url.path.startswith(
        ("/api/", "/mcp", "/oauth/", "/.well-known/")
    ) or request.url.path in {"/authorize", "/register", "/token", "/revoke"}:
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Ensure unhandled 500 exceptions still return CORS headers so browsers receive clear JSON errors."""
    logger.error(
        "Unhandled exception on %s %s (%s)",
        request.method,
        request.url.path,
        type(exc).__name__,
    )
    origin = request.headers.get("origin")
    headers: dict[str, str] = {}
    if origin and (origin.rstrip("/") in cors_origins):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Methods"] = (
            "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        )
        headers["Access-Control-Allow-Headers"] = (
            "Accept, Authorization, Content-Type, X-Workspace-Id"
        )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
        headers=headers,
    )


# Routers
app.include_router(auth_router)
app.include_router(health_router)
app.include_router(webhook_router)
app.include_router(repo_router)
app.include_router(search_router)
app.include_router(req_router)
app.include_router(analysis_router)
app.include_router(pr_review_router)
app.include_router(traceability_router)
app.include_router(usage_router)
app.include_router(dashboard_router)
app.include_router(github_callback_router)
app.include_router(github_webhook_router)
app.include_router(github_prs_router)
app.include_router(github_checks_router)
app.include_router(workspace_router)
app.include_router(project_router)
app.include_router(jira_router)
app.include_router(agent_router)
app.include_router(mcp_oauth_router)


@app.get("/.well-known/oauth-protected-resource")
async def mcp_protected_resource_metadata() -> dict[str, Any]:
    if not settings.mcp_server_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return {
        "resource": settings.mcp_resource_url,
        "authorization_servers": [settings.mcp_oauth_issuer.rstrip("/")],
        "scopes_supported": ["read", "write", "admin", "external"],
        "bearer_methods_supported": ["header"],
    }


if mcp_server is not None:
    app.mount("/", create_mcp_http_app(mcp_server))


@app.get("/", summary="TraceIQ Root API Index", tags=["general"])
async def root() -> dict[str, Any]:
    return {
        "name": "TraceIQ API",
        "version": "1.0.0",
        "status": "operational",
    }


@app.get("/health", summary="Service Health Check", tags=["health"])
async def health(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    services: dict[str, str] = {}
    is_healthy = True

    # 1. Database Connectivity Probe
    if settings.database_url:
        try:
            await db.execute(text("SELECT 1"))
            services["database"] = "healthy"
        except Exception:
            services["database"] = "unhealthy"
            is_healthy = False
    else:
        services["database"] = "not_configured"

    # 2. Redis Connection Probe
    if settings.use_celery and not settings.is_celery_eager and settings.redis_url:
        try:
            import redis.asyncio as aioredis

            r = aioredis.from_url(settings.redis_url, socket_timeout=2.0)
            await r.ping()
            await r.aclose()
            services["redis"] = "healthy"
        except Exception:
            services["redis"] = "unhealthy"
            if not getattr(settings, "celery_always_eager", False):
                is_healthy = False
    else:
        services["redis"] = "not_used"

    uptime_seconds = int(time.time() - _START_TIME)

    return {
        "status": "healthy" if is_healthy else "degraded",
        "version": "1.0.0",
        "uptime_seconds": uptime_seconds,
        "timestamp": datetime.now(UTC).isoformat(),
        "services": services,
        "celery": {
            "always_eager": getattr(settings, "is_celery_eager", False),
        },
    }


@app.api_route("/api/machines/host/sync", methods=["GET", "POST", "OPTIONS"])
async def machines_host_sync():
    return {"status": "ok", "synced": True}
