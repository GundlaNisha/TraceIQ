"""Unit tests for Jira Webhook listener, HMAC verification, and drift detection."""

import hashlib
import hmac
import json
import uuid
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from app.modules.jira.models.jira_integration import JiraIntegration
from app.modules.jira.services.jira_service import (
    handle_jira_webhook,
    simulate_jira_webhook_delivery,
)
from app.modules.requirement.models.req import Requirement
from app.modules.audit.models.audit import AuditLog


@pytest.mark.asyncio
async def test_handle_jira_webhook_status_update():
    req = Requirement(
        user_id="user_test_a",
        title="Test Requirement",
        text="Requirement specification text",
        jira_issue_key="TEST-101",
        jira_status="To Do",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [req]
    mock_db.execute.return_value = mock_res

    issue_data = {
        "key": "TEST-101",
        "fields": {
            "summary": "Test Requirement",
            "status": {"name": "In Progress"},
            "priority": {"name": "High"},
        },
    }
    changelog = {
        "items": [
            {"field": "status", "fromString": "To Do", "toString": "In Progress"}
        ]
    }

    res = await handle_jira_webhook(
        db=mock_db,
        event_type="jira:issue_updated",
        issue_data=issue_data,
        changelog=changelog,
    )

    assert res["success"] is True
    assert res["updated"] is True
    assert res["new_status"] == "In Progress"
    assert res["drift_detected"] is False

    assert req.jira_status == "In Progress"
    assert req.jira_priority == "High"
    assert req.jira_synced_at is not None
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_handle_jira_webhook_drift_detection():
    req = Requirement(
        user_id="user_test_a",
        title="Original Requirement Title",
        text="Original requirement text",
        jira_issue_key="DRIFT-202",
        jira_status="In Progress",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [req]
    mock_db.execute.return_value = mock_res

    issue_data = {
        "key": "DRIFT-202",
        "fields": {
            "summary": "Updated Requirement Title from Product",
            "status": {"name": "In Progress"},
        },
    }
    changelog = {
        "items": [
            {
                "field": "summary",
                "fromString": "Original Requirement Title",
                "toString": "Updated Requirement Title from Product",
            }
        ]
    }

    res = await handle_jira_webhook(
        db=mock_db,
        event_type="jira:issue_updated",
        issue_data=issue_data,
        changelog=changelog,
    )

    assert res["success"] is True
    assert res["drift_detected"] is True

    # Verify db.add was called for AuditLog with drift action and valid owner user_id
    added_objects = [call.args[0] for call in mock_db.add.call_args_list]
    drift_logs = [obj for obj in added_objects if isinstance(obj, AuditLog) and obj.action == "jira.drift_detected"]
    sync_logs = [obj for obj in added_objects if isinstance(obj, AuditLog) and obj.action == "jira.webhook_sync"]
    assert len(drift_logs) == 1
    assert drift_logs[0].resource_type == "requirement"
    assert drift_logs[0].user_id == "user_test_a"
    assert len(sync_logs) == 1
    assert sync_logs[0].user_id == "user_test_a"
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_handle_jira_webhook_issue_deleted():
    req = Requirement(
        user_id="user_test_a",
        title="To be deleted",
        text="Text",
        jira_issue_key="DEL-303",
        jira_status="Done",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [req]
    mock_db.execute.return_value = mock_res

    res = await handle_jira_webhook(
        db=mock_db,
        event_type="jira:issue_deleted",
        issue_data={"key": "DEL-303"},
        changelog=None,
    )

    assert res["success"] is True
    assert res.get("action") == "deleted"
    assert req.jira_status == "JIRA_DELETED"
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_webhook_simulation_service():
    secret = "sim_secret_987"
    integration = JiraIntegration(
        user_id="user_test_a",
        jira_domain="https://testorg.atlassian.net",
        jira_email="user@test.com",
        jira_api_token="encrypted_token",
        webhook_secret=secret,
        is_active=True,
    )
    req = Requirement(
        user_id="user_test_a",
        title="Simulation Req",
        text="Req body",
        jira_issue_key="SIM-505",
        jira_status="To Do",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    with patch("app.modules.jira.services.jira_service.get_jira_integration", new_callable=AsyncMock, return_value=integration):
        mock_res = MagicMock()
        mock_res.scalars.return_value.first.return_value = req
        mock_res.scalars.return_value.all.return_value = [req]
        mock_db.execute.return_value = mock_res

        res = await simulate_jira_webhook_delivery(
            db=mock_db,
            user_id="user_test_a",
            workspace_id=None,
        )

        assert res.success is True
        assert res.issue_key == "SIM-505"
        assert res.old_status == "To Do"
        assert res.new_status == "In Progress"
        assert res.matched_requirements == 1


def test_hmac_sha256_signature_computation():
    secret = "webhook_secret_key_12345"
    payload = {"webhookEvent": "jira:issue_updated", "issue": {"key": "PROJ-1"}}
    body_bytes = json.dumps(payload).encode("utf-8")

    computed = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
    header_val = f"sha256={computed}"

    assert header_val.startswith("sha256=")
    assert hmac.compare_digest(f"sha256={computed}", header_val)
    assert hmac.compare_digest(computed, header_val.removeprefix("sha256="))


@pytest.mark.asyncio
async def test_get_or_create_webhook_secret_preserves_existing():
    from app.modules.jira.services.jira_service import get_or_create_webhook_secret

    existing_secret = "stable_existing_secret_123"
    integration = JiraIntegration(
        user_id="user_test_a",
        jira_domain="https://testorg.atlassian.net",
        jira_email="user@test.com",
        jira_api_token="token",
        webhook_secret=existing_secret,
        is_active=True,
    )
    mock_db = AsyncMock()
    with patch("app.modules.jira.services.jira_service.get_jira_integration", new_callable=AsyncMock, return_value=integration):
        res = await get_or_create_webhook_secret(
            db=mock_db,
            user_id="user_test_a",
            workspace_id=None,
            base_url="https://traceiq-backend-881o.onrender.com",
            rotate=False,
        )

        assert res.webhook_secret == existing_secret
        assert res.webhook_url == "https://traceiq-backend-881o.onrender.com/api/v1/jira/webhook"
        # Secret should NOT have changed
        assert integration.webhook_secret == existing_secret


@pytest.mark.asyncio
async def test_get_or_create_webhook_secret_custom_and_rotate():
    from app.core.crypto import decrypt_secret
    from app.modules.jira.services.jira_service import get_or_create_webhook_secret

    initial_secret = "initial_secret_111"
    integration = JiraIntegration(
        user_id="user_test_a",
        jira_domain="https://testorg.atlassian.net",
        jira_email="user@test.com",
        jira_api_token="token",
        webhook_secret=initial_secret,
        is_active=True,
    )
    mock_db = AsyncMock()
    with patch("app.modules.jira.services.jira_service.get_jira_integration", new_callable=AsyncMock, return_value=integration):
        # 1. Custom secret
        res_custom = await get_or_create_webhook_secret(
            db=mock_db,
            user_id="user_test_a",
            workspace_id=None,
            base_url="https://traceiq-backend-881o.onrender.com",
            custom_secret="my_pasted_jira_secret_999",
        )
        assert res_custom.webhook_secret == "my_pasted_jira_secret_999"
        assert integration.webhook_secret.startswith("enc:v1:")
        assert decrypt_secret(integration.webhook_secret) == "my_pasted_jira_secret_999"

        # 2. Rotate secret
        res_rotated = await get_or_create_webhook_secret(
            db=mock_db,
            user_id="user_test_a",
            workspace_id=None,
            base_url="https://traceiq-backend-881o.onrender.com",
            rotate=True,
        )
        assert res_rotated.webhook_secret != "my_pasted_jira_secret_999"
        assert len(res_rotated.webhook_secret) > 20


@pytest.mark.asyncio
async def test_webhook_issue_created_auto_imports_requirement():
    from app.modules.jira.services.jira_service import handle_jira_webhook
    from app.modules.repository.models.repo import Repository

    ws_id = uuid.uuid4()
    repo_id = uuid.uuid4()
    proj_id = uuid.uuid4()
    mock_repo = Repository(id=repo_id, user_id="user_test_a", workspace_id=ws_id)
    integration = JiraIntegration(
        user_id="user_test_a",
        workspace_id=ws_id,
        jira_domain="https://testorg.atlassian.net",
        jira_email="user@test.com",
        jira_api_token="token",
        is_active=True,
    )
    created_req = Requirement(
        id=uuid.uuid4(),
        user_id="user_test_a",
        repository_id=repo_id,
        workspace_id=ws_id,
        title="[COG-1] Validate Base64",
        text="Details",
        version_number=1,
        jira_issue_key="COG-1",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_res

    mock_client = MagicMock()
    mock_client.get_issue = AsyncMock(
        return_value={
            "id": "10033",
            "key": "COG-1",
            "summary": "Validate Base64",
            "url": "https://testorg.atlassian.net/browse/COG-1",
            "status": "To Do",
            "priority": "Medium",
            "issue_type": "Story",
            "description_markdown": "Details",
        }
    )

    with (
        patch("app.modules.jira.services.jira_service._resolve_auto_import_target", new_callable=AsyncMock, return_value=(mock_repo, proj_id)),
        patch("app.modules.jira.services.jira_service.get_active_jira_client", new_callable=AsyncMock, return_value=(mock_client, integration)),
        patch("app.modules.jira.services.jira_service._upsert_jira_requirement", new_callable=AsyncMock, return_value=created_req),
    ):
        res = await handle_jira_webhook(
            db=mock_db,
            event_type="jira:issue_created",
            issue_data={
                "id": "10033",
                "key": "COG-1",
                "fields": {"summary": "Validate Base64", "project": {"key": "COG", "name": "CogniSketch"}},
            },
            changelog=None,
            integration=integration,
        )

        assert res["success"] is True
        assert res["action"] == "auto_imported"
        assert res["matched_requirements"] == 1
        assert created_req.project_id == proj_id
        mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_sync_all_auto_imports_new_issues_from_any_space():
    from app.modules.jira.services.jira_service import sync_all_jira_requirements
    from app.modules.repository.models.repo import Repository

    ws_id = uuid.uuid4()
    repo_id = uuid.uuid4()
    proj_id = uuid.uuid4()
    mock_repo = Repository(id=repo_id, user_id="user_test_a", workspace_id=ws_id)
    created_req = Requirement(
        id=uuid.uuid4(),
        user_id="user_test_a",
        repository_id=repo_id,
        workspace_id=ws_id,
        title="[COG-2] Health Indicator",
        text="Body",
        version_number=1,
        jira_issue_key="COG-2",
    )

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_res

    mock_client = MagicMock()
    mock_client.search_issues = AsyncMock(
        return_value={
            "issues": [
                {
                    "id": "10034",
                    "key": "COG-2",
                    "summary": "Health Indicator",
                    "project_key": "COG",
                    "project_name": "CogniSketch",
                }
            ]
        }
    )
    mock_client.get_issues_by_keys = AsyncMock(
        return_value={
            "COG-2": {
                "id": "10034",
                "key": "COG-2",
                "summary": "Health Indicator",
                "url": "https://testorg.atlassian.net/browse/COG-2",
                "status": "To Do",
                "priority": "Medium",
                "issue_type": "Story",
                "description_markdown": "Body",
            }
        }
    )
    mock_integ = MagicMock(is_active=True)

    with (
        patch("app.modules.jira.services.jira_service.get_jira_integration", new_callable=AsyncMock, return_value=mock_integ),
        patch("app.modules.jira.services.jira_service.get_active_jira_client", new_callable=AsyncMock, return_value=(mock_client, mock_integ)),
        patch("app.modules.jira.services.jira_service._resolve_auto_import_target", new_callable=AsyncMock, return_value=(mock_repo, proj_id)),
        patch("app.modules.jira.services.jira_service._upsert_jira_requirement", new_callable=AsyncMock, return_value=created_req),
        patch("app.core.cache.cache.get", new_callable=AsyncMock, return_value=None),
        patch("app.core.cache.cache.set", new_callable=AsyncMock, return_value=True),
    ):
        res = await sync_all_jira_requirements(db=mock_db, user_id="user_test_a", workspace_id=ws_id, force=True)

        assert res.updated == 1
        assert res.updated_keys == ["COG-2"]
        assert "Auto-imported 1 new" in res.message
        assert created_req.project_id == proj_id


