import uuid
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.impact.models.impact import AnalysisJob, ImpactResult
from app.modules.repository.models.repo import Repository
from app.modules.review.models.rev_models import PRReview
from app.modules.workspace.models.workspace import WorkspaceRole

MCP_JOB_TTL_SECONDS = 86400


async def register_mcp_job(
    job_id: str,
    *,
    workspace_id: UUID,
    kind: str,
    target_id: str,
    user_id: str,
) -> None:
    """Record workspace ownership metadata for Celery-backed MCP jobs."""
    await cache.set(
        f"mcp:job:{job_id}",
        {
            "job_id": job_id,
            "workspace_id": str(workspace_id),
            "kind": kind,
            "target_id": target_id,
            "user_id": user_id,
        },
        ttl=MCP_JOB_TTL_SECONDS,
    )


async def get_workspace_job_status(
    db: AsyncSession,
    actor: ActorContext,
    job_id: str,
    job_kind: str | None = None,
) -> dict[str, Any]:
    """Return workspace-verified status for AnalysisJob, PRReview, or Celery repo jobs."""
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)

    parsed_uuid: UUID | None = None
    try:
        parsed_uuid = uuid.UUID(job_id)
    except ValueError:
        parsed_uuid = None

    if parsed_uuid is not None and job_kind in (None, "impact_analysis"):
        row = (
            await db.execute(
                select(AnalysisJob, Repository.workspace_id)
                .join(Repository, AnalysisJob.repository_id == Repository.id)
                .where(AnalysisJob.id == parsed_uuid)
            )
        ).first()
        if row is not None:
            job, workspace_id = row
            if workspace_id != actor.workspace_id:
                raise PermissionError("Job is outside the authorized workspace")
            impact = (
                await db.execute(
                    select(ImpactResult).where(ImpactResult.job_id == job.id)
                )
            ).scalar_one_or_none()
            impacted_raw = impact.impacted_files if impact else None
            if isinstance(impacted_raw, dict):
                impacted_list = impacted_raw.get("impacted_files") or []
                impacted_count = len(impacted_list) if isinstance(impacted_list, list) else len(impacted_raw)
            elif isinstance(impacted_raw, list):
                impacted_count = len(impacted_raw)
            else:
                impacted_count = 0
            return {
                "job_id": str(job.id),
                "job_kind": "impact_analysis",
                "status": job.status.value,
                "progress": job.progress,
                "repository_id": str(job.repository_id),
                "requirement_id": str(job.requirement_id),
                "has_result": impact is not None,
                "impacted_count": impacted_count,
                "created_at": job.created_at.isoformat(),
            }

    if parsed_uuid is not None and job_kind in (None, "pr_review"):
        row = (
            await db.execute(
                select(PRReview, Repository.workspace_id)
                .join(Repository, PRReview.repository_id == Repository.id)
                .where(PRReview.id == parsed_uuid)
            )
        ).first()
        if row is not None:
            review, workspace_id = row
            if workspace_id != actor.workspace_id:
                raise PermissionError("Job is outside the authorized workspace")
            return {
                "job_id": str(review.id),
                "job_kind": "pr_review",
                "status": review.status,
                "repository_id": str(review.repository_id),
                "requirement_id": str(review.requirement_id) if review.requirement_id else None,
                "pr_number": review.pr_number,
                "summary": review.summary,
                "created_at": review.created_at.isoformat(),
            }

    job_meta = await cache.get(f"mcp:job:{job_id}")
    if isinstance(job_meta, dict):
        if job_meta.get("workspace_id") != str(actor.workspace_id):
            raise PermissionError("Job is outside the authorized workspace")
        kind = str(job_meta.get("kind", ""))
        if job_kind and kind != job_kind:
            raise LookupError("Job not found in this workspace")
        celery_state = "UNKNOWN"
        try:
            from app.workers.celery_app import celery_app

            celery_state = str(celery_app.AsyncResult(job_id).state)
        except Exception:
            celery_state = "UNKNOWN"

        payload: dict[str, Any] = {
            "job_id": job_id,
            "job_kind": kind,
            "target_id": job_meta.get("target_id"),
            "celery_state": celery_state,
        }
        target_id = job_meta.get("target_id")
        if kind in {"repo_sync", "repo_reindex"} and isinstance(target_id, str):
            repo = await db.get(Repository, uuid.UUID(target_id))
            if repo is None or repo.workspace_id != actor.workspace_id:
                raise PermissionError("Job is outside the authorized workspace")
            payload["sync_status"] = repo.sync_status.value
            payload["status"] = repo.sync_status.value
        else:
            payload["status"] = celery_state.lower()
        return payload

    raise LookupError("Job not found in this workspace")
