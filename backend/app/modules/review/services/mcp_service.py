from typing import Any
from uuid import UUID

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.audit.models.audit import AuditLog
from app.modules.github.models.installation import GithubInstallation
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.review.models.rev_models import PRReview, PRReviewFinding
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_pr_reviews(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    result = await db.execute(
        select(PRReview, Repository.name)
        .join(Repository, PRReview.repository_id == Repository.id)
        .where(Repository.workspace_id == actor.workspace_id)
        .order_by(desc(PRReview.created_at), PRReview.id)
        .limit(limit)
        .offset(offset)
    )
    return {
        "items": [
            {
                "id": str(review.id),
                "repository_id": str(review.repository_id),
                "repository_name": repository_name,
                "requirement_id": str(review.requirement_id) if review.requirement_id else None,
                "pr_number": review.pr_number,
                "pr_title": review.pr_title,
                "pr_url": review.pr_html_url,
                "status": review.status,
                "summary": review.summary,
                "code_suggestions_count": len(getattr(review, "code_suggestions", None) or []),
                "created_at": review.created_at.isoformat(),
            }
            for review, repository_name in result.all()
        ],
        "limit": limit,
        "offset": offset,
    }


async def get_workspace_pr_review_detail(
    db: AsyncSession,
    actor: ActorContext,
    *,
    review_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    row = (
        await db.execute(
            select(PRReview, Repository)
            .join(Repository, PRReview.repository_id == Repository.id)
            .where(PRReview.id == review_id)
        )
    ).first()
    if row is None or row[1].workspace_id != actor.workspace_id:
        raise PermissionError("PR review is outside the authorized workspace")

    review, repo = row
    findings = (
        await db.execute(
            select(PRReviewFinding)
            .where(PRReviewFinding.pr_review_id == review.id)
            .order_by(PRReviewFinding.created_at.asc())
        )
    ).scalars().all()
    return {
        "id": str(review.id),
        "repository_id": str(repo.id),
        "repository_name": repo.name,
        "requirement_id": str(review.requirement_id) if review.requirement_id else None,
        "pr_number": review.pr_number,
        "pr_title": review.pr_title,
        "pr_url": review.pr_html_url,
        "status": review.status,
        "summary": review.summary,
        "code_suggestions": review.code_suggestions or [],
        "findings": [
            {
                "id": str(f.id),
                "severity": f.severity,
                "category": f.category,
                "file_path": f.file_path,
                "line_number": f.line_number,
                "message": f.message,
                "suggestion": f.suggestion,
            }
            for f in findings
        ],
        "created_at": review.created_at.isoformat(),
    }


async def trigger_workspace_pr_review(
    db: AsyncSession,
    actor: ActorContext,
    *,
    repository_id: UUID,
    pr_number: int,
    requirement_id: UUID | None = None,
    pr_title: str | None = None,
    pr_html_url: str | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")

    if requirement_id is not None:
        req = await db.get(Requirement, requirement_id)
        if req is None or req.workspace_id != actor.workspace_id:
            raise PermissionError("Requirement is outside the authorized workspace")

    resolved_url = pr_html_url or f"{repo.repo_url.rstrip('/')}/pull/{pr_number}"
    resolved_title = (pr_title or f"Pull Request #{pr_number}").strip()[:512]
    pr_review = PRReview(
        user_id=actor.user_id,
        repository_id=repo.id,
        pr_number=pr_number,
        pr_title=resolved_title,
        pr_html_url=resolved_url,
        requirement_id=requirement_id,
        status="queued",
    )
    db.add(pr_review)
    await db.flush()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.pr_review.create",
            resource_type="pr_review",
            resource_id=str(pr_review.id),
        )
    )
    await db.commit()
    await db.refresh(pr_review)

    from app.workers.pr_review import run_pr_review

    run_pr_review.delay(str(pr_review.id))
    return {
        "job_id": str(pr_review.id),
        "job_kind": "pr_review",
        "repository_id": str(repo.id),
        "pr_number": pr_review.pr_number,
        "status": pr_review.status,
    }


async def post_workspace_pr_review_to_github(
    db: AsyncSession,
    actor: ActorContext,
    *,
    review_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    row = (
        await db.execute(
            select(PRReview, Repository)
            .join(Repository, PRReview.repository_id == Repository.id)
            .where(PRReview.id == review_id)
        )
    ).first()
    if row is None:
        raise PermissionError("PR review is outside the authorized workspace")
    pr_review, repo = row
    if repo.workspace_id != actor.workspace_id:
        raise PermissionError("PR review is outside the authorized workspace")
    if pr_review.status != "completed":
        raise ValueError("PR review must be completed before commenting on GitHub")

    from app.modules.github.services.auth import (
        get_installation_id_for_repo,
        get_installation_token,
    )
    from app.workers.pr_review import _extract_full_name, _post_pr_review_to_github

    repo_full_name = _extract_full_name(repo)
    token = None
    if repo.github_installation_id:
        try:
            token = get_installation_token(repo.github_installation_id)
        except Exception:
            token = None
    if not token and repo_full_name:
        inst_id = get_installation_id_for_repo(repo_full_name)
        if inst_id:
            token = get_installation_token(inst_id)
            repo.github_installation_id = inst_id
    if not token:
        inst = (
            await db.execute(
                select(GithubInstallation).where(GithubInstallation.user_id == actor.user_id)
            )
        ).scalar_one_or_none()
        if inst:
            token = get_installation_token(inst.installation_id)
    if not token or not repo_full_name:
        raise RuntimeError("No active GitHub App installation found for this repository")

    findings = (
        await db.execute(
            select(PRReviewFinding).where(PRReviewFinding.pr_review_id == pr_review.id)
        )
    ).scalars().all()
    await _post_pr_review_to_github(
        repo_full_name=repo_full_name,
        pr_number=pr_review.pr_number,
        token=token,
        summary=pr_review.summary or "PR review completed.",
        findings=findings,
        code_suggestions=pr_review.code_suggestions or [],
    )
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.pr_review.github_comment",
            resource_type="pr_review",
            resource_id=str(pr_review.id),
        )
    )
    await db.commit()
    return {
        "success": True,
        "review_id": str(pr_review.id),
        "pr_number": pr_review.pr_number,
    }
