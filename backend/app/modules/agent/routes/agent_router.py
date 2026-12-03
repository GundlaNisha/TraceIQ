from __future__ import annotations

import json
import logging
import re
import uuid
from datetime import UTC, datetime
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.types import Command
from sqlalchemy import delete as sa_delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db.session import get_db
from app.modules.agent.graphs.workflow import agent_graph
from app.modules.agent.models.agent_models import (
    AgentActionApproval,
    AgentMessage,
    AgentSession,
)
from app.modules.agent.schemas.agent_schemas import (
    AgentApprovalDecision,
    AgentApprovalResponse,
    AgentMessageCreate,
    AgentMessageResponse,
    AgentSessionCreate,
    AgentSessionResponse,
    AgentSessionUpdate,
)
from app.modules.agent.services.pr_fetch import (
    extract_pr_numbers,
)
from app.modules.agent.services.repo_resolve import (
    extract_fenced_diff,
    extract_mention_tokens,
    resolve_repository_from_text,
    resolve_requirement_from_text,
)
from app.modules.agent.services.streamer import (
    publish_agent_event,
    subscribe_agent_events,
)
from app.modules.agent.services.title_generator import generate_dynamic_chat_title
from app.modules.auth.models.user import User
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.review.models.rev_models import PRReview
from app.modules.workspace.models.workspace import WorkspaceMember

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/agent", tags=["agent"])


def _utcnow_naive() -> datetime:
    """Return a naive UTC datetime compatible with TIMESTAMP WITHOUT TIME ZONE columns."""
    return datetime.now(UTC).replace(tzinfo=None)

_EXPLORE_KEYWORDS = (
    "start", "starting point", "where should i", "find code", "explore",
    "implement", "jira", "requirement", "story", "blast radius", "impact",
    "analyze this repo", "analyse this repo", "analyze the repo",
    "owasp", "vulnerab", "audit", "review", "standards", "test gap",
    "missing test", "coverage",
)


def _message_needs_repository(content: str) -> bool:
    """Heuristic: does this message ask for repo-grounded analysis?"""
    lower = (content or "").lower()
    return any(k in lower for k in _EXPLORE_KEYWORDS)


async def _repository_is_visible(
    db: AsyncSession, repository_id: uuid.UUID, session: AgentSession, user_id: str
) -> bool:
    repo = await db.get(Repository, repository_id)
    if repo is None:
        return False
    if session.workspace_id:
        if repo.workspace_id != session.workspace_id:
            return False
        membership = await db.execute(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == session.workspace_id,
                WorkspaceMember.user_id == user_id,
            )
        )
        return membership.scalar_one_or_none() is not None
    return repo.workspace_id is None and repo.user_id == user_id


async def _validate_context_ids(
    db: AsyncSession,
    user_id: str,
    workspace_id: uuid.UUID | None,
    repository_id: uuid.UUID | None,
    requirement_id: uuid.UUID | None,
) -> None:
    if workspace_id:
        membership = await db.execute(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == user_id,
            )
        )
        if membership.scalar_one_or_none() is None:
            raise HTTPException(status_code=404, detail="Workspace not found")
    if repository_id:
        repo = await db.get(Repository, repository_id)
        if repo is None or (
            (workspace_id and repo.workspace_id != workspace_id)
            or (not workspace_id and (repo.workspace_id is not None or repo.user_id != user_id))
        ):
            raise HTTPException(status_code=404, detail="Repository not found")
    if requirement_id:
        req = await db.get(Requirement, requirement_id)
        if req is None or (
            (workspace_id and req.workspace_id != workspace_id)
            or (not workspace_id and (req.workspace_id is not None or req.user_id != user_id))
        ):
            raise HTTPException(status_code=404, detail="Requirement not found")


async def _requirement_is_visible(
    db: AsyncSession, requirement_id: uuid.UUID, session: AgentSession, user_id: str
) -> bool:
    req = await db.get(Requirement, requirement_id)
    if req is None:
        return False
    if session.workspace_id:
        if req.workspace_id != session.workspace_id:
            return False
        membership = await db.execute(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == session.workspace_id,
                WorkspaceMember.user_id == user_id,
            )
        )
        return membership.scalar_one_or_none() is not None
    return req.workspace_id is None and req.user_id == user_id


@router.post("/sessions", response_model=AgentSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_agent_session(
    payload: AgentSessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AgentSession:
    """Create a new conversational agent session bound to an active workspace or personal context."""
    target_ws = payload.workspace_id
    if target_ws is None:
        if payload.repository_id:
            selected_repo = await db.get(Repository, payload.repository_id)
            target_ws = selected_repo.workspace_id if selected_repo else None
        elif payload.requirement_id:
            selected_requirement = await db.get(Requirement, payload.requirement_id)
            target_ws = selected_requirement.workspace_id if selected_requirement else None

    await _validate_context_ids(
        db, str(current_user.id), target_ws, payload.repository_id, payload.requirement_id
    )

    session_title = (payload.title or "").strip()
    generic_placeholders = (
        "new agent session",
        "new codebase assistant chat",
        "new chat",
        "new conversation",
    )
    if not session_title or session_title.lower() in generic_placeholders:
        if payload.repository_id:
            repo_res = await db.execute(
                select(Repository.name).where(Repository.id == payload.repository_id)
            )
            r_name = repo_res.scalar_one_or_none()
            if r_name:
                session_title = f"New Chat • {r_name.split('/')[-1]}"
        elif payload.requirement_id:
            req_res = await db.execute(
                select(Requirement.jira_issue_key, Requirement.title).where(
                    Requirement.id == payload.requirement_id
                )
            )
            r_row = req_res.first()
            if r_row:
                label = r_row[0] or r_row[1][:20]
                session_title = f"New Chat • {label}"

        if not session_title or session_title.lower() in generic_placeholders:
            cnt_stmt = select(func.count(AgentSession.id)).where(
                AgentSession.user_id == str(current_user.id)
            )
            cnt = (await db.execute(cnt_stmt)).scalar_one()
            session_title = f"New Chat {cnt + 1}" if cnt > 0 else "New Chat"

    session = AgentSession(
        workspace_id=target_ws,
        user_id=str(current_user.id),
        repository_id=payload.repository_id,
        requirement_id=payload.requirement_id,
        title=session_title,
        status="active",
        current_phase="idle",
        context_metadata={},
        execution_mode=payload.execution_mode,
    )
    db.add(session)
    await db.flush()

    # Pre-populate session with initial greeting and agent capabilities
    welcome_text = (
        "Hello! I am your **TraceIQ AI Code Impact & Review Assistant**.\n\n"
        "I can list repository pull requests, review tagged PRs, analyze requirements and code impact, and draft PR descriptions. Choose **Permission required** to approve each task before it runs, or **Autonomous** to run tasks immediately. I do not push code or publish PR comments from this chat.\n\n"
        "How can I help you today? You can select a Jira requirement from the top, or ask me something like:\n"
        "- *'Where should I start for requirement PROJ-102?'*\n"
        "- *'Audit my changes against coding standards and test coverage gaps'* \n"
        "- *'Draft a pull request description for my changes'*"
    )
    init_msg = AgentMessage(
        session_id=session.id,
        sender="agent",
        agent_role="supervisor",
        content=welcome_text,
        message_type="text",
        artifacts={},
    )
    db.add(init_msg)
    await db.commit()
    await db.refresh(session)
    return session


@router.get("/sessions", response_model=list[AgentSessionResponse])
async def list_agent_sessions(
    workspace_id: uuid.UUID | None = Query(None, description="Active workspace ID"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[AgentSession]:
    """List agent sessions for the authenticated user within the specified workspace or all user sessions."""
    stmt = select(AgentSession).where(AgentSession.user_id == str(current_user.id))
    if workspace_id is not None:
        stmt = stmt.where(AgentSession.workspace_id == workspace_id)
    stmt = stmt.order_by(AgentSession.updated_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.get("/sessions/{session_id}")
async def get_agent_session_detail(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Retrieve full session detail including message history and pending action approvals."""
    stmt_sess = select(AgentSession).where(
        AgentSession.id == session_id,
        AgentSession.user_id == str(current_user.id),
    )
    result_sess = await db.execute(stmt_sess)
    session = result_sess.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found")

    await _validate_context_ids(
        db,
        str(current_user.id),
        session.workspace_id,
        session.repository_id,
        session.requirement_id,
    )

    # Fetch messages
    stmt_msg = (
        select(AgentMessage)
        .where(AgentMessage.session_id == session_id)
        .order_by(AgentMessage.created_at.asc())
    )
    result_msg = await db.execute(stmt_msg)
    messages = result_msg.scalars().all()

    # Fetch active approvals
    stmt_app = (
        select(AgentActionApproval)
        .where(AgentActionApproval.session_id == session_id)
        .order_by(AgentActionApproval.created_at.desc())
    )
    result_app = await db.execute(stmt_app)
    approvals = result_app.scalars().all()

    return {
        "session": AgentSessionResponse.model_validate(session),
        "messages": [AgentMessageResponse.model_validate(m) for m in messages],
        "approvals": [AgentApprovalResponse.model_validate(a) for a in approvals],
        "pending_approval": AgentApprovalResponse.model_validate(approvals[0]) if approvals and approvals[0].status == "pending" else None,
    }


@router.delete("/sessions/{session_id}", status_code=status.HTTP_200_OK)
async def delete_agent_session(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Delete an agent session and all associated messages and approvals."""
    stmt = select(AgentSession).where(
        AgentSession.id == session_id,
        AgentSession.user_id == str(current_user.id),
    )
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found")

    # Delete children explicitly first: some long-lived databases were created
    # before ON DELETE CASCADE constraints existed (migrations use
    # CREATE TABLE IF NOT EXISTS), so DB-level cascades cannot be relied upon.
    await db.execute(
        sa_delete(AgentActionApproval).where(AgentActionApproval.session_id == session_id)
    )
    await db.execute(sa_delete(AgentMessage).where(AgentMessage.session_id == session_id))
    await db.delete(session)
    await db.commit()
    return {"deleted": True, "id": str(session_id)}


@router.patch("/sessions/{session_id}", response_model=AgentSessionResponse)
async def update_agent_session(
    session_id: uuid.UUID,
    payload: AgentSessionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AgentSession:
    """Update agent session title, status, or associated repo/req."""
    stmt = select(AgentSession).where(
        AgentSession.id == session_id,
        AgentSession.user_id == str(current_user.id),
    )
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found"
        )

    if payload.title is not None:
        cleaned = payload.title.strip()
        if cleaned:
            session.title = cleaned[:255]
    if payload.status is not None:
        session.status = payload.status
    if payload.repository_id is not None:
        await _validate_context_ids(
            db, str(current_user.id), session.workspace_id, payload.repository_id, None
        )
        session.repository_id = payload.repository_id
    if payload.requirement_id is not None:
        await _validate_context_ids(
            db, str(current_user.id), session.workspace_id, None, payload.requirement_id
        )
        session.requirement_id = payload.requirement_id
    if payload.current_phase is not None:
        session.current_phase = payload.current_phase
    if payload.execution_mode is not None:
        session.execution_mode = payload.execution_mode

    session.updated_at = _utcnow_naive()
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/sessions/{session_id}/messages")
async def post_agent_message(
    session_id: uuid.UUID,
    payload: AgentMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Post a user message to the agent session and run LangGraph orchestration.
    Streams progress updates to the active SSE channel and records assistant responses.
    """
    stmt_sess = select(AgentSession).where(
        AgentSession.id == session_id,
        AgentSession.user_id == str(current_user.id),
    )
    result_sess = await db.execute(stmt_sess)
    session = result_sess.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found")

    await _validate_context_ids(
        db,
        str(current_user.id),
        session.workspace_id,
        session.repository_id,
        session.requirement_id,
    )
    pending_approval_id = await db.scalar(
        select(AgentActionApproval.id)
        .where(
            AgentActionApproval.session_id == session.id,
            AgentActionApproval.status == "pending",
        )
        .limit(1)
    )
    if pending_approval_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Resolve the pending agent approval before sending another task.",
        )

    # Resolve tagged entities and extract inline mentions
    raw_entities = [e.model_dump(mode="json") for e in payload.tagged_entities] if payload.tagged_entities else []
    inline_mentions = re.findall(r"@(?P<type>repo|req|pr):\[(?P<id>[^\]]+)\]", payload.content)
    for m_type, m_id in inline_mentions:
        if not any(e.get("id") == m_id for e in raw_entities):
            raw_entities.append({"type": m_type, "id": m_id, "label": m_id})

    entity_context_parts: list[str] = []
    effective_repo_id = session.repository_id
    effective_req_id = session.requirement_id
    pr_review_id: uuid.UUID | None = None

    for ent in raw_entities:
        e_type = ent.get("type", "")
        e_id = str(ent.get("id", ""))
        if not e_id:
            continue

        try:
            if e_type in ("req", "requirement"):
                is_valid_uuid = False
                try:
                    req_uuid = uuid.UUID(e_id)
                    is_valid_uuid = True
                except ValueError:
                    req_uuid = None

                req_query = select(Requirement).where(
                    Requirement.id == req_uuid if is_valid_uuid else Requirement.jira_issue_key == e_id
                )
                r_res = await db.execute(req_query)
                req_row = r_res.scalar_one_or_none()
                if req_row and await _requirement_is_visible(db, req_row.id, session, str(current_user.id)):
                    effective_req_id = req_row.id
                    if (
                        req_row.repository_id
                        and not effective_repo_id
                        and await _repository_is_visible(db, req_row.repository_id, session, str(current_user.id))
                    ):
                        effective_repo_id = req_row.repository_id
                    entity_context_parts.append(
                        f"📌 [Tagged Requirement: {req_row.title}]\n"
                        f"ID: {req_row.id} | Jira Key: {req_row.jira_issue_key or 'N/A'}\n"
                        f"Specification:\n{req_row.text[:1200]}"
                    )
            elif e_type in ("repo", "repository"):
                is_valid_uuid = False
                try:
                    repo_uuid = uuid.UUID(e_id)
                    is_valid_uuid = True
                except ValueError:
                    repo_uuid = None

                repo_query = select(Repository).where(
                    Repository.id == repo_uuid if is_valid_uuid else Repository.name == e_id
                )
                repo_res = await db.execute(repo_query)
                repo_row = repo_res.scalar_one_or_none()
                if repo_row and await _repository_is_visible(db, repo_row.id, session, str(current_user.id)):
                    effective_repo_id = repo_row.id
                    entity_context_parts.append(
                        f"📁 [Tagged Repository: {repo_row.name}]\n"
                        f"ID: {repo_row.id} | URL: {repo_row.repo_url} | Branch: {repo_row.default_branch}"
                    )
            elif e_type in ("pr", "pr_review"):
                is_valid_uuid = False
                try:
                    pr_uuid = uuid.UUID(e_id)
                    is_valid_uuid = True
                except ValueError:
                    pr_uuid = None

                pr_query = select(PRReview).where(
                    PRReview.id == pr_uuid
                    if is_valid_uuid
                    else (PRReview.pr_number == int(e_id) if e_id.isdigit() else False)
                )
                tag_repo_id = ent.get("repository_id")
                scoped_repo_id = uuid.UUID(str(tag_repo_id)) if tag_repo_id else effective_repo_id
                if not is_valid_uuid and scoped_repo_id:
                    pr_query = pr_query.where(PRReview.repository_id == scoped_repo_id)
                pr_res = await db.execute(pr_query)
                pr_row = pr_res.scalar_one_or_none()
                if pr_row and await _repository_is_visible(db, pr_row.repository_id, session, str(current_user.id)):
                    effective_repo_id = pr_row.repository_id
                    if pr_row.requirement_id and not effective_req_id:
                        effective_req_id = pr_row.requirement_id
                    pr_review_id = pr_row.id
                    entity_context_parts.append(
                        f"🔀 [Tagged Pull Request #{pr_row.pr_number}: {pr_row.pr_title}]\n"
                        f"Status: {pr_row.status} | Risk Score: {pr_row.risk_score}\n"
                        f"Summary: {pr_row.summary or 'N/A'}"
                    )
                elif e_id.isdigit() and scoped_repo_id and await _repository_is_visible(
                    db, scoped_repo_id, session, str(current_user.id)
                ):
                    effective_repo_id = scoped_repo_id
                    entity_context_parts.append(f"🔀 [Tagged GitHub Pull Request #{e_id}]")
        except Exception as err:
            logger.warning(f"Error resolving tagged entity {ent}: {err}")

    # --- Message-level header selections (repo/requirement dropdowns) ---
    # These re-bind the session even when it was created before selecting.
    await _validate_context_ids(
        db,
        str(current_user.id),
        session.workspace_id,
        payload.repository_id,
        payload.requirement_id,
    )
    if payload.repository_id and session.repository_id != payload.repository_id:
        session.repository_id = payload.repository_id
        effective_repo_id = payload.repository_id
    if payload.requirement_id and session.requirement_id != payload.requirement_id:
        session.requirement_id = payload.requirement_id
        effective_req_id = payload.requirement_id

    # --- Natural-language @owner/repo mentions + bare Jira keys ---
    # Users often type "@acme/webapp" or "PROJ-123" as plain text instead of
    # using the mention menu. Resolve those so context binds correctly.
    unresolved_repo_tokens: list[str] = []
    if not effective_repo_id:
        match, candidates = await resolve_repository_from_text(
            db,
            payload.content,
            str(session.workspace_id) if session.workspace_id else None,
            str(current_user.id),
        )
        if match:
            effective_repo_id = uuid.UUID(match["id"])
            session.repository_id = effective_repo_id
            entity_context_parts.append(
                f"📁 [Repository: {match['name']}]\n"
                f"ID: {match['id']} | URL: {match['repo_url']} | Branch: {match['branch']}"
            )
        elif candidates:
            unresolved_repo_tokens = [c["name"] for c in candidates]
        elif extract_mention_tokens(payload.content):
            unresolved_repo_tokens = extract_mention_tokens(payload.content)[:3]
    if not effective_req_id:
        req_match = await resolve_requirement_from_text(
            db,
            payload.content,
            str(session.workspace_id) if session.workspace_id else None,
            str(current_user.id),
        )
        if req_match:
            effective_req_id = uuid.UUID(req_match["id"])
            session.requirement_id = effective_req_id
            if not effective_repo_id:
                req_row = await db.get(Requirement, effective_req_id)
                if req_row and await _repository_is_visible(
                    db, req_row.repository_id, session, str(current_user.id)
                ):
                    effective_repo_id = req_row.repository_id
                    session.repository_id = effective_repo_id
            entity_context_parts.append(
                f"📌 [Requirement: {req_match['title']}]\nID: {req_match['id']} | Jira Key: {req_match['jira_key']}"
            )

    # Dynamic Auto-Titling: If session has a generic placeholder title, dynamically title it from prompt & context
    default_title_patterns = (
        "new codebase assistant chat",
        "new agent session",
        "new chat",
        "new conversation",
    )
    is_default_title = (
        not session.title
        or session.title.lower().strip() in default_title_patterns
        or session.title.lower().startswith("new chat")
        or session.title.lower().startswith("new codebase assistant")
    )
    if is_default_title:
        repo_name_str = None
        if effective_repo_id:
            r_obj = await db.get(Repository, effective_repo_id)
            if r_obj:
                repo_name_str = r_obj.name
        req_title_str = None
        if effective_req_id:
            rq_obj = await db.get(Requirement, effective_req_id)
            if rq_obj:
                req_title_str = rq_obj.title

        new_title = generate_dynamic_chat_title(
            message=payload.content,
            repo_name=repo_name_str,
            req_title=req_title_str,
        )
        if new_title and new_title != session.title:
            session.title = new_title
            await db.flush()
            await publish_agent_event(
                session_id=str(session.id),
                event_type="session_title_updated",
                data={"session_id": str(session.id), "title": session.title},
            )

    # Resolve local diff inputs before the graph. Live GitHub access is deferred
    # until the review node, after the permission checkpoint has been approved.
    diff_text = extract_fenced_diff(payload.content)

    pr_numbers = extract_pr_numbers(payload.content)
    for ent in raw_entities:
        if ent.get("type") in ("pr", "pr_review"):
            try:
                _n = int(str(ent.get("id", "")))
                if _n not in pr_numbers:
                    pr_numbers.insert(0, _n)
            except (ValueError, TypeError):
                for _n in extract_pr_numbers(ent.get("label", "")):
                    if _n not in pr_numbers:
                        pr_numbers.append(_n)
    if not pr_numbers:
        _remembered = (session.context_metadata or {}).get("last_pr_number")
        if _remembered and re.search(
            r"\b(this|that|the)\s+(pr|pull request|change)\b|\bthis change\b",
            payload.content,
            re.IGNORECASE,
        ):
            pr_numbers = [int(_remembered)]

    if pr_numbers:
        context_metadata = dict(session.context_metadata or {})
        context_metadata["last_pr_number"] = pr_numbers[0]
        session.context_metadata = context_metadata

    # --- Needs-repository gate: never fabricate analysis without a repo ---
    if not effective_repo_id and _message_needs_repository(payload.content):
        if unresolved_repo_tokens:
            hint = "\n".join(f"- `{t}`" for t in unresolved_repo_tokens)
            clarify = (
                "### 🔎 Which repository should I analyze?\n\n"
                f"I found {len(unresolved_repo_tokens)} possible match(es), but I need you to confirm:\n\n{hint}\n\n"
                "Reply with the exact name, pick it from the **repository dropdown** above, or tag it with `@` from the mention menu — then ask me again."
            )
        else:
            clarify = (
                "### 🔎 Which repository should I analyze?\n\n"
                "I couldn't tell which repository you mean, so I won't guess — analyzing the wrong codebase is worse than asking.\n\n"
                "Please do one of:\n"
                "- Pick the repository from the **dropdown** above the chat, then resend your question, or\n"
                "- Tag it inline like `@owner/repo-name`, or\n"
                "- Tell me the exact repository name."
            )
        user_msg = AgentMessage(
            session_id=session.id, sender="user", content=payload.content, message_type="text",
            artifacts={"tagged_entities": raw_entities} if raw_entities else {},
        )
        db.add(user_msg)
        agent_msg = AgentMessage(
            session_id=session.id, sender="agent", agent_role="supervisor",
            content=clarify, message_type="text", artifacts={},
        )
        db.add(agent_msg)
        session.current_phase = "needs_repository"
        session.updated_at = _utcnow_naive()
        await db.commit()
        return {
            "user_message": AgentMessageResponse.model_validate(user_msg),
            "agent_messages": [AgentMessageResponse.model_validate(agent_msg)],
            "pending_approval": None,
            "current_phase": session.current_phase,
        }

    # Synchronize session state with discovered tags if not already bound
    if effective_repo_id and session.repository_id != effective_repo_id:
        session.repository_id = effective_repo_id
    if effective_req_id and session.requirement_id != effective_req_id:
        session.requirement_id = effective_req_id

    # 1. Save user message in DB
    user_msg = AgentMessage(
        session_id=session.id,
        sender="user",
        content=payload.content,
        message_type="text",
        artifacts={"tagged_entities": raw_entities} if raw_entities else {},
    )
    db.add(user_msg)
    await db.commit()
    await db.refresh(user_msg)
    user_msg_response = AgentMessageResponse.model_validate(user_msg)

    # 2. Build LangChain message history
    stmt_history = (
        select(AgentMessage)
        .where(AgentMessage.session_id == session.id)
        .order_by(AgentMessage.created_at.asc())
    )
    res_history = await db.execute(stmt_history)
    history_records = res_history.scalars().all()

    langchain_messages = []
    for h in history_records[-15:]:
        if h.sender == "user":
            langchain_messages.append(HumanMessage(content=h.content))
        else:
            langchain_messages.append(AIMessage(content=h.content))

    config = {"configurable": {"thread_id": str(session.id)}}

    # Initial graph state
    current_context = session.context_metadata or {}
    entity_context_str = "\n\n".join(entity_context_parts) if entity_context_parts else None

    graph_input = {
        "messages": langchain_messages,
        "session_id": str(session.id),
        "user_id": str(current_user.id),
        "usage_run_id": uuid.uuid4().hex,
        "workspace_id": str(session.workspace_id) if session.workspace_id else "",
        "repository_id": str(session.repository_id) if session.repository_id else None,
        "requirement_id": str(session.requirement_id) if session.requirement_id else None,
        "current_phase": session.current_phase or "idle",
        "starting_points": current_context.get("starting_points", []),
        "impact_summary": current_context.get("impact_summary", {}),
        "review_findings": current_context.get("review_findings", []),
        "test_gaps": current_context.get("test_gaps", []),
        "pr_draft": current_context.get("pr_draft", {}),
        "pending_approval": None,
        "approval_status": None,
        "user_feedback": None,
        "next_step": None,
        "tagged_entities": raw_entities,
        "entity_context": entity_context_str,
        "diff_text": diff_text,
        "pr_numbers": pr_numbers,
        "pr_review_id": str(pr_review_id) if pr_review_id else None,
        "execution_mode": session.execution_mode or "permission",
        "task_intent": None,
        "task_summary": None,
    }

    # 3. Stream LangGraph execution
    new_agent_messages = []
    created_approval: AgentActionApproval | None = None
    current_phase = session.current_phase or "idle"
    session_uuid = session.id
    session_title = session.title

    try:
        await publish_agent_event(
            session_id=str(session_uuid),
            event_type="status",
            data={"message": "Analyzing prompt...", "phase": "thinking"},
        )

        async for event in agent_graph.astream(graph_input, config):
            for node_name, node_output in event.items():
                if node_name == "__interrupt__":
                    interrupt_val = node_output[0].value if node_output else {}
                    action_type = interrupt_val.get("action_type", "approval_required")
                    payload_data = interrupt_val.get("payload", {})

                    approval = AgentActionApproval(
                        session_id=session.id,
                        action_type=action_type,
                        payload=payload_data,
                        status="pending",
                    )
                    db.add(approval)
                    created_approval = approval
                    current_phase = f"awaiting_{action_type}"
                    session.current_phase = current_phase
                    await db.flush()

                    await publish_agent_event(
                        session_id=str(session.id),
                        event_type="approval_request",
                        data={
                            "approval_id": str(approval.id),
                            "action_type": action_type,
                            "payload": payload_data,
                        },
                    )

                elif isinstance(node_output, dict):
                    # Check if node updated phase or context
                    if "current_phase" in node_output:
                        current_phase = node_output["current_phase"]
                        session.current_phase = current_phase
                    for k in ("starting_points", "impact_summary", "review_findings", "test_gaps", "pr_draft"):
                        if k in node_output:
                            current_context[k] = node_output[k]
                    session.context_metadata = current_context

                    # Extract new AIMessages
                    node_msgs = node_output.get("messages", [])
                    tool_invocations = node_output.get("tool_invocations", [])
                    for msg in node_msgs:
                        if isinstance(msg, AIMessage):
                            msg_artifacts: dict[str, Any] = {}
                            if tool_invocations:
                                msg_artifacts["tool_invocations"] = tool_invocations
                            if raw_entities:
                                msg_artifacts["tagged_entities"] = raw_entities

                            agent_msg = AgentMessage(
                                session_id=session.id,
                                sender="agent",
                                agent_role=node_name,
                                content=str(msg.content),
                                message_type="text",
                                artifacts=msg_artifacts,
                            )
                            db.add(agent_msg)
                            new_agent_messages.append(agent_msg)
                            await publish_agent_event(
                                session_id=str(session.id),
                                event_type="token",
                                data={
                                    "content": str(msg.content),
                                    "role": node_name,
                                    "artifacts": msg_artifacts,
                                },
                            )

        session.updated_at = _utcnow_naive()
        await db.commit()

        await publish_agent_event(
            session_id=str(session.id),
            event_type="done",
            data={"status": "completed"},
        )

    except Exception as e:
        logger.error("Agent graph streaming failed for session %s (%s)", session_id, type(e).__name__)
        await db.rollback()
        created_approval = None
        err_msg = AgentMessage(
            session_id=session_uuid,
            sender="agent",
            agent_role="system",
            content="I couldn't complete that task because an internal service failed. Please retry, or check that the repository integration and indexing are available.",
            message_type="error",
        )
        db.add(err_msg)
        await db.commit()
        await db.refresh(err_msg)
        new_agent_messages.append(err_msg)

    return {
        "user_message": user_msg_response,
        "agent_messages": [AgentMessageResponse.model_validate(m) for m in new_agent_messages],
        "pending_approval": AgentApprovalResponse.model_validate(created_approval) if created_approval else None,
        "current_phase": current_phase,
        "session_title": session_title,
    }


@router.post("/sessions/{session_id}/approvals/{approval_id}", response_model=AgentApprovalResponse)
async def submit_agent_approval(
    session_id: uuid.UUID,
    approval_id: uuid.UUID,
    decision: AgentApprovalDecision,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AgentActionApproval:
    """
    Submit developer Human-in-the-Loop decision ('approve' or 'reject').
    Resumes the paused LangGraph state machine from its checkpoint and continues execution.
    """
    stmt_app = select(AgentActionApproval).where(
        AgentActionApproval.id == approval_id,
        AgentActionApproval.session_id == session_id,
    ).with_for_update()
    result_app = await db.execute(stmt_app)
    approval = result_app.scalar_one_or_none()
    if not approval:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found")

    owner_check = await db.execute(
        select(AgentSession.id).where(
            AgentSession.id == session_id,
            AgentSession.user_id == str(current_user.id),
        )
    )
    if owner_check.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found")

    if approval.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Approval has already been resolved with status: {approval.status}",
        )

    # 1. Update approval record
    approval.status = decision.action
    approval.user_feedback = decision.user_feedback
    approval.decided_by = str(current_user.id)
    approval.decided_at = _utcnow_naive()
    await db.flush()
    # Persist the single-use decision before resuming the graph. The row lock
    # prevents two concurrent requests from resuming the same checkpoint.
    await db.commit()

    # Fetch session
    stmt_sess = select(AgentSession).where(
        AgentSession.id == session_id,
        AgentSession.user_id == str(current_user.id),
    )
    res_sess = await db.execute(stmt_sess)
    session = res_sess.scalar_one()

    # 2. Resume LangGraph with decision command
    config = {"configurable": {"thread_id": str(session.id)}}
    resume_payload = {
        "status": decision.action,
        "user_feedback": decision.user_feedback,
    }

    try:
        await publish_agent_event(
            session_id=str(session.id),
            event_type="status",
            data={"message": f"Processing approval decision ({decision.action})...", "phase": "resuming"},
        )

        current_context = session.context_metadata or {}
        async for event in agent_graph.astream(Command(resume=resume_payload), config):
            for node_name, node_output in event.items():
                if node_name == "__interrupt__":
                    interrupt_val = node_output[0].value if node_output else {}
                    action_type = interrupt_val.get("action_type", "approval_required")
                    payload_data = interrupt_val.get("payload", {})

                    next_approval = AgentActionApproval(
                        session_id=session.id,
                        action_type=action_type,
                        payload=payload_data,
                        status="pending",
                    )
                    db.add(next_approval)
                    session.current_phase = f"awaiting_{action_type}"
                    await db.flush()

                    await publish_agent_event(
                        session_id=str(session.id),
                        event_type="approval_request",
                        data={
                            "approval_id": str(next_approval.id),
                            "action_type": action_type,
                            "payload": payload_data,
                        },
                    )

                elif isinstance(node_output, dict):
                    if "current_phase" in node_output:
                        session.current_phase = node_output["current_phase"]
                    for k in ("starting_points", "impact_summary", "review_findings", "test_gaps", "pr_draft"):
                        if k in node_output:
                            current_context[k] = node_output[k]
                    session.context_metadata = current_context

                    node_msgs = node_output.get("messages", [])
                    tool_invocations = node_output.get("tool_invocations", [])
                    for msg in node_msgs:
                        if isinstance(msg, AIMessage):
                            msg_artifacts: dict[str, Any] = {}
                            if tool_invocations:
                                msg_artifacts["tool_invocations"] = tool_invocations
                            agent_msg = AgentMessage(
                                session_id=session.id,
                                sender="agent",
                                agent_role=node_name,
                                content=str(msg.content),
                                message_type="text",
                                artifacts=msg_artifacts,
                            )
                            db.add(agent_msg)
                            await publish_agent_event(
                                session_id=str(session.id),
                                event_type="token",
                                data={
                                    "content": str(msg.content),
                                    "role": node_name,
                                    "artifacts": msg_artifacts,
                                },
                            )

        session.updated_at = _utcnow_naive()
        await db.commit()
        await db.refresh(approval)

        await publish_agent_event(
            session_id=str(session.id),
            event_type="done",
            data={"status": "completed"},
        )

    except Exception as e:
        logger.error("Agent resume failed (%s)", type(e).__name__)
        await db.rollback()
        failure = AgentMessage(
            session_id=session.id,
            sender="agent",
            agent_role="system",
            content="I couldn't resume the approved task because an internal service failed. Please send the request again.",
            message_type="error",
        )
        db.add(failure)
        await db.commit()

    return approval


@router.get("/sessions/{session_id}/stream")
async def stream_agent_session_events(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Server-Sent Events (SSE) streaming endpoint for live tokens, tool traces, and HITL approvals."""
    owned_session = await db.scalar(
        select(AgentSession.id).where(
            AgentSession.id == session_id,
            AgentSession.user_id == str(current_user.id),
        )
    )
    if owned_session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent session not found")

    async def event_generator():
        async for event in subscribe_agent_events(str(session_id)):
            event_type = event.get("type", "message")
            raw_data = json.dumps(event)
            yield f"event: {event_type}\ndata: {raw_data}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
