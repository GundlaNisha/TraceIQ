from celery import Celery
from celery.signals import worker_process_init

# Ensure all SQLAlchemy models are registered in Base.metadata for Celery worker processes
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
    ],
)

celery_conf = {
    # Serialisation
    "task_serializer": "json",
    "result_serializer": "json",
    "accept_content": ["json"],
    # Reliability: acknowledge only after task completes, so Celery re-queues
    # the task if the worker crashes mid-execution.
    "task_acks_late": True,
    # Timeouts: raise SoftTimeLimitExceeded at 10 min, hard-kill at 15 min.
    "task_soft_time_limit": settings.celery_task_soft_time_limit,
    "task_time_limit": settings.celery_task_time_limit,
    # Clean up result metadata after 24 hours to prevent Redis bloat.
    "result_expires": 86400,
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


@worker_process_init.connect
def init_worker(**kwargs):
    # Dispose of the connection pool when a worker process starts.
    # This prevents "SSL connection has been closed unexpectedly" errors
    # when Celery forks the parent process.
    engine.sync_engine.dispose()
