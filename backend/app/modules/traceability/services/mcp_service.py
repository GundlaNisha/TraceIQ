from typing import Any
from uuid import UUID

from sqlalchemy import case, delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.audit.models.audit import AuditLog
from app.modules.impact.models.impact import AnalysisJob, ImpactResult, JobStatus
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.review.models.rev_models import PRReview, PRReviewFinding
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_traceability(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    requirement_rows = (
        await db.execute(
            select(Requirement, Repository.name)
            .join(Repository, Requirement.repository_id == Repository.id)
            .where(Requirement.workspace_id == actor.workspace_id)
            .order_by(desc(Requirement.updated_at), Requirement.id)
            .limit(limit)
            .offset(offset)
        )
    ).all()
    requirement_ids = [requirement.id for requirement, _ in requirement_rows]
    if not requirement_ids:
        return {"items": [], "limit": limit, "offset": offset}

    latest_job_rank = func.row_number().over(
        partition_by=AnalysisJob.requirement_id,
        order_by=desc(AnalysisJob.created_at),
    ).label("position")
    latest_jobs = (
        select(
            AnalysisJob.id.label("job_id"),
            AnalysisJob.requirement_id,
            AnalysisJob.status,
            AnalysisJob.created_at,
            latest_job_rank,
        )
        .where(AnalysisJob.requirement_id.in_(requirement_ids))
        .subquery()
    )
    job_rows = (
        await db.execute(select(latest_jobs).where(latest_jobs.c.position == 1))
    ).all()
    jobs_by_requirement = {row.requirement_id: row for row in job_rows}

    job_ids = [row.job_id for row in job_rows]
    impact_by_job: dict[UUID, dict[str, Any]] = {}
    if job_ids:
        impact_rows = (
            await db.execute(
                select(ImpactResult.job_id, ImpactResult.impacted_files).where(
                    ImpactResult.job_id.in_(job_ids)
                )
            )
        ).all()
        impact_by_job = {job_id: impacted_files for job_id, impacted_files in impact_rows}

    latest_review_rank = func.row_number().over(
        partition_by=PRReview.requirement_id,
        order_by=desc(PRReview.created_at),
    ).label("position")
    latest_reviews = (
        select(
            PRReview.id.label("review_id"),
            PRReview.requirement_id,
            PRReview.pr_number,
            PRReview.pr_title,
            PRReview.pr_html_url,
            PRReview.status,
            PRReview.summary,
            PRReview.created_at,
            latest_review_rank,
        )
        .where(PRReview.requirement_id.in_(requirement_ids))
        .subquery()
    )
    review_rows = (
        await db.execute(select(latest_reviews).where(latest_reviews.c.position <= 5))
    ).all()
    review_ids = [row.review_id for row in review_rows]

    finding_counts: dict[UUID, Any] = {}
    if review_ids:
        count_rows = (
            await db.execute(
                select(
                    PRReviewFinding.pr_review_id,
                    func.count(PRReviewFinding.id).label("total"),
                    func.sum(case((PRReviewFinding.severity == "high", 1), else_=0)).label("high"),
                    func.sum(case((PRReviewFinding.severity == "medium", 1), else_=0)).label("medium"),
                    func.sum(case((PRReviewFinding.severity == "low", 1), else_=0)).label("low"),
                    func.sum(case((PRReviewFinding.requirement_gap.is_not(None), 1), else_=0)).label("gaps"),
                )
                .where(PRReviewFinding.pr_review_id.in_(review_ids))
                .group_by(PRReviewFinding.pr_review_id)
            )
        ).all()
        finding_counts = {row.pr_review_id: row for row in count_rows}

    reviews_by_requirement: dict[UUID, list[dict[str, Any]]] = {}
    for review in review_rows:
        counts = finding_counts.get(review.review_id)
        review_item = {
            "id": review.review_id,
            "pr_number": review.pr_number,
            "pr_title": review.pr_title or f"PR #{review.pr_number}",
            "pr_html_url": review.pr_html_url or "",
            "status": review.status,
            "summary": review.summary,
            "finding_counts": {
                "high": int(counts.high or 0) if counts else 0,
                "medium": int(counts.medium or 0) if counts else 0,
                "low": int(counts.low or 0) if counts else 0,
                "total": int(counts.total or 0) if counts else 0,
                "gaps_count": int(counts.gaps or 0) if counts else 0,
            },
            "created_at": review.created_at.isoformat(),
        }
        reviews_by_requirement.setdefault(review.requirement_id, []).append(review_item)

    items = []
    for requirement, repository_name in requirement_rows:
        latest_job = jobs_by_requirement.get(requirement.id)
        latest_analysis = None
        if latest_job is not None:
            impacted = impact_by_job.get(latest_job.job_id) or {}
            files = impacted.get("impacted_files", []) if isinstance(impacted, dict) else []
            latest_analysis = {
                "id": latest_job.job_id,
                "status": getattr(latest_job.status, "value", latest_job.status),
                "impacted_files_count": len(files),
                "high_risk_count": sum(
                    1 for file in files if isinstance(file, dict) and (file.get("confidence") or 0) >= 0.6
                ),
                "created_at": latest_job.created_at.isoformat(),
            }

        reviews = reviews_by_requirement.get(requirement.id, [])
        running_review = any(review["status"] in {"running", "queued"} for review in reviews)
        completed_review = any(review["status"] == "completed" for review in reviews)
        high = sum(review["finding_counts"]["high"] for review in reviews)
        medium = sum(review["finding_counts"]["medium"] for review in reviews)
        gaps = sum(review["finding_counts"]["gaps_count"] for review in reviews)

        if running_review or (latest_analysis and latest_analysis["status"] in {"running", "queued"}):
            compliance_status = "in_progress"
            compliance_score = 60
        elif completed_review and high == 0 and gaps == 0:
            compliance_status = "verified"
            compliance_score = 100 if medium == 0 else 90
        elif completed_review:
            compliance_status = "gaps_flagged"
            compliance_score = max(20, 100 - (high * 25) - (gaps * 20) - (medium * 5))
        else:
            compliance_status = "pending_verification"
            compliance_score = 40 if latest_analysis else 0

        items.append(
            {
                "requirement_id": requirement.id,
                "title": requirement.title,
                "version_number": requirement.version_number,
                "text": requirement.text[:2000],
                "repository_id": requirement.repository_id,
                "repository_name": repository_name,
                "created_at": requirement.created_at.isoformat(),
                "compliance_status": compliance_status,
                "compliance_score": compliance_score,
                "latest_analysis": latest_analysis,
                "reviews": reviews,
            }
        )

    return {"items": items, "limit": limit, "offset": offset}


async def trigger_impact_analysis_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    requirement_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")

    job = AnalysisJob(
        user_id=actor.user_id,
        requirement_id=requirement.id,
        repository_id=requirement.repository_id,
        status=JobStatus.queued,
    )
    db.add(job)
    await db.flush()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.analysis.create",
            resource_type="analysis_job",
            resource_id=str(job.id),
        )
    )
    await db.commit()
    await db.refresh(job)

    from app.workers.impact_analysis import run_impact_analysis

    run_impact_analysis.delay(str(job.id))
    return {
        "job_id": str(job.id),
        "job_kind": "impact_analysis",
        "requirement_id": str(requirement.id),
        "repository_id": str(requirement.repository_id),
        "status": job.status.value,
    }


async def delete_impact_analysis_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    job_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
    row = (
        await db.execute(
            select(AnalysisJob, Repository.workspace_id)
            .join(Repository, AnalysisJob.repository_id == Repository.id)
            .where(AnalysisJob.id == job_id)
        )
    ).first()
    if row is None:
        raise PermissionError("Analysis job is outside the authorized workspace")
    job, repo_workspace_id = row
    if repo_workspace_id != actor.workspace_id:
        raise PermissionError("Analysis job is outside the authorized workspace")

    await db.execute(delete(ImpactResult).where(ImpactResult.job_id == job_id))
    await db.delete(job)
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.analysis.delete",
            resource_type="analysis_job",
            resource_id=str(job_id),
        )
    )
    await db.commit()
    return {"id": str(job_id), "deleted": True}