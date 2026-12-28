import asyncio
import logging
import time
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.metrics import metrics
from app.core.observability import (
    bind_context,
    configure_logging,
    init_optional_telemetry,
    validate_or_mint_request_id,
)
from app.core.rate_limit import check_rate_limit
from app.db.migrate import run_migrations_with_retry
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
from app.modules.health.routes.health import check_readiness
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

configure_logging()
settings.validate_api_production_config()
mcp_server = create_mcp_server() if settings.mcp_server_enabled else None


def _run_migrations(*, required: bool = False) -> None:
    try:
        run_migrations_with_retry(max_attempts=3 if required else 1)
    except Exception as e:
        logger.warning("Alembic auto-migration failed (%s).", type(e).__name__)
        if required:
            raise


from app.core.cache import cache


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_optional_telemetry()
    if settings.database_url and settings.should_run_migrations_on_startup:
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
    allow_headers=["Accept", "Authorization", "Content-Type", "X-Workspace-Id", "X-Request-ID"],
    expose_headers=["X-Request-ID", "X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
)
app.add_middleware(
    ProjectDocumentUploadLimitMiddleware,
    max_bytes=MAX_PROJECT_DOCUMENT_REQUEST_BYTES,
    allowed_origins=cors_origins,
)


def _cors_headers_for(request: Request) -> dict[str, str]:
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") in cors_origins:
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Accept, Authorization, Content-Type, X-Workspace-Id, X-Request-ID",
            "Access-Control-Expose-Headers": "X-Request-ID, X-RateLimit-Limit, X-RateLimit-Remaining, Retry-After",
        }
    return {}


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    from app.core.observability import sanitize_identifier

    request_id = validate_or_mint_request_id(request.headers.get("X-Request-ID"))
    safe_ws_id = sanitize_identifier(request.headers.get("X-Workspace-Id"))
    started = time.perf_counter()

    with bind_context(request_id=request_id, workspace_id=safe_ws_id):
        rl = await check_rate_limit(request)
        if rl is not None and not rl["allowed"]:
            headers = {
                "Retry-After": str(rl["retry_after"]),
                "X-RateLimit-Limit": str(rl["limit"]),
                "X-RateLimit-Remaining": "0",
                **_cors_headers_for(request),
            }
            response = JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Please retry shortly."},
                headers=headers,
            )
        else:
            response = await call_next(request)
            if rl is not None:
                response.headers.setdefault("X-RateLimit-Limit", str(rl["limit"]))
                response.headers.setdefault(
                    "X-RateLimit-Remaining", str(rl["remaining"])
                )

        duration_ms = (time.perf_counter() - started) * 1000.0
        metrics.record_http(
            request.method, request.url.path, response.status_code, duration_ms
        )

    response.headers["X-Request-ID"] = request_id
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
    headers = _cors_headers_for(request)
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
async def health(db: AsyncSession = Depends(get_db)) -> Any:
    """Public binary readiness probe (full breakdown: GET /api/v1/health)."""
    ready = await check_readiness(db)
    return JSONResponse(
        content={"status": "ready" if ready else "not_ready"},
        status_code=status.HTTP_200_OK
        if ready
        else status.HTTP_503_SERVICE_UNAVAILABLE,
        headers={"Cache-Control": "no-store"},
    )


@app.api_route("/api/machines/host/sync", methods=["GET", "POST", "OPTIONS"])
async def machines_host_sync():
    return {"status": "ok", "synced": True}
