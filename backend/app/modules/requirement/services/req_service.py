import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.impact.models.impact import AnalysisJob, ImpactResult
from app.modules.pr.models.draft import PRDraft
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement, RequirementVersion
from app.modules.workspace.models.workspace import WorkspaceRole


from datetime import datetime


async def create_requirement(
    db: AsyncSession,
    user_id: str,
    repository_id: uuid.UUID,
    title: str,
    text: str,
    workspace_id: uuid.UUID | None = None,
    jira_issue_key: str | None = None,
    jira_issue_id: str | None = None,
    jira_issue_url: str | None = None,
    jira_status: str | None = None,
    jira_priority: str | None = None,
    jira_issue_type: str | None = None,
    jira_synced_at: datetime | None = None,
) -> Requirement:
    req = Requirement(
        user_id=user_id,
        repository_id=repository_id,
        title=title,
        text=text,
        version_number=1,
        workspace_id=workspace_id,
        jira_issue_key=jira_issue_key,
        jira_issue_id=jira_issue_id,
        jira_issue_url=jira_issue_url,
        jira_status=jira_status,
        jira_priority=jira_priority,
        jira_issue_type=jira_issue_type,
        jira_synced_at=jira_synced_at,
    )
    db.add(req)
    await db.flush()  # get ID before inserting version

    v1 = RequirementVersion(
        requirement_id=req.id, version_number=1, title=title, text=text
    )
    from app.modules.audit.models.audit import AuditLog

    audit = AuditLog(
        user_id=str(user_id),
        action="requirement.create",
        resource_type="requirement",
        resource_id=str(req.id),
    )
    db.add(v1)
    db.add(audit)
    await db.commit()
    await db.refresh(req)

    from app.modules.impact.services.analysis_service import enqueue_requirement_impact_analysis

    await enqueue_requirement_impact_analysis(db, str(user_id), req.id, repository_id)
    return req


async def create_requirement_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    repository_id: uuid.UUID,
    title: str,
    text: str,
) -> Requirement:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    repository = await db.get(Repository, repository_id)
    if repository is None or repository.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")
    return await create_requirement(
        db,
        actor.user_id,
        repository_id,
        title,
        text,
        workspace_id=actor.workspace_id,
    )


async def update_requirement_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    requirement_id: uuid.UUID,
    title: str,
    text: str,
) -> Requirement:
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")
    required_role = WorkspaceRole.admin if requirement.project_id else WorkspaceRole.member
    await require_workspace_role(db, actor, actor.workspace_id, required_role)
    return await update_requirement(db, requirement, title, text)


async def delete_requirement_for_actor(
    db: AsyncSession,
    actor: ActorContext,
    requirement_id: uuid.UUID,
) -> None:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
    requirement = await db.get(Requirement, requirement_id)
    if requirement is None or requirement.workspace_id != actor.workspace_id:
        raise PermissionError("Requirement is outside the authorized workspace")

    analysis_ids = select(AnalysisJob.id).where(AnalysisJob.requirement_id == requirement_id)
    await db.execute(delete(ImpactResult).where(ImpactResult.job_id.in_(analysis_ids)))
    await db.execute(delete(AnalysisJob).where(AnalysisJob.requirement_id == requirement_id))
    await db.execute(delete(PRDraft).where(PRDraft.requirement_id == requirement_id))
    await db.execute(delete(RequirementVersion).where(RequirementVersion.requirement_id == requirement_id))
    await db.delete(requirement)
    await db.commit()


async def update_requirement(
    db: AsyncSession, req: Requirement, title: str, text: str
) -> Requirement:
    # NEVER update the existing RequirementVersion — always insert a new one
    req.title = title
    req.text = text
    req.version_number += 1

    new_version = RequirementVersion(
        requirement_id=req.id, version_number=req.version_number, title=title, text=text
    )
    from app.modules.audit.models.audit import AuditLog

    audit = AuditLog(
        user_id=str(req.user_id),
        action="requirement.update",
        resource_type="requirement",
        resource_id=str(req.id),
    )
    db.add(new_version)
    db.add(audit)
    await db.commit()
    await db.refresh(req)

    from app.modules.impact.services.analysis_service import enqueue_requirement_impact_analysis

    await enqueue_requirement_impact_analysis(db, str(req.user_id), req.id, req.repository_id)
    return req
