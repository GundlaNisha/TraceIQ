import hashlib
import hmac
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.http import read_limited_body
from app.core.metrics import metrics
from app.db.session import get_db
from app.modules.repository.models.repo import Repository, SyncStatus
from app.modules.review.models.rev_models import PRFileDiff, PRReview, PRReviewFinding
from app.modules.webhooks.inbox import (
    claim_webhook_delivery,
    compute_payload_sha256,
    mark_webhook_delivery,
    resolve_delivery_id,
)
from app.workers.pr_review import run_pr_review
from app.workers.repo_sync import sync_repository

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/github", tags=["github"])


def verify_signature(payload_body: bytes, signature_header: str, secret: str) -> bool:
    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected_signature = (
        "sha256=" + hmac.new(secret.encode(), payload_body, hashlib.sha256).hexdigest()
    )

    return hmac.compare_digest(expected_signature, signature_header)


async def _find_tracked_repository(
    db: AsyncSession, repo_payload: dict
) -> Repository | None:
    repo_url = (repo_payload.get("html_url") or "").rstrip("/")
    github_repo_id = repo_payload.get("id")
    filters = []
    if github_repo_id is not None:
        filters.append(Repository.github_repository_id == github_repo_id)
    if repo_url:
        filters.append(Repository.repo_url == repo_url)
    if not filters:
        return None
    result = await db.execute(select(Repository).where(or_(*filters)).limit(1))
    return result.scalar_one_or_none()


async def _invalidate_repo_caches(repo: Repository) -> None:
    try:
        from app.core.cache import cache

        await cache.delete_pattern(f"repo:{repo.id}:detail*")
        if repo.workspace_id:
            await cache.invalidate_workspace(repo.workspace_id)
        if repo.user_id:
            await cache.invalidate_user(repo.user_id, "dashboard")
    except Exception:
        pass


@router.post("/webhook")
async def github_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Listens to GitHub Webhook events (Pull Requests, Push to default branch, CI)."""
    secret = settings.github_webhook_secret
    if not secret:
        logger.error("GITHUB_WEBHOOK_SECRET is not configured")
        raise HTTPException(
            status_code=500, detail="Server webhook configuration error"
        )

    payload_body = await read_limited_body(request, 2 * 1024 * 1024)
    signature_header = request.headers.get("X-Hub-Signature-256", "")

    if not verify_signature(payload_body, signature_header, secret):
        metrics.record_webhook("github", "invalid_signature")
        logger.warning("Invalid webhook signature")
        raise HTTPException(status_code=401, detail="Invalid signature")

    event = request.headers.get("X-GitHub-Event", "")
    try:
        payload = json.loads(payload_body)
    except ValueError as exc:
        metrics.record_webhook("github", "invalid_json")
        raise HTTPException(status_code=400, detail="Invalid webhook JSON") from exc

    payload_hash = compute_payload_sha256(payload_body)
    delivery_id = resolve_delivery_id(
        request.headers.get("X-GitHub-Delivery"), payload_hash
    )
    try:
        claimed = await claim_webhook_delivery(
            db,
            provider="github",
            delivery_id=delivery_id,
            event_type=event,
            payload_sha256=payload_hash,
        )
    except Exception:
        # Never drop valid signed webhooks solely due to inbox table lag/outage.
        await db.rollback()
        claimed = True
    if not claimed:
        metrics.record_webhook("github", "duplicate")
        return {"status": "ok", "action": "duplicate_delivery"}
    metrics.record_webhook("github", "accepted")

    # CI live-update events: acknowledge so GitHub keeps delivering.
    if event in ("check_run", "check_suite", "workflow_run"):
        action = payload.get("action", "")
        repo_name = (payload.get("repository") or {}).get("full_name", "?")
        conclusion = (
            (payload.get("check_run") or {}).get("conclusion")
            or (payload.get("check_suite") or {}).get("conclusion")
            or (payload.get("workflow_run") or {}).get("conclusion")
            or "in_progress"
        )
        logger.info(
            f"CI event {event}/{action} for {repo_name}: conclusion={conclusion}"
        )
        await mark_webhook_delivery(
            db, provider="github", delivery_id=delivery_id, status="processed"
        )
        return {"status": "ok", "ci_conclusion": conclusion}

    if event == "push":
        if payload.get("deleted"):
            await mark_webhook_delivery(
                db, provider="github", delivery_id=delivery_id, status="processed"
            )
            return {"status": "ok", "action": "ignored_branch_delete"}
        repo_payload = payload.get("repository") or {}
        repo = await _find_tracked_repository(db, repo_payload)
        if repo:
            default_branch = (
                repo_payload.get("default_branch") or repo.default_branch or "main"
            )
            if payload.get("ref") == f"refs/heads/{default_branch}":
                if repo.sync_status not in (SyncStatus.syncing, SyncStatus.pending):
                    repo.sync_status = SyncStatus.pending
                    await db.commit()
                    try:
                        sync_repository.delay(str(repo.id), str(repo.user_id))
                    except Exception as exc:
                        repo.sync_status = SyncStatus.failed
                        await db.commit()
                        await mark_webhook_delivery(
                            db,
                            provider="github",
                            delivery_id=delivery_id,
                            status="failed",
                            error_class=type(exc).__name__,
                        )
                        metrics.record_webhook("github", "failed")
                        raise HTTPException(
                            status_code=503, detail="Repository sync could not be queued"
                        ) from exc
                    await _invalidate_repo_caches(repo)
                    await mark_webhook_delivery(
                        db,
                        provider="github",
                        delivery_id=delivery_id,
                        status="processed",
                    )
                    logger.info(
                        f"Triggered autonomous re-index for {repo.name} on push to {default_branch}"
                    )
                    return {
                        "status": "ok",
                        "action": "repo_reindex_queued",
                        "repository_id": str(repo.id),
                    }
                await mark_webhook_delivery(
                    db, provider="github", delivery_id=delivery_id, status="processed"
                )
                return {"status": "ok", "action": "already_syncing"}
        await mark_webhook_delivery(
            db, provider="github", delivery_id=delivery_id, status="processed"
        )
        return {"status": "ok"}

    if event == "pull_request":
        action = payload.get("action")
        if action in ("opened", "reopened", "synchronize"):
            pull_request = payload.get("pull_request") or {}
            pr_number = pull_request.get("number")
            pr_title = pull_request.get("title", "")
            pr_html_url = pull_request.get("html_url", "")
            pr_body = pull_request.get("body", "") or ""
            head_ref = (pull_request.get("head") or {}).get("ref", "")
            repo_payload = payload.get("repository") or {}

            if pr_number and repo_payload:
                repo = await _find_tracked_repository(db, repo_payload)

                if repo:
                    if repo.auto_review_prs is not False:
                        from app.modules.review.services.pr_matcher import (
                            resolve_requirement_for_pr,
                        )

                        matched_req, method = await resolve_requirement_for_pr(
                            db=db,
                            repository=repo,
                            pr_title=pr_title,
                            pr_body=pr_body,
                            head_ref=head_ref,
                            pr_number=pr_number,
                            allow_unmatched_fallbacks=False,
                        )
                        resolved_req_id = matched_req.id if matched_req else None

                        existing_res = await db.execute(
                            select(PRReview)
                            .where(
                                PRReview.repository_id == repo.id,
                                PRReview.pr_number == pr_number,
                            )
                            .order_by(PRReview.created_at.desc())
                            .limit(1)
                        )
                        pr_review = existing_res.scalar_one_or_none()

                        if pr_review and pr_review.status in ("queued", "running"):
                            pr_review.pr_title = pr_title or pr_review.pr_title
                            if resolved_req_id:
                                pr_review.requirement_id = resolved_req_id
                            await db.commit()
                            return {
                                "status": "ok",
                                "action": "review_already_in_progress",
                                "pr_review_id": str(pr_review.id),
                            }

                        if pr_review:
                            await db.execute(
                                delete(PRReviewFinding).where(
                                    PRReviewFinding.pr_review_id == pr_review.id
                                )
                            )
                            await db.execute(
                                delete(PRFileDiff).where(
                                    PRFileDiff.pr_review_id == pr_review.id
                                )
                            )
                            pr_review.pr_title = pr_title or pr_review.pr_title
                            pr_review.pr_html_url = pr_html_url or pr_review.pr_html_url
                            pr_review.requirement_id = resolved_req_id
                            pr_review.status = "queued"
                            pr_review.summary = None
                            pr_review.code_suggestions = []
                        else:
                            pr_review = PRReview(
                                repository_id=repo.id,
                                user_id=repo.user_id,
                                pr_number=pr_number,
                                pr_title=pr_title,
                                pr_html_url=pr_html_url,
                                requirement_id=resolved_req_id,
                                status="queued",
                            )
                            db.add(pr_review)

                        await db.commit()
                        await db.refresh(pr_review)
                        try:
                            run_pr_review.delay(str(pr_review.id))
                        except Exception as exc:
                            pr_review.status = "failed"
                            await db.commit()
                            await mark_webhook_delivery(
                                db,
                                provider="github",
                                delivery_id=delivery_id,
                                status="failed",
                                error_class=type(exc).__name__,
                            )
                            metrics.record_webhook("github", "failed")
                            raise HTTPException(
                                status_code=503, detail="PR review could not be queued"
                            ) from exc
                        await _invalidate_repo_caches(repo)
                        logger.info(
                            f"Triggered automated AI review ({action}) for PR #{pr_number} "
                            f"(requirement: {resolved_req_id}, resolved via: {method})"
                        )
                    else:
                        logger.info(
                            f"Auto-review disabled for {repo.name}. Skipping automatic trigger for PR #{pr_number}."
                        )
                else:
                    logger.warning(
                        f"Webhook received for untracked repository: {repo_payload.get('html_url') or repo_payload.get('full_name')}"
                    )

    await mark_webhook_delivery(
        db, provider="github", delivery_id=delivery_id, status="processed"
    )
    return {"status": "ok"}
