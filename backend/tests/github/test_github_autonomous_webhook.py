"""Unit tests for autonomous GitHub webhook triggers and requirement impact analysis."""

import hashlib
import hmac
import json
import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from starlette.requests import Request

from app.core.config import settings
from app.modules.github.routes.webhook import github_webhook
from app.modules.impact.services.analysis_service import enqueue_requirement_impact_analysis
from app.modules.repository.models.repo import Repository, SyncStatus
from app.modules.requirement.models.req import Requirement
from app.modules.review.models.rev_models import PRReview


def _make_signed_request(event: str, payload: dict, secret: str = "test_secret") -> Request:
    body = json.dumps(payload).encode("utf-8")
    sig = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/github/webhook",
        "headers": [
            (b"x-github-event", event.encode("utf-8")),
            (b"x-hub-signature-256", sig.encode("utf-8")),
        ],
    }

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    return Request(scope, receive)


@pytest.mark.asyncio
async def test_push_to_default_branch_triggers_repo_reindex():
    repo = Repository(
        id=uuid.uuid4(),
        user_id="user_1",
        name="CogniSketch-Backend",
        repo_url="https://github.com/Sri-dinesh/CogniSketch-Backend",
        default_branch="main",
        sync_status=SyncStatus.completed,
    )
    mock_db = AsyncMock()
    req = _make_signed_request(
        "push",
        {
            "ref": "refs/heads/main",
            "deleted": False,
            "repository": {
                "html_url": "https://github.com/Sri-dinesh/CogniSketch-Backend",
                "full_name": "Sri-dinesh/CogniSketch-Backend",
                "default_branch": "main",
            },
        },
    )

    with (
        patch.object(settings, "github_webhook_secret", "test_secret"),
        patch(
            "app.modules.github.routes.webhook.claim_webhook_delivery",
            new_callable=AsyncMock,
            return_value=True,
        ) as mock_claim,
        patch(
            "app.modules.github.routes.webhook.mark_webhook_delivery",
            new_callable=AsyncMock,
        ),
        patch(
            "app.modules.github.routes.webhook._find_tracked_repository",
            new_callable=AsyncMock,
            return_value=repo,
        ),
        patch("app.modules.github.routes.webhook.sync_repository") as mock_sync,
        patch("app.modules.github.routes.webhook._invalidate_repo_caches", new_callable=AsyncMock),
    ):
        res = await github_webhook(req, db=mock_db)

    assert res["action"] == "repo_reindex_queued"
    assert repo.sync_status == SyncStatus.pending
    mock_claim.assert_awaited_once()
    mock_sync.delay.assert_called_once_with(str(repo.id), "user_1")
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_push_to_feature_branch_does_not_reindex():
    repo = Repository(
        id=uuid.uuid4(),
        user_id="user_1",
        name="CogniSketch-Backend",
        default_branch="main",
        sync_status=SyncStatus.completed,
    )
    mock_db = AsyncMock()
    req = _make_signed_request(
        "push",
        {
            "ref": "refs/heads/feat/cog-1",
            "deleted": False,
            "repository": {
                "full_name": "Sri-dinesh/CogniSketch-Backend",
                "default_branch": "main",
            },
        },
    )

    with (
        patch.object(settings, "github_webhook_secret", "test_secret"),
        patch(
            "app.modules.github.routes.webhook.claim_webhook_delivery",
            new_callable=AsyncMock,
            return_value=True,
        ),
        patch(
            "app.modules.github.routes.webhook.mark_webhook_delivery",
            new_callable=AsyncMock,
        ),
        patch(
            "app.modules.github.routes.webhook._find_tracked_repository",
            new_callable=AsyncMock,
            return_value=repo,
        ),
        patch("app.modules.github.routes.webhook.sync_repository") as mock_sync,
    ):
        res = await github_webhook(req, db=mock_db)

    assert res == {"status": "ok"}
    mock_sync.delay.assert_not_called()


@pytest.mark.asyncio
async def test_pr_synchronize_reruns_existing_review():
    repo = Repository(
        id=uuid.uuid4(),
        user_id="user_1",
        name="CogniSketch-Backend",
        auto_review_prs=True,
    )
    existing_review = PRReview(
        id=uuid.uuid4(),
        repository_id=repo.id,
        user_id="user_1",
        pr_number=1,
        pr_title="Old title",
        status="completed",
        summary="Old summary",
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = existing_review
    mock_db.execute.return_value = mock_res

    req = _make_signed_request(
        "pull_request",
        {
            "action": "synchronize",
            "pull_request": {
                "number": 1,
                "title": "feat(COG-1): updated title",
                "html_url": "https://github.com/Sri-dinesh/CogniSketch-Backend/pull/1",
                "body": "COG-1",
                "head": {"ref": "feat/cog-1"},
            },
            "repository": {
                "html_url": "https://github.com/Sri-dinesh/CogniSketch-Backend",
                "full_name": "Sri-dinesh/CogniSketch-Backend",
            },
        },
    )

    with (
        patch.object(settings, "github_webhook_secret", "test_secret"),
        patch(
            "app.modules.github.routes.webhook.claim_webhook_delivery",
            new_callable=AsyncMock,
            return_value=True,
        ),
        patch(
            "app.modules.github.routes.webhook.mark_webhook_delivery",
            new_callable=AsyncMock,
        ),
        patch(
            "app.modules.github.routes.webhook._find_tracked_repository",
            new_callable=AsyncMock,
            return_value=repo,
        ),
        patch(
            "app.modules.review.services.pr_matcher.resolve_requirement_for_pr",
            new_callable=AsyncMock,
            return_value=(None, "unmatched"),
        ),
        patch("app.modules.github.routes.webhook.run_pr_review") as mock_pr_task,
        patch("app.modules.github.routes.webhook._invalidate_repo_caches", new_callable=AsyncMock),
    ):
        res = await github_webhook(req, db=mock_db)

    assert res == {"status": "ok"}
    assert existing_review.status == "queued"
    assert existing_review.summary is None
    assert existing_review.pr_title == "feat(COG-1): updated title"
    mock_pr_task.delay.assert_called_once_with(str(existing_review.id))


@pytest.mark.asyncio
async def test_enqueue_requirement_impact_analysis_only_when_repo_indexed():
    req_id = uuid.uuid4()
    repo_id = uuid.uuid4()
    mock_req = Requirement(
        id=req_id,
        user_id="user_1",
        repository_id=repo_id,
        title="[COG-1] Test",
        text="Body",
        version_number=1,
    )
    pending_repo = Repository(id=repo_id, user_id="user_1", sync_status=SyncStatus.syncing)
    ready_repo = Repository(id=repo_id, user_id="user_1", sync_status=SyncStatus.completed)

    mock_db = AsyncMock()
    mock_db.get = AsyncMock(side_effect=[mock_req, pending_repo, mock_req, ready_repo])

    with patch(
        "app.modules.impact.services.analysis_service.trigger_requirement_analysis",
        new_callable=AsyncMock,
        return_value=MagicMock(created=True),
    ) as mock_trigger:
        res_pending = await enqueue_requirement_impact_analysis(mock_db, "user_1", req_id)
        assert res_pending is None
        mock_trigger.assert_not_called()

        res_ready = await enqueue_requirement_impact_analysis(mock_db, "user_1", req_id)
        assert res_ready is not None
        mock_trigger.assert_awaited_once_with(mock_db, "user_1", req_id, repository_id=repo_id)
