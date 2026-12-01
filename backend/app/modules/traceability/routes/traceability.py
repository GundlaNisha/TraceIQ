import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import desc, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cached
from app.core.deps import get_active_workspace_id, get_current_user
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.impact.models.impact import AnalysisJob, ImpactResult
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.project.models import ProjectRequirementRepository
from app.modules.review.models.rev_models import PRReview, PRReviewFinding
from app.modules.workspace.models.workspace import WorkspaceMember
from app.modules.traceability.schemas.traceability import (
    TraceabilityAnalysisItem,
    TraceabilityFindingSummary,
    TraceabilityMatrixResponse,
    TraceabilityReviewItem,
    TraceabilityRow,
    TraceabilitySummary,
)

router = APIRouter(prefix="/api/v1/traceability", tags=["traceability"])


async def require_traceability_access(
    request: Request,
    repository_id: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    workspace_id = get_active_workspace_id(request)
    if workspace_id:
        member = await db.scalar(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if member is None:
            raise ForbiddenError("Not a member of this workspace")
    if not repository_id:
        return
    try:
        repo_uuid = uuid.UUID(repository_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid repository ID") from exc
    repository = await db.get(Repository, repo_uuid)
    if repository is None:
        raise NotFoundError("Repository not found")
    if workspace_id and repository.workspace_id != workspace_id:
        raise ForbiddenError("Repository does not belong to this workspace")
    if repository.user_id == current_user.id:
        return
    if repository.workspace_id:
        member = await db.scalar(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == repository.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if member is not None:
            return
    raise ForbiddenError("Not authorized to view this repository")


def _traceability_cache_key(*args, **kwargs) -> str:
    request = kwargs.get("request")
    repository_id = kwargs.get("repository_id")
    current_user = kwargs.get("current_user")
    workspace_id = get_active_workspace_id(request)
    if workspace_id:
        return f"ws:{workspace_id}:traceability:v2:{repository_id or 'all'}"
    return f"user:{current_user.id}:traceability:v2:{repository_id or 'all'}"


@router.get(
    "",
    response_model=TraceabilityMatrixResponse,
    dependencies=[Depends(require_traceability_access)],
)
@cached(ttl=3, key_builder=_traceability_cache_key)
async def get_traceability_matrix(
    request: Request,
    repository_id: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the comprehensive Traceability Matrix linking Requirements,
    Impact Analyses, PR Reviews, and Compliance Verification.
    """
    target_ws = get_active_workspace_id(request)
    repository_uuid: uuid.UUID | None = None

    if target_ws:
        member = await db.scalar(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == target_ws,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if member is None:
            raise ForbiddenError("Not a member of this workspace")

    if repository_id:
        try:
            repository_uuid = uuid.UUID(repository_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=400, detail="Invalid repository ID"
            ) from exc
        repository = await db.get(Repository, repository_uuid)
        if repository is None:
            raise NotFoundError("Repository not found")
        if target_ws and repository.workspace_id != target_ws:
            raise ForbiddenError("Repository does not belong to this workspace")
        if repository.user_id != current_user.id:
            if not repository.workspace_id:
                raise ForbiddenError("Not authorized to view this repository")
            member = await db.scalar(
                select(WorkspaceMember.id).where(
                    WorkspaceMember.workspace_id == repository.workspace_id,
                    WorkspaceMember.user_id == current_user.id,
                )
            )
            if member is None:
                raise ForbiddenError("Not authorized to view this repository")

    # Load requirements first. Project-level requirements can map to multiple
    # repositories, so the matrix needs one row for every requirement/repository pair.
    req_stmt = select(Requirement)

    if target_ws:
        req_stmt = req_stmt.where(Requirement.workspace_id == target_ws)
    elif repository_uuid:
        req_stmt = req_stmt.where(
            (Requirement.repository_id == repository_uuid)
            | Requirement.id.in_(
                select(ProjectRequirementRepository.requirement_id).where(
                    ProjectRequirementRepository.repository_id == repository_uuid
                )
            )
        )
    else:
        user_ws_subq = select(WorkspaceMember.workspace_id).where(
            WorkspaceMember.user_id == current_user.id
        )
        req_stmt = req_stmt.where(
            (Requirement.user_id == current_user.id)
            | (Requirement.workspace_id.in_(user_ws_subq))
        )

    if repository_uuid and target_ws:
        req_stmt = req_stmt.where(
            (Requirement.repository_id == repository_uuid)
            | Requirement.id.in_(
                select(ProjectRequirementRepository.requirement_id).where(
                    ProjectRequirementRepository.repository_id == repository_uuid
                )
            )
        )
    req_stmt = req_stmt.order_by(desc(Requirement.updated_at), desc(Requirement.id))
    req_res = await db.execute(req_stmt)
    requirements = req_res.scalars().all()

    requirement_ids = [requirement.id for requirement in requirements]
    requirement_repo_map: dict[uuid.UUID, list[tuple[uuid.UUID, str]]] = {}
    direct_repository_ids = {requirement.repository_id for requirement in requirements}

    if requirement_ids:
        mapping_stmt = (
            select(
                ProjectRequirementRepository.requirement_id,
                Repository.id,
                Repository.name,
            )
            .join(
                Repository, Repository.id == ProjectRequirementRepository.repository_id
            )
            .where(ProjectRequirementRepository.requirement_id.in_(requirement_ids))
        )
        if target_ws:
            mapping_stmt = mapping_stmt.where(Repository.workspace_id == target_ws)
        if repository_uuid:
            mapping_stmt = mapping_stmt.where(Repository.id == repository_uuid)
        mapping_stmt = mapping_stmt.order_by(
            Repository.name, ProjectRequirementRepository.repository_id
        )
        mapping_result = await db.execute(mapping_stmt)
        for req_id, repo_id, repo_name in mapping_result.all():
            requirement_repo_map.setdefault(req_id, []).append((repo_id, repo_name))

    direct_repo_stmt = select(Repository.id, Repository.name).where(
        Repository.id.in_(direct_repository_ids or {uuid.UUID(int=0)})
    )
    if target_ws:
        direct_repo_stmt = direct_repo_stmt.where(Repository.workspace_id == target_ws)
    if repository_uuid:
        direct_repo_stmt = direct_repo_stmt.where(Repository.id == repository_uuid)
    direct_repo_result = await db.execute(direct_repo_stmt)
    direct_repo_names = {repo_id: name for repo_id, name in direct_repo_result.all()}

    requirement_rows: list[tuple[Requirement, uuid.UUID, str]] = []
    for requirement in requirements:
        mapped_repositories = requirement_repo_map.get(requirement.id, [])
        if requirement.project_id and mapped_repositories:
            requirement_rows.extend(
                (requirement, repo_id, repo_name)
                for repo_id, repo_name in mapped_repositories
            )
            continue
        repository_name = direct_repo_names.get(requirement.repository_id)
        if repository_name:
            requirement_rows.append(
                (requirement, requirement.repository_id, repository_name)
            )

    items: list[TraceabilityRow] = []

    row_pairs = list(
        {
            (requirement.id, repository_id)
            for requirement, repository_id, _ in requirement_rows
        }
    )
    analyses_by_pair: dict[
        tuple[uuid.UUID, uuid.UUID], tuple[AnalysisJob, ImpactResult | None]
    ] = {}
    reviews_by_pair: dict[tuple[uuid.UUID, uuid.UUID], list[PRReview]] = {}
    findings_by_review: dict[uuid.UUID, list[PRReviewFinding]] = {}

    if row_pairs:
        analysis_result = await db.execute(
            select(AnalysisJob, ImpactResult)
            .outerjoin(ImpactResult, AnalysisJob.id == ImpactResult.job_id)
            .where(
                tuple_(AnalysisJob.requirement_id, AnalysisJob.repository_id).in_(
                    row_pairs
                )
            )
            .order_by(desc(AnalysisJob.created_at), desc(AnalysisJob.id))
        )
        for job, impact in analysis_result.all():
            analyses_by_pair.setdefault(
                (job.requirement_id, job.repository_id), (job, impact)
            )

        review_result = await db.execute(
            select(PRReview)
            .where(
                tuple_(PRReview.requirement_id, PRReview.repository_id).in_(row_pairs)
            )
            .order_by(desc(PRReview.created_at), desc(PRReview.id))
        )
        all_reviews = review_result.scalars().all()
        for review in all_reviews:
            reviews_by_pair.setdefault(
                (review.requirement_id, review.repository_id), []
            ).append(review)

        if all_reviews:
            finding_result = await db.execute(
                select(PRReviewFinding).where(
                    PRReviewFinding.pr_review_id.in_(
                        [review.id for review in all_reviews]
                    )
                )
            )
            for finding in finding_result.scalars().all():
                findings_by_review.setdefault(finding.pr_review_id, []).append(finding)

    verified_count = 0
    gaps_count = 0
    in_progress_count = 0
    pending_count = 0
    failed_count = 0

    for req, row_repository_id, repo_name in requirement_rows:
        analysis_row = analyses_by_pair.get((req.id, row_repository_id))

        latest_analysis = None
        if analysis_row and analysis_row[0]:
            job, impact = analysis_row
            impacted_files_count = 0
            high_risk_count = 0
            if impact and isinstance(impact.impacted_files, dict):
                files = impact.impacted_files.get("impacted_files", [])
                files = (
                    [file for file in files if isinstance(file, dict)]
                    if isinstance(files, list)
                    else []
                )
                impacted_files_count = len(files)
                high_risk_count = sum(
                    1
                    for file in files
                    if isinstance(file.get("confidence"), (int, float))
                    and file["confidence"] >= 0.6
                )

            latest_analysis = TraceabilityAnalysisItem(
                id=job.id,
                status=job.status,
                impacted_files_count=impacted_files_count,
                high_risk_count=high_risk_count,
                created_at=job.created_at,
            )

        reviews = reviews_by_pair.get((req.id, row_repository_id), [])

        review_items: list[TraceabilityReviewItem] = []
        has_running_review = False
        has_completed_review = False
        has_failed_review = False
        total_high = 0
        total_medium = 0
        total_low = 0
        total_req_gaps = 0

        latest_reviews_by_pr: dict[int, PRReview] = {}
        for review in reviews:
            latest_reviews_by_pr.setdefault(review.pr_number, review)

        latest_review_ids = {review.id for review in latest_reviews_by_pr.values()}
        for r in reviews:
            if r.status == "running" or r.status == "queued":
                if r.id in latest_review_ids:
                    has_running_review = True
            elif r.status == "completed":
                if r.id in latest_review_ids:
                    has_completed_review = True
            elif r.status == "failed" and r.id in latest_review_ids:
                has_failed_review = True

            findings = findings_by_review.get(r.id, [])

            h = sum(1 for f in findings if f.severity == "high")
            m = sum(1 for f in findings if f.severity == "medium")
            low = sum(1 for f in findings if f.severity == "low")
            gaps = sum(1 for f in findings if f.requirement_gap)

            if r.id in latest_review_ids and r.status == "completed":
                total_high += h
                total_medium += m
                total_low += low
                total_req_gaps += gaps

            review_items.append(
                TraceabilityReviewItem(
                    id=r.id,
                    pr_number=r.pr_number,
                    pr_title=r.pr_title or f"PR #{r.pr_number}",
                    pr_html_url=r.pr_html_url or "",
                    status=r.status,
                    summary=r.summary,
                    finding_counts=TraceabilityFindingSummary(
                        high=h,
                        medium=m,
                        low=low,
                        total=len(findings),
                        gaps_count=gaps,
                    ),
                    created_at=r.created_at,
                )
            )

        # Determine compliance status and score
        analysis_active = latest_analysis and latest_analysis.status in {
            "queued",
            "running",
        }
        if has_running_review or analysis_active:
            status = "in_progress"
            score = 0
            in_progress_count += 1
        elif has_failed_review or (
            not has_completed_review
            and latest_analysis
            and latest_analysis.status == "failed"
        ):
            status = "failed"
            score = 0
            failed_count += 1
        elif has_completed_review:
            if total_high == 0 and total_req_gaps == 0:
                status = "verified"
                score = 100 if total_medium == 0 else 90
                verified_count += 1
            else:
                status = "gaps_flagged"
                deduction = (
                    (total_high * 25) + (total_req_gaps * 20) + (total_medium * 5)
                )
                score = max(20, 100 - deduction)
                gaps_count += 1
        else:
            status = "pending_verification"
            score = 0
            pending_count += 1

        items.append(
            TraceabilityRow(
                requirement_id=req.id,
                title=req.title,
                version_number=req.version_number,
                text=req.text,
                repository_id=row_repository_id,
                repository_name=repo_name,
                updated_at=req.updated_at,
                compliance_status=status,
                compliance_score=score,
                latest_analysis=latest_analysis,
                reviews=review_items,
            )
        )

    total_reqs = len(items)
    overall_coverage = (
        round(((verified_count + gaps_count) / total_reqs) * 100)
        if total_reqs > 0
        else 0
    )

    summary = TraceabilitySummary(
        total_requirements=total_reqs,
        verified_count=verified_count,
        gaps_count=gaps_count,
        in_progress_count=in_progress_count,
        pending_count=pending_count,
        failed_count=failed_count,
        overall_coverage_pct=overall_coverage,
    )

    return TraceabilityMatrixResponse(summary=summary, items=items)
