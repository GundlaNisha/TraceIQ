import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.approval import issue_approval_challenge, verify_and_audit_approval
from app.mcp.policy.workspace import require_workspace_role
from app.modules.jira.services.mcp_service import (
    import_workspace_jira_issue,
    post_workspace_jira_comment,
    search_workspace_jira_issues,
    sync_all_workspace_jira_issues,
    sync_workspace_jira_requirement,
    transition_workspace_jira_issue,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def search_jira_issues(
    workspace_id: str,
    query: str = "",
    project_key: str | None = None,
    status: str | None = None,
    limit: int = 25,
    start_at: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or start_at < 0:
        raise ValueError("limit must be 1-100 and start_at must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await search_workspace_jira_issues(
            db,
            actor,
            query=query,
            project_key=project_key,
            status=status,
            limit=limit,
            start_at=start_at,
        )


async def import_jira_issue(
    workspace_id: str,
    repository_id: str,
    issue_key: str,
) -> dict[str, Any]:
    if not issue_key.strip():
        raise ValueError("issue_key is required")

    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await import_workspace_jira_issue(
            db, actor, repository_id=uuid.UUID(repository_id), issue_key=issue_key.strip()
        )


async def sync_jira_requirement(
    workspace_id: str,
    requirement_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await sync_workspace_jira_requirement(
            db, actor, requirement_id=uuid.UUID(requirement_id)
        )


async def transition_jira_issue(
    workspace_id: str,
    requirement_id: str,
    transition_id: str,
    post_comment: bool = False,
    comment_text: str | None = None,
    approval_id: str | None = None,
) -> dict[str, Any]:
    if not transition_id.strip():
        raise ValueError("transition_id is required")

    arguments = {
        "workspace_id": workspace_id,
        "requirement_id": requirement_id,
        "transition_id": transition_id.strip(),
        "post_comment": post_comment,
        "comment_text": comment_text,
    }
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "external")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "transition_jira_issue",
            arguments,
            f"Transition the Jira issue linked to requirement {requirement_id}.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
        await verify_and_audit_approval(
            db, actor, "transition_jira_issue", arguments, approval_id
        )
        return await transition_workspace_jira_issue(
            db,
            actor,
            requirement_id=uuid.UUID(requirement_id),
            transition_id=transition_id.strip(),
            post_comment=post_comment,
            comment_text=comment_text,
        )


async def post_jira_comment(
    workspace_id: str,
    requirement_id: str,
    comment_body: str | None = None,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {
        "workspace_id": workspace_id,
        "requirement_id": requirement_id,
        "comment_body": comment_body,
    }
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "external")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "post_jira_comment",
            arguments,
            f"Post a comment to the Jira issue linked to requirement {requirement_id}.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
        await verify_and_audit_approval(
            db, actor, "post_jira_comment", arguments, approval_id
        )
        return await post_workspace_jira_comment(
            db,
            actor,
            requirement_id=uuid.UUID(requirement_id),
            comment_body=comment_body,
        )


async def sync_all_jira_issues(
    workspace_id: str,
    repository_id: str | None = None,
    force: bool = True,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await sync_all_workspace_jira_issues(
            db,
            actor,
            repository_id=uuid.UUID(repository_id) if repository_id else None,
            force=force,
        )
