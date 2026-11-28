from contextlib import asynccontextmanager
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import pytest

from app.mcp.auth.actor import ActorContext
from app.mcp.policy import approval
from app.mcp.tools import jira as jira_tools
from app.mcp.tools import reviews as review_tools
from app.mcp.tools import traceability as traceability_tools
from app.mcp.tools import workspace as workspace_tools
from app.modules.impact.models.impact import JobStatus
from app.modules.mcp.services import job_service
from app.modules.repository.models.repo import Repository, SyncStatus
from app.modules.repository.services import mcp_service as repo_mcp
from app.modules.requirement.models.req import Requirement
from app.modules.review.services import mcp_service as review_mcp
from app.modules.traceability.services import mcp_service as trace_mcp
from app.modules.workspace.models.workspace import WorkspaceRole
from app.modules.workspace.services import mcp_service as workspace_mcp


class _FakeResult:
    def __init__(self, row=None, all_rows=None):
        self._row = row
        self._all = all_rows or []

    def scalar_one_or_none(self):
        return self._row

    def first(self):
        return self._row

    def scalars(self):
        return self

    def all(self):
        return self._all


class _FakeDB:
    def __init__(self, *, objects=None, execute_queue=None):
        self.objects = objects or {}
        self.execute_queue = list(execute_queue or [])
        self.added = []
        self.deleted = []
        self.committed = False

    async def get(self, model, key):
        return self.objects.get((model, key))

    async def execute(self, _stmt):
        if not self.execute_queue:
            return _FakeResult(None)
        return self.execute_queue.pop(0)

    def add(self, obj):
        self.added.append(obj)
        if getattr(obj, "id", None) is None:
            obj.id = uuid4()

    async def delete(self, obj):
        self.deleted.append(obj)

    async def flush(self):
        return None

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        if getattr(obj, "created_at", None) is None:
            obj.created_at = datetime.now(UTC)


@pytest.mark.anyio
async def test_cross_workspace_mutations_and_job_polling_are_rejected(monkeypatch) -> None:
    ws_actor = uuid4()
    ws_other = uuid4()
    repo_id = uuid4()
    req_id = uuid4()
    job_id = uuid4()

    actor = ActorContext("user_1", ws_actor, frozenset({"read", "write", "admin", "external"}))
    member = SimpleNamespace(role=WorkspaceRole.admin, workspace_id=ws_actor, user_id="user_1")
    other_repo = SimpleNamespace(id=repo_id, workspace_id=ws_other, sync_status=SyncStatus.pending)
    other_req = SimpleNamespace(id=req_id, workspace_id=ws_other, repository_id=repo_id)

    db_repo = _FakeDB(
        objects={(Repository, repo_id): other_repo},
        execute_queue=[_FakeResult(member)],
    )
    with pytest.raises(PermissionError, match="outside the authorized workspace"):
        await repo_mcp.sync_workspace_repository(db_repo, actor, repo_id)

    db_analysis = _FakeDB(
        objects={(Requirement, req_id): other_req},
        execute_queue=[_FakeResult(member)],
    )
    with pytest.raises(PermissionError, match="outside the authorized workspace"):
        await trace_mcp.trigger_impact_analysis_for_actor(db_analysis, actor, req_id)

    db_review = _FakeDB(
        objects={(Repository, repo_id): other_repo},
        execute_queue=[_FakeResult(member)],
    )
    with pytest.raises(PermissionError, match="outside the authorized workspace"):
        await review_mcp.trigger_workspace_pr_review(db_review, actor, repository_id=repo_id, pr_number=9)

    foreign_job = SimpleNamespace(id=job_id, status=JobStatus.running, progress=50, repository_id=repo_id, requirement_id=req_id, created_at=datetime.now(UTC))
    db_job = _FakeDB(
        execute_queue=[_FakeResult(member), _FakeResult((foreign_job, ws_other))],
    )
    with pytest.raises(PermissionError, match="outside the authorized workspace"):
        await job_service.get_workspace_job_status(db_job, actor, str(job_id))


@pytest.mark.anyio
async def test_viewer_cannot_mutate_workspace_owner_or_trigger_writes() -> None:
    ws_id = uuid4()
    repo_id = uuid4()
    viewer = ActorContext("viewer_1", ws_id, frozenset({"read", "write", "admin"}))
    viewer_member = SimpleNamespace(role=WorkspaceRole.viewer, workspace_id=ws_id, user_id="viewer_1")
    owner_member = SimpleNamespace(role=WorkspaceRole.owner, workspace_id=ws_id, user_id="owner_1")

    db = _FakeDB(
        objects={(Repository, repo_id): SimpleNamespace(id=repo_id, workspace_id=ws_id)},
        execute_queue=[_FakeResult(viewer_member)],
    )
    with pytest.raises(PermissionError, match="Insufficient workspace permissions"):
        await repo_mcp.sync_workspace_repository(db, viewer, repo_id)

    admin_actor = ActorContext("admin_1", ws_id, frozenset({"admin"}))
    admin_member = SimpleNamespace(role=WorkspaceRole.admin, workspace_id=ws_id, user_id="admin_1")
    db_owner_protect = _FakeDB(
        execute_queue=[_FakeResult(admin_member), _FakeResult(owner_member)]
    )
    with pytest.raises(PermissionError, match="workspace owner"):
        await workspace_mcp.remove_workspace_member_for_actor(
            db_owner_protect, admin_actor, target_user_id="owner_1"
        )


@pytest.mark.anyio
async def test_external_and_admin_tools_require_single_use_argument_bound_approvals(monkeypatch) -> None:
    ws_id = uuid4()
    actor = ActorContext("member_1", ws_id, frozenset({"read", "write", "admin", "external"}))
    stored: dict[str, Any] = {}

    async def set_value(key, value, ttl):
        stored[key] = value
        return True

    async def pop_value(key):
        return stored.pop(key, None)

    monkeypatch.setattr(approval.cache, "set", set_value)
    monkeypatch.setattr(approval.cache, "pop", pop_value)
    monkeypatch.setattr(jira_tools, "get_actor_context", lambda _ws: actor)
    monkeypatch.setattr(review_tools, "get_actor_context", lambda _ws: actor)
    monkeypatch.setattr(workspace_tools, "get_actor_context", lambda _ws: actor)
    monkeypatch.setattr(traceability_tools, "get_actor_context", lambda _ws: actor)

    req_id = str(uuid4())
    jira_challenge = await jira_tools.post_jira_comment(str(ws_id), req_id, comment_body="Summary")
    assert jira_challenge["approval_required"] is True

    review_challenge = await review_tools.post_pr_review_comment_to_github(str(ws_id), str(uuid4()))
    assert review_challenge["approval_required"] is True

    invite_challenge = await workspace_tools.invite_workspace_member(str(ws_id), "dev@example.com")
    assert invite_challenge["approval_required"] is True

    delete_challenge = await traceability_tools.delete_impact_analysis(str(ws_id), str(uuid4()))
    assert delete_challenge["approval_required"] is True

    # Reusing Jira approval ID for a tampered comment body fails cleanly
    member = SimpleNamespace(role=WorkspaceRole.member, workspace_id=ws_id, user_id="member_1")

    @asynccontextmanager
    async def fake_session():
        yield _FakeDB(execute_queue=[_FakeResult(member)])

    monkeypatch.setattr(jira_tools, "AsyncSessionLocal", fake_session)
    with pytest.raises(PermissionError, match="Approval is invalid"):
        await jira_tools.post_jira_comment(
            str(ws_id),
            req_id,
            comment_body="Tampered comment",
            approval_id=jira_challenge["approval_id"],
        )


@pytest.mark.anyio
async def test_repo_sync_and_job_status_polling_work_within_authorized_workspace(monkeypatch) -> None:
    ws_id = uuid4()
    repo_id = uuid4()
    actor = ActorContext("member_1", ws_id, frozenset({"read", "write"}))
    member = SimpleNamespace(role=WorkspaceRole.member, workspace_id=ws_id, user_id="member_1")
    repo = SimpleNamespace(id=repo_id, workspace_id=ws_id, sync_status=SyncStatus.pending)
    job_cache: dict[str, Any] = {}

    async def cache_set(key, value, ttl=300):
        job_cache[key] = value
        return True

    async def cache_get(key):
        return job_cache.get(key)

    async def cache_noop(*_args, **_kwargs):
        return True

    monkeypatch.setattr(repo_mcp.cache, "set", cache_set)
    monkeypatch.setattr(repo_mcp.cache, "delete", cache_noop)
    monkeypatch.setattr(repo_mcp.cache, "invalidate_workspace", cache_noop)
    monkeypatch.setattr(job_service.cache, "set", cache_set)
    monkeypatch.setattr(job_service.cache, "get", cache_get)
    import app.workers.celery_app as celery_module
    import app.workers.repo_sync as repo_sync_module

    monkeypatch.setattr(repo_sync_module.sync_repository, "delay", lambda _r, _u: SimpleNamespace(id="celery-task-1"))
    monkeypatch.setattr(
        celery_module.celery_app,
        "AsyncResult",
        lambda _tid: SimpleNamespace(state="STARTED"),
    )

    db = _FakeDB(
        objects={(Repository, repo_id): repo},
        execute_queue=[_FakeResult(member)],
    )
    enqueued = await repo_mcp.sync_workspace_repository(db, actor, repo_id)
    assert enqueued["job_id"] == "celery-task-1"
    assert enqueued["sync_status"] == "syncing"
    assert db.committed

    status_db = _FakeDB(
        objects={(Repository, repo_id): repo},
        execute_queue=[_FakeResult(member)],
    )
    polled = await job_service.get_workspace_job_status(status_db, actor, "celery-task-1")
    assert polled["job_kind"] == "repo_sync"
    assert polled["celery_state"] == "STARTED"
    assert polled["sync_status"] == "syncing"

    # Also verify PR review job status polling
    review_id = uuid4()
    review = SimpleNamespace(
        id=review_id,
        repository_id=repo_id,
        requirement_id=None,
        pr_number=42,
        status="completed",
        summary="LGTM",
        created_at=datetime.now(UTC),
    )
    review_db = _FakeDB(
        execute_queue=[_FakeResult(member), _FakeResult(None), _FakeResult((review, ws_id))],
    )
    pr_status = await job_service.get_workspace_job_status(review_db, actor, str(review_id))
    assert pr_status["job_kind"] == "pr_review"
    assert pr_status["pr_number"] == 42
    assert pr_status["status"] == "completed"
