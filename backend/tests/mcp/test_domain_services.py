from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import pytest

from app.mcp.auth.actor import ActorContext
from app.modules.agent.services.mcp_service import list_actor_workspace_sessions
from app.modules.requirement.services.mcp_service import list_workspace_requirements
from app.modules.review.services.mcp_service import list_workspace_pr_reviews
from app.modules.traceability.services.mcp_service import list_workspace_traceability
from app.modules.workspace.models.workspace import WorkspaceRole
from app.modules.workspace.services.mcp_service import list_workspace_members


class FakeResult:
    def __init__(self, rows: list[tuple[Any, str]]) -> None:
        self.rows = rows

    def all(self) -> list[tuple[Any, str]]:
        return self.rows


class FakeSession:
    def __init__(self, rows: list[tuple[Any, str]]) -> None:
        self.rows = rows

    async def execute(self, _statement: Any) -> FakeResult:
        return FakeResult(self.rows)


class SequencedSession:
    def __init__(self, results: list[list[Any]]) -> None:
        self.results = iter(results)

    async def execute(self, _statement: Any) -> FakeResult:
        return FakeResult(next(self.results))


class FakeScalars:
    def __init__(self, values: list[Any]) -> None:
        self.values = values

    def all(self) -> list[Any]:
        return self.values


class FakeAgentResult:
    def __init__(self, values: list[Any]) -> None:
        self.values = values

    def scalars(self) -> FakeScalars:
        return FakeScalars(self.values)


class FakeAgentSession:
    def __init__(self, values: list[Any]) -> None:
        self.values = values

    async def execute(self, _statement: Any) -> FakeAgentResult:
        return FakeAgentResult(self.values)


@pytest.mark.anyio
async def test_requirement_results_are_bounded_and_machine_readable() -> None:
    workspace_id = uuid4()
    requirement = SimpleNamespace(
        id=uuid4(),
        title="Authentication requirement",
        text="x" * 2500,
        repository_id=uuid4(),
        version_number=3,
        jira_issue_key="APP-42",
        jira_status="In Progress",
        updated_at=datetime.now(UTC),
    )
    actor = ActorContext("user_123", workspace_id, frozenset({"read"}))

    result = await list_workspace_requirements(
        FakeSession([(requirement, "traceiq-api")]), actor, limit=10, offset=0
    )

    assert result["limit"] == 10
    assert result["items"][0]["repository_name"] == "traceiq-api"
    assert len(result["items"][0]["text"]) == 2000


@pytest.mark.anyio
async def test_traceability_rows_are_workspace_scoped_and_paginated() -> None:
    workspace_id = uuid4()
    requirement = SimpleNamespace(
        id=uuid4(),
        title="Authentication requirement",
        text="Users authenticate with Clerk.",
        repository_id=uuid4(),
        version_number=1,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )
    actor = ActorContext("user_123", workspace_id, frozenset({"read"}))
    db = SequencedSession([[(requirement, "traceiq-api")], [], []])

    result = await list_workspace_traceability(db, actor, limit=5, offset=10)

    assert result["limit"] == 5
    assert result["offset"] == 10
    assert result["items"][0]["compliance_status"] == "pending_verification"
    assert result["items"][0]["repository_name"] == "traceiq-api"


@pytest.mark.anyio
async def test_workspace_member_results_omit_personal_contact_fields() -> None:
    workspace_id = uuid4()
    joined_at = datetime.now(UTC)
    db = FakeSession([("user_123", WorkspaceRole.admin, joined_at)])

    result = await list_workspace_members(db, workspace_id, limit=10, offset=0)

    assert result["items"] == [
        {"user_id": "user_123", "role": "admin", "joined_at": joined_at.isoformat()}
    ]


@pytest.mark.anyio
async def test_pr_review_results_are_workspace_listing_records() -> None:
    review = SimpleNamespace(
        id=uuid4(),
        repository_id=uuid4(),
        requirement_id=None,
        pr_number=24,
        pr_title="Authentication handling",
        pr_html_url="https://github.com/example/repo/pull/24",
        status="completed",
        summary="No high-risk findings.",
        created_at=datetime.now(UTC),
    )
    actor = ActorContext("user_123", uuid4(), frozenset({"read"}))

    result = await list_workspace_pr_reviews(
        FakeSession([(review, "traceiq-api")]), actor, limit=10, offset=0
    )

    assert result["items"][0]["pr_number"] == 24
    assert result["items"][0]["repository_name"] == "traceiq-api"
    assert result["items"][0]["requirement_id"] is None


@pytest.mark.anyio
async def test_agent_session_listing_omits_messages_and_context_metadata() -> None:
    session = SimpleNamespace(
        id=uuid4(),
        title="Review authentication flow",
        status="active",
        current_phase="reviewing",
        repository_id=uuid4(),
        requirement_id=uuid4(),
        updated_at=datetime.now(UTC),
        context_metadata={"private": "should not be returned"},
    )
    actor = ActorContext("user_123", uuid4(), frozenset({"read"}))

    result = await list_actor_workspace_sessions(
        FakeAgentSession([session]), actor, limit=10, offset=0
    )

    assert result["items"][0]["title"] == session.title
    assert "context_metadata" not in result["items"][0]
    assert "messages" not in result["items"][0]