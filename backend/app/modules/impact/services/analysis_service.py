from __future__ import annotations

import uuid
from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.models.audit import AuditLog
from app.modules.impact.models.impact import AnalysisJob, JobStatus
from app.modules.requirement.models.req import Requirement
from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole
from app.workers.impact_analysis import run_impact_analysis


@dataclass(frozen=True)
class AnalysisSubmission:
    job: AnalysisJob
    created: bool


async def trigger_requirement_analysis(
    db: AsyncSession, user_id: str, requirement_id: uuid.UUID
) -> AnalysisSubmission:
    """Authorize, enqueue, and track impact analysis for a requirement.

    Active jobs are reused so repeated chat turns or retries do not queue duplicate
    work for the same requirement and repository.
    """
    req = await db.scalar(
        select(Requirement)
        .where(Requirement.id == requirement_id)
        .with_for_update()
    )
    if req is None:
        raise HTTPException(status_code=404, detail="Requirement not found")

    if req.user_id != user_id:
        if req.workspace_id is None:
            raise HTTPException(status_code=403, detail="Not authorized to analyze this requirement")
        member = await db.scalar(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == req.workspace_id,
                WorkspaceMember.user_id == user_id,
            )
        )
        if member is None or member.role == WorkspaceRole.viewer:
            raise HTTPException(status_code=403, detail="Not authorized to analyze this requirement")

    active_job = await db.scalar(
        select(AnalysisJob)
        .where(
            AnalysisJob.requirement_id == req.id,
            AnalysisJob.repository_id == req.repository_id,
            AnalysisJob.status.in_((JobStatus.queued, JobStatus.running)),
        )
        .order_by(AnalysisJob.created_at.desc())
        .limit(1)
    )
    if active_job is not None:
        return AnalysisSubmission(job=active_job, created=False)

    job = AnalysisJob(
        user_id=user_id,
        requirement_id=req.id,
        repository_id=req.repository_id,
        status=JobStatus.queued,
    )
    db.add(job)
    await db.flush()
    db.add(
        AuditLog(
            user_id=user_id,
            action="analysis.create",
            resource_type="analysis_job",
            resource_id=str(job.id),
        )
    )
    await db.commit()
    await db.refresh(job)

    try:
        run_impact_analysis.delay(str(job.id))
    except Exception as exc:
        job.status = JobStatus.failed
        await db.commit()
        raise HTTPException(status_code=503, detail="Impact analysis could not be queued") from exc
    return AnalysisSubmission(job=job, created=True)
