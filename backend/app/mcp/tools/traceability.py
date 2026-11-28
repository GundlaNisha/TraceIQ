import uuid
from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context, require_scopes
from app.mcp.policy.approval import issue_approval_challenge, verify_and_audit_approval
from app.mcp.policy.workspace import require_workspace_role
from app.modules.mcp.services.job_service import get_workspace_job_status as lookup_job_status
from app.modules.traceability.services.mcp_service import (
    delete_impact_analysis_for_actor,
    list_workspace_traceability as list_traceability,
    trigger_impact_analysis_for_actor,
)
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_traceability(
    workspace_id: str,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    if not 1 <= limit <= 100 or offset < 0:
        raise ValueError("limit must be 1-100 and offset must be non-negative")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
        return await list_traceability(db, actor, limit, offset)


async def trigger_impact_analysis(
    workspace_id: str,
    requirement_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "write")
    async with AsyncSessionLocal() as db:
        return await trigger_impact_analysis_for_actor(db, actor, uuid.UUID(requirement_id))


async def get_impact_analysis_status(
    workspace_id: str,
    job_id: str,
) -> dict[str, Any]:
    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await lookup_job_status(db, actor, job_id, job_kind="impact_analysis")


async def delete_impact_analysis(
    workspace_id: str,
    job_id: str,
    approval_id: str | None = None,
) -> dict[str, Any]:
    arguments = {"workspace_id": workspace_id, "job_id": job_id}
    actor = get_actor_context(workspace_id)
    require_scopes(actor, "admin")
    if approval_id is None:
        return await issue_approval_challenge(
            actor,
            "delete_impact_analysis",
            arguments,
            f"Delete impact analysis job {job_id} and its stored results.",
        )

    async with AsyncSessionLocal() as db:
        await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.admin)
        await verify_and_audit_approval(
            db, actor, "delete_impact_analysis", arguments, approval_id
        )
        return await delete_impact_analysis_for_actor(db, actor, uuid.UUID(job_id))
