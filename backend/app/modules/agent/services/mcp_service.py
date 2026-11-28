from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.agent.models.agent_models import (
    AgentActionApproval,
    AgentMessage,
    AgentSession,
)
from app.modules.audit.models.audit import AuditLog
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.workspace.models.workspace import WorkspaceRole


def _utcnow_naive() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


async def list_actor_workspace_sessions(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    result = await db.execute(
        select(AgentSession)
        .where(
            AgentSession.user_id == actor.user_id,
            AgentSession.workspace_id == actor.workspace_id,
        )
        .order_by(desc(AgentSession.updated_at), AgentSession.id)
        .limit(limit)
        .offset(offset)
    )
    sessions = result.scalars().all()
    return {
        "items": [
            {
                "id": str(session.id),
                "title": session.title,
                "status": session.status,
                "current_phase": session.current_phase,
                "repository_id": str(session.repository_id) if session.repository_id else None,
                "requirement_id": str(session.requirement_id) if session.requirement_id else None,
                "updated_at": session.updated_at.isoformat(),
            }
            for session in sessions
        ],
        "limit": limit,
        "offset": offset,
    }


async def create_actor_workspace_session(
    db: AsyncSession,
    actor: ActorContext,
    *,
    title: str | None = None,
    repository_id: UUID | None = None,
    requirement_id: UUID | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    if repository_id is not None:
        repo = await db.get(Repository, repository_id)
        if repo is None or repo.workspace_id != actor.workspace_id:
            raise PermissionError("Repository is outside the authorized workspace")
    if requirement_id is not None:
        req = await db.get(Requirement, requirement_id)
        if req is None or req.workspace_id != actor.workspace_id:
            raise PermissionError("Requirement is outside the authorized workspace")

    resolved_title = (title or "TraceIQ MCP Session").strip()[:255] or "TraceIQ MCP Session"
    session = AgentSession(
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        repository_id=repository_id,
        requirement_id=requirement_id,
        title=resolved_title,
        status="active",
        current_phase="idle",
        context_metadata={},
    )
    db.add(session)
    await db.flush()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.agent.session_create",
            resource_type="agent_session",
            resource_id=str(session.id),
        )
    )
    await db.commit()
    await db.refresh(session)
    return {
        "id": str(session.id),
        "title": session.title,
        "status": session.status,
        "current_phase": session.current_phase,
        "workspace_id": str(session.workspace_id),
    }


async def send_actor_agent_message(
    db: AsyncSession,
    actor: ActorContext,
    *,
    session_id: UUID,
    content: str,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    session = await db.get(AgentSession, session_id)
    if (
        session is None
        or session.workspace_id != actor.workspace_id
        or session.user_id != actor.user_id
    ):
        raise PermissionError("Agent session is outside the authorized context")

    msg = AgentMessage(
        session_id=session.id,
        sender="user",
        content=content.strip(),
        message_type="text",
        artifacts={},
        tool_calls=[],
    )
    session.updated_at = _utcnow_naive()
    db.add(msg)
    await db.flush()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.agent.message",
            resource_type="agent_session",
            resource_id=str(session.id),
        )
    )
    await db.commit()
    return {
        "session_id": str(session.id),
        "message_id": str(msg.id),
        "status": session.status,
        "current_phase": session.current_phase,
    }


async def decide_actor_agent_approval(
    db: AsyncSession,
    actor: ActorContext,
    *,
    session_id: UUID,
    approval_id: UUID,
    action: str,
    user_feedback: str | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    if action not in {"approve", "reject"}:
        raise ValueError("action must be approve or reject")

    session = await db.get(AgentSession, session_id)
    if (
        session is None
        or session.workspace_id != actor.workspace_id
        or session.user_id != actor.user_id
    ):
        raise PermissionError("Agent session is outside the authorized context")

    approval = (
        await db.execute(
            select(AgentActionApproval).where(
                AgentActionApproval.id == approval_id,
                AgentActionApproval.session_id == session.id,
            )
        )
    ).scalar_one_or_none()
    if approval is None:
        raise LookupError("Approval request not found")
    if approval.status != "pending":
        raise ValueError(f"Approval has already been resolved with status: {approval.status}")

    approval.status = "approved" if action == "approve" else "rejected"
    approval.user_feedback = user_feedback
    approval.decided_by = actor.user_id
    approval.decided_at = _utcnow_naive()
    session.updated_at = _utcnow_naive()
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.agent.approval_decision",
            resource_type="agent_approval",
            resource_id=str(approval.id),
        )
    )
    await db.commit()
    return {
        "approval_id": str(approval.id),
        "session_id": str(session.id),
        "status": approval.status,
    }
