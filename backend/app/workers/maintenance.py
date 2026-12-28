"""Periodic maintenance tasks for background job hygiene and recovery."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import update

from app.core.config import settings
from app.db.session import get_worker_session
from app.modules.impact.models.impact import AnalysisJob, JobStatus
from app.modules.repository.models.repo import Repository, SyncStatus
from app.modules.review.models.rev_models import PRReview
from app.workers.celery_app import celery_app
from app.workers.runner import run_async

logger = logging.getLogger(__name__)


def _naive_utc_cutoff(minutes: int) -> datetime:
    """Return a naive UTC timestamp matching TimestampMixin columns."""
    return (datetime.now(UTC) - timedelta(minutes=max(1, minutes))).replace(tzinfo=None)


async def reap_stale_jobs_async(
    *,
    analysis_minutes: int | None = None,
    pr_review_minutes: int | None = None,
    sync_minutes: int | None = None,
) -> dict[str, int]:
    """Recover jobs stuck in non-terminal states after crashes or dropped dispatches."""
    analysis_cutoff = _naive_utc_cutoff(
        analysis_minutes
        if analysis_minutes is not None
        else settings.stale_analysis_job_minutes
    )
    pr_cutoff = _naive_utc_cutoff(
        pr_review_minutes
        if pr_review_minutes is not None
        else settings.stale_pr_review_minutes
    )
    sync_cutoff = _naive_utc_cutoff(
        sync_minutes if sync_minutes is not None else settings.stale_sync_minutes
    )

    counts = {"analysis_jobs": 0, "pr_reviews": 0, "repository_syncs": 0}
    async with get_worker_session() as session:
        res_analysis = await session.execute(
            update(AnalysisJob)
            .where(
                AnalysisJob.status.in_((JobStatus.queued, JobStatus.running)),
                AnalysisJob.updated_at < analysis_cutoff,
            )
            .values(status=JobStatus.failed)
        )
        counts["analysis_jobs"] = int(res_analysis.rowcount or 0)

        res_pr = await session.execute(
            update(PRReview)
            .where(
                PRReview.status.in_(("queued", "running")),
                PRReview.updated_at < pr_cutoff,
            )
            .values(status="failed")
        )
        counts["pr_reviews"] = int(res_pr.rowcount or 0)

        res_sync = await session.execute(
            update(Repository)
            .where(
                Repository.sync_status.in_((SyncStatus.pending, SyncStatus.syncing)),
                Repository.updated_at < sync_cutoff,
            )
            .values(sync_status=SyncStatus.failed)
        )
        counts["repository_syncs"] = int(res_sync.rowcount or 0)

        await session.commit()

    if any(counts.values()):
        logger.warning("Reaped stale jobs: %s", counts)
    return counts


@celery_app.task(name="app.workers.maintenance.reap_stale_jobs")
def reap_stale_jobs() -> dict[str, int]:
    """Celery Beat task to recover stuck jobs."""
    return run_async(reap_stale_jobs_async)
