from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.jira.services import jira_service
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.workspace.models.workspace import WorkspaceRole


async def _ensure_workspace_jira_integration(db: AsyncSession, actor: ActorContext) -> None:
    integration = await jira_service.get_jira_integration(
        db, actor.user_id, actor.workspace_id
    )
    if integration is None or integration.workspace_id != actor.workspace_id:
        raise PermissionError("No Jira integration is connected to this workspace")


async def search_workspace_jira_issues(
    db: AsyncSession,
    actor: ActorContext,
    *,
    query: str = "",
    project_key: str | None = None,
    status: str | None = None,
    limit: int = 25,
    start_at: int = 0,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    await _ensure_workspace_jira_integration(db, actor)
    res = await jira_service.search_jira_issues(
        db=db,
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        query=query,
        project_key=project_key,
        status=status,
        start_at=start_at,
        max_results=limit,
    )
    return res.model_dump(mode="json")


async def import_workspace_jira_issue(
    db: AsyncSession,
    actor: ActorContext,
    *,
    repository_id: UUID,
    issue_key: str,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")
    await _ensure_workspace_jira_integration(db, actor)

    result = await jira_service.import_jira_issue(
        db=db,
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        repo_id=repository_id,
        issue_key=issue_key.strip(),
    )
    await cache.invalidate_workspace(actor.workspace_id, "requirements")
    await cache.invalidate_workspace(actor.workspace_id, "summary")
    return result.model_dump(mode="json")


async def sync_workspace_jira_requirement(
    db: AsyncSession,
    actor: ActorContext,
    *,
    requirement_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")
    await _ensure_workspace_jira_integration(db, actor)

    result = await jira_service.sync_jira_requirement(
        db=db,
        user_id=actor.user_id,
        requirement_id=requirement_id,
        workspace_id=actor.workspace_id,
    )
    await cache.invalidate_workspace(actor.workspace_id, "jira")
    await cache.invalidate_workspace(actor.workspace_id, "requirements")
    return result.model_dump(mode="json")


async def transition_workspace_jira_issue(
    db: AsyncSession,
    actor: ActorContext,
    *,
    requirement_id: UUID,
    transition_id: str,
    post_comment: bool = False,
    comment_text: str | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")
    await _ensure_workspace_jira_integration(db, actor)

    result = await jira_service.transition_jira_issue(
        db=db,
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        requirement_id=requirement_id,
        transition_id=transition_id,
        post_comment_flag=post_comment,
        comment_text=comment_text,
    )
    await cache.invalidate_workspace(actor.workspace_id, "requirements")
    return result.model_dump(mode="json")


async def post_workspace_jira_comment(
    db: AsyncSession,
    actor: ActorContext,
    *,
    requirement_id: UUID,
    comment_body: str | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")
    await _ensure_workspace_jira_integration(db, actor)

    result = await jira_service.post_jira_comment(
        db=db,
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        requirement_id=requirement_id,
        comment_body=comment_body,
    )
    return result.model_dump(mode="json")


async def sync_all_workspace_jira_issues(
    db: AsyncSession,
    actor: ActorContext,
    *,
    repository_id: UUID | None = None,
    force: bool = True,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    if repository_id is not None:
        repo = await db.get(Repository, repository_id)
        if repo is None or repo.workspace_id != actor.workspace_id:
            raise PermissionError("Repository is outside the authorized workspace")
    await _ensure_workspace_jira_integration(db, actor)

    result = await jira_service.sync_all_jira_requirements(
        db=db,
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        repo_id=repository_id,
        force=force,
    )
    await cache.invalidate_workspace(actor.workspace_id, "jira")
    await cache.invalidate_workspace(actor.workspace_id, "requirements")
    return result.model_dump(mode="json")
