from uuid import uuid4

import pytest

from app.mcp.auth.actor import ActorContext
from app.mcp.policy import approval
from app.mcp.tools import requirements as requirement_tools


@pytest.fixture
def actor() -> ActorContext:
    return ActorContext("user_123", uuid4(), frozenset({"write", "external"}))


@pytest.mark.anyio
async def test_approval_is_bound_to_actor_tool_workspace_and_arguments(monkeypatch, actor) -> None:
    stored: dict[str, object] = {}

    async def set_value(key, value, ttl):
        stored.update(key=key, value=value, ttl=ttl)
        return True

    async def pop_value(key):
        if key != stored.get("key"):
            return None
        return stored.pop("value", None)

    monkeypatch.setattr(approval.cache, "set", set_value)
    monkeypatch.setattr(approval.cache, "pop", pop_value)
    arguments = {"pull_request": 42, "body": "Looks good"}
    challenge = await approval.request_approval(
        actor, "github_post_review", arguments, "Post a GitHub review"
    )

    assert challenge.expires_in == approval.APPROVAL_TTL_SECONDS
    assert await approval.consume_approval(
        challenge.approval_id,
        actor,
        "github_post_review",
        {"body": "Looks good", "pull_request": 42},
    )
    assert not await approval.consume_approval(
        challenge.approval_id, actor, "github_post_review", arguments
    )


@pytest.mark.anyio
async def test_approval_rejects_tampering_and_other_actor(monkeypatch, actor) -> None:
    values: dict[str, object] = {}

    async def set_value(key, value, ttl):
        values[key] = value
        return True

    async def pop_value(key):
        return values.pop(key, None)

    monkeypatch.setattr(approval.cache, "set", set_value)
    monkeypatch.setattr(approval.cache, "pop", pop_value)
    arguments = {"repository_id": "repo-1"}
    challenge = await approval.request_approval(actor, "repo_delete", arguments, "Delete repo")

    other_actor = ActorContext("user_other", actor.workspace_id, actor.scopes)
    assert not await approval.consume_approval(
        challenge.approval_id, other_actor, "repo_delete", arguments
    )
    assert not await approval.consume_approval(
        challenge.approval_id, actor, "repo_delete", {"repository_id": "repo-2"}
    )


@pytest.mark.anyio
async def test_approval_creation_fails_closed_when_redis_unavailable(monkeypatch, actor) -> None:
    async def fail_set(key, value, ttl):
        return False

    monkeypatch.setattr(approval.cache, "set", fail_set)

    with pytest.raises(RuntimeError, match="Approval service is unavailable"):
        await approval.request_approval(actor, "repo_delete", {}, "Delete repo")


@pytest.mark.anyio
async def test_requirement_delete_returns_approval_challenge(monkeypatch) -> None:
    workspace_id = uuid4()
    actor = ActorContext("user_123", workspace_id, frozenset({"admin"}))
    stored: dict[str, object] = {}

    async def set_value(key, value, ttl):
        stored.update(key=key, value=value, ttl=ttl)
        return True

    async def pop_value(key):
        if key != stored.get("key"):
            return None
        return stored.pop("value", None)

    monkeypatch.setattr(requirement_tools, "get_actor_context", lambda _workspace: actor)
    monkeypatch.setattr(approval.cache, "set", set_value)
    monkeypatch.setattr(approval.cache, "pop", pop_value)

    result = await requirement_tools.delete_requirement(
        str(workspace_id),
        str(uuid4()),
        approval_id=None,
    )

    assert result["approval_required"] is True
    assert result["approval_id"]
    assert result["expires_in"] == approval.APPROVAL_TTL_SECONDS


@pytest.mark.anyio
async def test_requirement_create_requires_write_scope(monkeypatch) -> None:
    workspace_id = uuid4()
    actor = ActorContext("user_123", workspace_id, frozenset({"read"}))
    monkeypatch.setattr(requirement_tools, "get_actor_context", lambda _workspace: actor)

    with pytest.raises(PermissionError, match="Missing required MCP scope"):
        await requirement_tools.create_requirement(
            str(workspace_id),
            str(uuid4()),
            "Authentication requirement",
            "Users must authenticate.",
        )