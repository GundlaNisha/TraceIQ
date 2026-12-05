import os
import sys
from pathlib import Path

import pytest
from mcp import Client
from mcp.client.stdio import StdioServerParameters


@pytest.mark.anyio
async def test_stdio_process_keeps_stdout_protocol_clean(tmp_path: Path) -> None:
    environment = os.environ.copy()
    environment.update(
        {
            "ENVIRONMENT": "test",
            "MCP_SERVER_ENABLED": "false",
            "TRACEIQ_MCP_TOKEN": "",
            "TRACEIQ_MCP_TOKEN_FILE": "",
            "XDG_CONFIG_HOME": str(tmp_path),
            "PYTHON_KEYRING_BACKEND": "keyring.backends.null.Keyring",
        }
    )
    parameters = StdioServerParameters(
        command=sys.executable,
        args=["-m", "app.mcp.stdio"],
        cwd=Path(__file__).resolve().parents[2],
        env=environment,
    )

    async with Client(parameters, read_timeout_seconds=5, mode="legacy") as client:
        tools = await client.list_tools()

    assert {tool.name for tool in tools.tools} == {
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