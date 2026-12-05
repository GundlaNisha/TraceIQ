from uuid import uuid4

import pytest
from mcp import Client

from app.mcp.server import create_mcp_server

EXPECTED_TOOLS = {
    "list_workspace_repositories",
    "sync_workspace_repository",
    "reindex_workspace_repository",
    "list_workspace_requirements",
    "create_requirement",
    "update_requirement",
    "delete_requirement",
    "list_workspace_traceability",
    "trigger_impact_analysis",
    "get_impact_analysis_status",
    "delete_impact_analysis",
    "search_jira_issues",
    "import_jira_issue",
    "sync_jira_requirement",
    "transition_jira_issue",
    "post_jira_comment",
    "list_workspace_pr_reviews",
    "trigger_pr_review",
    "post_pr_review_comment_to_github",
    "list_workspace_members",
    "invite_workspace_member",
    "update_workspace_member_role",
    "remove_workspace_member",
    "list_agent_sessions",
    "create_agent_session",
    "send_agent_message",
    "decide_agent_approval",
    "get_workspace_job_status",
    "search_workspace_code",
    "read_repository_file",
    "list_workspace_projects",
    "list_project_documents",
    "sync_all_jira_issues",
    "get_workspace_pr_review",
}


@pytest.mark.anyio
async def test_server_registers_the_protected_read_only_tool() -> None:
    async with Client(create_mcp_server()) as client:
        result = await client.list_tools()

    assert {tool.name for tool in result.tools} == EXPECTED_TOOLS


@pytest.mark.anyio
async def test_repository_tool_rejects_missing_access_token() -> None:
    async with Client(create_mcp_server()) as client:
        result = await client.call_tool(
            "list_workspace_repositories", {"workspace_id": str(uuid4())}
        )

    assert result.is_error
