import hashlib
import hmac
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.http import read_limited_body
from app.db.session import get_db
from app.modules.repository.models.repo import Repository
from app.modules.review.models.rev_models import PRReview
from app.workers.pr_review import run_pr_review

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/github", tags=["github"])


def verify_signature(payload_body: bytes, signature_header: str, secret: str) -> bool:
    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected_signature = (
        "sha256=" + hmac.new(secret.encode(), payload_body, hashlib.sha256).hexdigest()
    )

    return hmac.compare_digest(expected_signature, signature_header)


@router.post("/webhook")
async def github_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Listens to GitHub Webhook events (Pull Requests, etc.)
    """
    secret = settings.github_webhook_secret
    if not secret:
        logger.error("GITHUB_WEBHOOK_SECRET is not configured")
        raise HTTPException(
            status_code=500, detail="Server webhook configuration error"
        )

    payload_body = await read_limited_body(request, 2 * 1024 * 1024)
    signature_header = request.headers.get("X-Hub-Signature-256", "")

    if not verify_signature(payload_body, signature_header, secret):
        logger.warning("Invalid webhook signature")
        raise HTTPException(status_code=401, detail="Invalid signature")

    event = request.headers.get("X-GitHub-Event", "")
    try:
        payload = json.loads(payload_body)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid webhook JSON") from exc

    # CI live-update events: acknowledge so GitHub keeps delivering.
    # The frontend polls GET /pull-requests/checks (30s stale) for fresh state.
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
        return {"status": "ok", "ci_conclusion": conclusion}

    if event == "pull_request":
        action = payload.get("action")
        # Process 'opened' or 'synchronize' (new commits pushed to PR)
        if action in ["opened", "synchronize"]:
            pull_request = payload.get("pull_request", {})
            pr_number = pull_request.get("number")
            pr_title = pull_request.get("title", "")
            pr_html_url = pull_request.get("html_url", "")
            pr_body = pull_request.get("body", "") or ""
            head_ref = (pull_request.get("head") or {}).get("ref", "")
            repo_url = payload.get("repository", {}).get("html_url")

            if pr_number and repo_url:
                result = await db.execute(
                    select(Repository).where(Repository.repo_url == repo_url)
                )
                repo = result.scalar_one_or_none()

                if repo:
                    if repo.auto_review_prs is not False:
                        from app.modules.review.services.pr_matcher import resolve_requirement_for_pr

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

                        logger.info(
                            f"Triggering automated AI review for PR #{pr_number} in {repo_url} "
                            f"(requirement: {resolved_req_id}, resolved via: {method})"
                        )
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
                        run_pr_review.delay(str(pr_review.id))

                        try:
                            from app.core.cache import cache
                            await cache.delete_pattern(f"repo:{repo.id}:detail*")
                            if repo.workspace_id:
                                await cache.invalidate_workspace(repo.workspace_id)
                            if repo.user_id:
                                await cache.invalidate_user(repo.user_id, "dashboard")
                        except Exception:
                            pass
                    else:
                        logger.info(
                            f"Auto-review disabled for {repo.name}. Skipping automatic trigger for PR #{pr_number}."
                        )
                else:
                    logger.warning(
                        f"Webhook received for untracked repository: {repo_url}"
                    )

    return {"status": "ok"}
