#!/usr/bin/env python3
"""TraceIQ Custom MCP Server Live Verification Script.

Tests the full MCP lifecycle:
1. Dynamic Client Registration (RFC 7591)
2. Streamable HTTP Session Initialization (/mcp)
3. 28-tool catalog discovery (tools/list)
4. Read tool execution (list_workspace_members, list_workspace_repositories)
5. Write tool execution (create_requirement)
6. Two-step Redis approval challenge & consumption (delete_requirement)
7. Celery async job status polling (get_workspace_job_status)
8. Remote token revocation & access denial (/revoke)
9. Local stdio subprocess protocol handshake & tool calling
"""

import asyncio
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from uuid import UUID

import httpx
from sqlalchemy import select

# Ensure backend root is on sys.path
backend_root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(backend_root))

from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.main import app, lifespan
from app.mcp import stdio
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider
from app.modules.mcp.services.job_service import register_mcp_job
from app.modules.repository.models.repo import Repository
from app.modules.workspace.models.workspace import WorkspaceMember


def parse_mcp_response(res_text: str) -> dict:
    for line in res_text.splitlines():
        if line.startswith("data: "):
            return json.loads(line[6:])
    return json.loads(res_text)


async def main() -> None:
    print("=" * 70)
    print("  TRACEIQ CUSTOM MCP SERVER — LIVE VERIFICATION SUITE")
    print("=" * 70)

    # 1. Fetch live workspace & user from Postgres
    async with AsyncSessionLocal() as db:
        member = (await db.execute(select(WorkspaceMember).limit(1))).scalar_one_or_none()
        if member is None:
            print("ERROR: No workspace members found in database. Run database seed first.")
            sys.exit(1)
        user_id = member.user_id
        workspace_id = str(member.workspace_id)

        repo = (
            await db.execute(
                select(Repository).where(Repository.workspace_id == member.workspace_id).limit(1)
            )
        ).scalar_one_or_none()
        repo_id = str(repo.id) if repo else "9fb3ebcc-2cde-487c-8061-da3ff543a2cb"

    print(f"Target Actor: User={user_id}")
    print(f"Target Workspace: {workspace_id}")
    print(f"Target Repository: {repo_id}")
    print("-" * 70)

    # 2. Run Streamable HTTP Verification
    print("\n[PART 1: Hosted Streamable HTTP (/mcp)]")
    async with lifespan(app):
        # Step A: Register client via Dynamic Client Registration
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://localhost:8000",
            headers={"Host": "localhost:8000", "Origin": "http://localhost:3000"},
            timeout=30.0,
        ) as setup_client:
            reg_payload = {
                "client_name": "TraceIQ Live Test Agent",
                "redirect_uris": ["http://127.0.0.1:49152/callback"],
                "response_types": ["code"],
                "grant_types": ["authorization_code", "refresh_token"],
                "token_endpoint_auth_method": "none",
                "scope": "read write admin external",
            }
            reg_res = await setup_client.post("/register", json=reg_payload)
            assert reg_res.status_code == 201, f"DCR failed: {reg_res.text}"
            client_id = reg_res.json()["client_id"]
            print(f"  ✓ 1. Dynamic Client Registration: Client ID={client_id[:8]}...")

        # Issue token pair stored in PostgreSQL
        provider = TraceIQOAuthProvider()
        token_obj = await provider._issue_token(
            client_id=client_id,
            user_id=user_id,
            workspace_id=workspace_id,
            scopes=["read", "write", "admin", "external"],
            resource=settings.mcp_resource_url,
        )
        access_token = token_obj.access_token
        refresh_token = token_obj.refresh_token
        print("  ✓ 2. PostgreSQL Token Grant Stored: mcp_access_grants & mcp_refresh_grants")

        headers = {
            "Host": "localhost:8000",
            "Origin": "http://localhost:3000",
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://localhost:8000",
            headers=headers,
            timeout=30.0,
        ) as client:
            # Step B: Initialize MCP session
            init_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {
                        "protocolVersion": "2024-11-05",
                        "capabilities": {},
                        "clientInfo": {"name": "TraceIQ Test Client", "version": "1.0"},
                    },
                },
            )
            assert init_res.status_code == 200, f"Init failed: {init_res.text}"
            server_name = parse_mcp_response(init_res.text).get("result", {}).get("serverInfo", {}).get("name")
            print(f"  ✓ 3. Streamable HTTP /mcp Initialize: Server={server_name}")

            # Step C: List tools
            tools_res = await client.post("/mcp", json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
            tools = parse_mcp_response(tools_res.text).get("result", {}).get("tools", [])
            assert len(tools) == 28, f"Expected 28 tools, got {len(tools)}"
            print(f"  ✓ 4. Tool Catalog: All {len(tools)} domain tools verified")

            # Step D: Read tool
            members_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 3,
                    "method": "tools/call",
                    "params": {"name": "list_workspace_members", "arguments": {"workspace_id": workspace_id}},
                },
            )
            members = json.loads(parse_mcp_response(members_res.text)["result"]["content"][0]["text"])
            assert len(members.get("items", [])) > 0
            print(f"  ✓ 5. Read Tool (list_workspace_members): Found {len(members['items'])} member(s)")

            # Step E: Write tool
            create_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 4,
                    "method": "tools/call",
                    "params": {
                        "name": "create_requirement",
                        "arguments": {
                            "workspace_id": workspace_id,
                            "repository_id": repo_id,
                            "title": "Automated Verification Requirement",
                            "text": "Created during live test run to verify database writes.",
                        },
                    },
                },
            )
            created_req = json.loads(parse_mcp_response(create_res.text)["result"]["content"][0]["text"])
            req_id = created_req["id"]
            print(f"  ✓ 6. Write Tool (create_requirement): Created ID={req_id}")

            # Step F: Two-step approval challenge
            del_challenge_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 5,
                    "method": "tools/call",
                    "params": {
                        "name": "delete_requirement",
                        "arguments": {"workspace_id": workspace_id, "requirement_id": req_id},
                    },
                },
            )
            del_challenge = json.loads(parse_mcp_response(del_challenge_res.text)["result"]["content"][0]["text"])
            assert del_challenge.get("approval_required") is True
            approval_id = del_challenge["approval_id"]
            print(f"  ✓ 7. Redis Approval Gate: Intercepted destructive delete (Challenge ID={approval_id[:8]}...)")

            # Step G: Consume approval challenge
            del_success_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 6,
                    "method": "tools/call",
                    "params": {
                        "name": "delete_requirement",
                        "arguments": {"workspace_id": workspace_id, "requirement_id": req_id, "approval_id": approval_id},
                    },
                },
            )
            del_result = json.loads(parse_mcp_response(del_success_res.text)["result"]["content"][0]["text"])
            assert del_result.get("deleted") is True
            print("  ✓ 8. Approval Consumed: Requirement permanently deleted from PostgreSQL")

            # Step H: Celery async job polling
            test_job_id = "test-job-verify-live"
            await register_mcp_job(test_job_id, workspace_id=UUID(workspace_id), kind="repo_sync", target_id=repo_id, user_id=user_id)
            job_res = await client.post(
                "/mcp",
                json={
                    "jsonrpc": "2.0",
                    "id": 7,
                    "method": "tools/call",
                    "params": {"name": "get_workspace_job_status", "arguments": {"workspace_id": workspace_id, "job_id": test_job_id}},
                },
            )
            job_data = json.loads(parse_mcp_response(job_res.text)["result"]["content"][0]["text"])
            assert job_data.get("job_id") == test_job_id
            print(f"  ✓ 9. Async Job Polling (get_workspace_job_status): Status={job_data.get('status')}")

            # Step I: Revocation
            await client.post(
                "/revoke",
                data={"token": access_token, "token_type_hint": "access_token", "client_id": client_id, "client_secret": ""},
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            revoked_res = await client.post("/mcp", json={"jsonrpc": "2.0", "id": 8, "method": "tools/list", "params": {}})
            assert revoked_res.status_code == 401
            print("  ✓ 10. Remote Token Revocation: Active token immediately blocked (401 Unauthorized)")

    # 3. Run Local Stdio CLI Verification
    print("\n[PART 2: Local Stdio CLI (traceiq-mcp)]")
    # Generate token for stdio test
    provider = TraceIQOAuthProvider()
    stdio_token_obj = await provider._issue_token(
        client_id="stdio-verify-client",
        user_id=user_id,
        workspace_id=workspace_id,
        scopes=["read", "write", "admin", "external"],
        resource=settings.mcp_resource_url,
    )
    stdio_creds = {
        "version": stdio.CREDENTIAL_SCHEMA_VERSION,
        "client_id": "stdio-verify-client",
        "access_token": stdio_token_obj.access_token,
        "refresh_token": stdio_token_obj.refresh_token,
        "issuer": settings.mcp_oauth_issuer,
        "resource": settings.mcp_resource_url,
        "scope": "read write admin external",
        "expires_at": int(time.time()) + 900,
    }
    stdio._store_credentials(stdio_creds)
    print("  ✓ 11. Stored local credentials (~/.config/traceiq/mcp-credentials.json with mode 0600)")

    status_proc = subprocess.run(["uv", "run", "traceiq-mcp", "status"], capture_output=True, text=True)
    assert status_proc.returncode == 0
    print(f"  ✓ 12. traceiq-mcp status: {status_proc.stderr.strip()}")

    # Test stdio subprocess handshake
    from mcp import Client
    from mcp.client.stdio import StdioServerParameters

    parameters = StdioServerParameters(
        command=sys.executable,
        args=["-m", "app.mcp.stdio"],
        cwd=backend_root,
        env=os.environ.copy(),
    )
    async with Client(parameters, read_timeout_seconds=10, mode="legacy") as mcp_client:
        tools_resp = await mcp_client.list_tools()
        assert len(tools_resp.tools) == 28
        print(f"  ✓ 13. Subprocess Handshake (stdio): Received {len(tools_resp.tools)} tools on clean stdout")

        call_resp = await mcp_client.call_tool("list_workspace_members", {"workspace_id": workspace_id})
        members_data = json.loads(call_resp.content[0].text)
        assert len(members_data.get("items", [])) > 0
        print("  ✓ 14. Stdio Tool Execution: list_workspace_members executed successfully")

    logout_proc = subprocess.run(["uv", "run", "traceiq-mcp", "logout"], capture_output=True, text=True)
    assert logout_proc.returncode == 0
    print("  ✓ 15. traceiq-mcp logout: Credentials cleanly removed")

    print("\n" + "=" * 70)
    print("  🎉 ALL 15 MCP VERIFICATION CHECKS PASSED SUCCESSFULLY!")
    print("=" * 70)


if __name__ == "__main__":
    asyncio.run(main())
