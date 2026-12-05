import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.approval import issue_approval_challenge, verify_and_audit_approval
from app.mcp.policy.workspace import require_workspace_role
from app.modules.review.services.mcp_service import (
    get_workspace_pr_review_detail,
    list_workspace_pr_reviews as list_reviews,
    post_workspace_pr_review_to_github,
    trigger_workspace_pr_review,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_pr_reviews(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
        return await list_reviews(db, actor, limit, offset)


async def get_workspace_pr_review(
    workspace_id: str,
    review_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await get_workspace_pr_review_detail(db, actor, review_id=uuid.UUID(review_id))


async def trigger_pr_review(
    workspace_id: str,
    repository_id: str,
    pr_number: int,
    requirement_id: str | None = None,
    pr_title: str | None = None,
    pr_html_url: str | None = None,
) -> dict[str, Any]:
    if pr_number <= 0:
        raise ValueError("pr_number must be positive")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await trigger_workspace_pr_review(
            db,
            actor,
            repository_id=uuid.UUID(repository_id),
            pr_number=pr_number,
            requirement_id=uuid.UUID(requirement_id) if requirement_id else None,
            pr_title=pr_title,
            pr_html_url=pr_html_url,
        )


async def post_pr_review_comment_to_github(
    workspace_id: str,
    review_id: str,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {"workspace_id": workspace_id, "review_id": review_id}
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "external")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "post_pr_review_comment_to_github",
            arguments,
            f"Publish PR review {review_id} findings to GitHub.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
        await verify_and_audit_approval(
            db, actor, "post_pr_review_comment_to_github", arguments, approval_id
        )
        return await post_workspace_pr_review_to_github(
            db, actor, review_id=uuid.UUID(review_id)
        )
