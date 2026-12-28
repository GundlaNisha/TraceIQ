import time

from celery import Celery
from celery.signals import (
    before_task_publish,
    task_failure,
    task_postrun,
    task_prerun,
    task_retry,
    worker_process_init,
)

# Ensure all SQLAlchemy models are registered in Base.metadata for Celery worker processes
import app.core.infra_models  # noqa: F401
import app.modules.audit.models.audit
import app.modules.auth.models.user
import app.modules.github.models.installation
import app.modules.impact.models.impact
import app.modules.indexing.models.index_models
import app.modules.pr.models.draft
import app.modules.repository.models.repo
import app.modules.requirement.models.req
import app.modules.review.models.rev_models  # noqa: F401
import app.modules.workspace.models.workspace  # noqa: F401
import app.modules.agent.models.agent_models  # noqa: F401
from app.core.config import settings
from app.db.session import engine

settings.validate_worker_production_config()

is_eager = settings.is_celery_eager

TASK_ROUTES: dict[str, dict[str, str]] = {
    "app.workers.repo_index.index_repository": {"queue": "indexing"},
    "app.workers.repo_sync.sync_repository": {"queue": "sync"},
    "app.workers.impact_analysis.run_impact_analysis": {"queue": "impact"},
    "app.workers.pr_review.process_pr_review": {"queue": "ai_reviews"},
    "app.workers.agent_tasks.task_run_deep_code_exploration": {"queue": "ai_reviews"},
    "app.workers.agent_tasks.task_run_full_review_suite": {"queue": "ai_reviews"},
    "app.workers.maintenance.reap_stale_jobs": {"queue": "maintenance"},
}

celery_app = Celery(
    "traceiq",
    broker=settings.redis_url if not is_eager else "memory://",
    backend=settings.redis_url if not is_eager else "cache+memory://",
    include=[
        "app.workers.repo_sync",
        "app.workers.repo_index",
        "app.workers.impact_analysis",
        "app.workers.pr_review",
        "app.workers.agent_tasks",
        "app.workers.maintenance",
    ],
)

celery_conf = {
    # Serialisation
    "task_serializer": "json",
    "result_serializer": "json",
    "accept_content": ["json"],
    # Dedicated queues prevent heavy AST indexing from starving fast sync/impact work.
    "task_default_queue": "sync",
    "task_routes": TASK_ROUTES,
    # Reliability: acknowledge only after task completes and re-queue if a worker crashes.
    "task_acks_late": True,
    "task_reject_on_worker_lost": True,
    "worker_prefetch_multiplier": 1,
    # Timeouts: raise SoftTimeLimitExceeded at 10 min, hard-kill at 15 min.
    "task_soft_time_limit": settings.celery_task_soft_time_limit,
    "task_time_limit": settings.celery_task_time_limit,
    # Redis visibility timeout must exceed hard task time limit to prevent redelivery mid-run.
    "broker_transport_options": {
        "visibility_timeout": max(settings.celery_task_time_limit + 300, 1800)
    },
    # Clean up result metadata after 24 hours to prevent Redis bloat.
    "result_expires": 86400,
    # Periodic stale-job recovery for Celery Beat.
    "beat_schedule": {
        "reap-stale-jobs": {
            "task": "app.workers.maintenance.reap_stale_jobs",
            "schedule": max(60, settings.celery_stale_reap_interval_seconds),
        }
    },
    # Timezone
    "timezone": "UTC",
    "enable_utc": True,
    # Eager mode: if True, tasks execute in-process; if False, tasks queue to Celery workers via Redis
    "task_always_eager": is_eager,
}

# Automatically configure SSL when connecting to Upstash / Cloud Redis (rediss://)
if not is_eager and settings.redis_url.startswith("rediss://"):
    import ssl

    celery_conf.update(
        {
            "broker_use_ssl": {"ssl_cert_reqs": ssl.CERT_REQUIRED},
            "redis_backend_use_ssl": {"ssl_cert_reqs": ssl.CERT_REQUIRED},
        }
    )

celery_app.conf.update(**celery_conf)


_TASK_START_TIMES: dict[str, float] = {}
_TASK_CTX_TOKENS: dict[str, list[tuple]] = {}


@worker_process_init.connect
def init_worker(**kwargs):
    # Dispose of the connection pool when a worker process starts.
    # This prevents "SSL connection has been closed unexpectedly" errors
    # when Celery forks the parent process.
    engine.sync_engine.dispose()
    try:
        from app.core.observability import configure_logging, init_optional_telemetry

        configure_logging()
        init_optional_telemetry()
    except Exception:
        pass


@before_task_publish.connect
def propagate_correlation_headers(headers=None, **kwargs):
    """Attach active request_id/trace_id/workspace_id to Celery task headers."""
    if not isinstance(headers, dict):
        return
    try:
        from app.core.observability import current_context

        ctx = current_context()
        for key in ("request_id", "trace_id", "workspace_id"):
            if key in ctx and key not in headers:
                headers[key] = ctx[key]
    except Exception:
        pass


@task_prerun.connect
def on_task_prerun(task_id=None, task=None, **kwargs):
    if not task_id:
        return
    _TASK_START_TIMES[task_id] = time.perf_counter()
    try:
        from app.core.observability import (
            job_id_var,
            request_id_var,
            trace_id_var,
            workspace_id_var,
        )

        request = getattr(task, "request", None)
        headers = getattr(request, "headers", None) or {}
        tokens = [
            (job_id_var, job_id_var.set(str(task_id)[:128])),
        ]
        if headers.get("request_id"):
            tokens.append((request_id_var, request_id_var.set(str(headers["request_id"])[:128])))
        if headers.get("trace_id"):
            tokens.append((trace_id_var, trace_id_var.set(str(headers["trace_id"])[:128])))
        if headers.get("workspace_id"):
            tokens.append((workspace_id_var, workspace_id_var.set(str(headers["workspace_id"])[:128])))
        _TASK_CTX_TOKENS[task_id] = tokens
    except Exception:
        pass


@task_postrun.connect
def on_task_postrun(task_id=None, task=None, state=None, **kwargs):
    try:
        started = _TASK_START_TIMES.pop(task_id, None) if task_id else None
        duration_ms = (time.perf_counter() - started) * 1000.0 if started is not None else None
        task_name = getattr(task, "name", None) or "unknown"
        if state != "RETRY":
            outcome = "succeeded" if state == "SUCCESS" else "failed"
            from app.core.metrics import metrics

            metrics.record_task(task_name, outcome, duration_ms=duration_ms)
    except Exception:
        pass
    finally:
        tokens = _TASK_CTX_TOKENS.pop(task_id, None) if task_id else None
        if tokens:
            for var, token in reversed(tokens):
                try:
                    var.reset(token)
                except Exception:
                    pass


@task_retry.connect
def on_task_retry(request=None, reason=None, sender=None, **kwargs):
    try:
        from app.core.metrics import metrics

        task_name = getattr(sender, "name", None) or "unknown"
        metrics.record_task(task_name, "retried")
    except Exception:
        pass


@task_failure.connect
def record_dead_letter(
    sender=None,
    task_id=None,
    exception=None,
    args=None,
    kwargs=None,
    einfo=None,
    **extra,
):
    """Persist failed tasks into the dead-letter table (best-effort, non-fatal)."""
    if settings.environment.lower() == "test" or is_eager:
        return
    try:
        from app.workers.dlq import (
            record_failed_task,
            resolve_task_queue,
            sanitize_task_args,
        )
        from app.workers.runner import run_async

        task_name = getattr(sender, "name", None) or "unknown"
        request = getattr(sender, "request", None)
        headers = getattr(request, "headers", None) or {}
        retries = int(getattr(request, "retries", 0) or 0)
        queue = resolve_task_queue(task_name, TASK_ROUTES, "sync")
        correlation_id = headers.get("request_id") or headers.get("correlation_id")

        run_async(
            record_failed_task,
            task_id=str(task_id or "unknown"),
            task_name=task_name,
            queue=queue,
            error_class=type(exception).__name__ if exception else "UnknownError",
            error_message=str(exception) if exception else None,
            args_summary=sanitize_task_args(args, kwargs),
            retries=retries,
            correlation_id=str(correlation_id) if correlation_id else None,
        )
    except Exception:
        pass
