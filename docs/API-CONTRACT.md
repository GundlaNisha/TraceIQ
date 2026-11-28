# TraceIQ — REST API Contract & Specification

**Version:** 2.0 (Post-Jira Sync, RBAC Workspaces, GitHub CI Checks & Correlation)  
**Base URL:** `http://localhost:8000` (Local) / `https://api.traceiq.dev` (Production)  
**Standard Headers:**
- `Authorization: Bearer <clerk_jwt>` (Required for all protected endpoints)
- `X-Workspace-Id: <workspace_uuid>` (Optional; scopes operations to active workspace, defaults to Personal)
- `Content-Type: application/json`

---

## 1. Authentication & Workspaces

### `GET /api/v1/auth/me`
Returns the authenticated user profile synced from Clerk.
```json
{
  "id": "usr_94a2b1c",
  "email": "lead@company.com",
  "name": "Sarah Connor",
  "avatar_url": "https://img.clerk.com/...",
  "created_at": "2026-07-20T10:00:00Z"
}
```

### `GET /api/v1/workspaces`
Lists Personal and collaborative Team Workspaces accessible to the user with their active role (`Owner`, `Admin`, `Member`, `Viewer`).
```json
[
  {
    "id": "ws_personal_1",
    "name": "Personal Workspace",
    "slug": "personal-sarah",
    "is_personal": true,
    "role": "Owner",
    "created_at": "2026-07-20T10:00:00Z"
  },
  {
    "id": "ws_team_infra",
    "name": "Core Infrastructure",
    "slug": "core-infra",
    "is_personal": false,
    "role": "Admin",
    "created_at": "2026-08-01T12:00:00Z"
  }
]
```

### `POST /api/v1/workspaces`
Create a new collaborative Team Workspace.
* **Body:** `{ "name": "Payment Platform" }`
* **Response:** Created workspace object with `role: "Owner"`.

### `POST /api/v1/workspaces/{id}/invite`
Generates a secure, expiring tokenized invite URL for team member onboarding (`/join/[token]`). Requires admin+.
* **Body:** `{ "email": "teammate@company.com", "role": "member" }`
* **Response:**
```json
{
  "id": "c1f7b0f6-9f8d-4e92-9c12-3456789abcde",
  "workspace_id": "8a7b6c5d-4e3f-2a1b-0c9d-8e7f6a5b4c3d",
  "email": "teammate@company.com",
  "role": "member",
  "token": "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
  "invited_by": "user_2k123456",
  "accepted_at": null,
  "expires_at": "2026-10-04T12:00:00Z",
  "created_at": "2026-09-27T12:00:00Z"
}
```

### `GET /api/v1/workspaces/join/{token}` (or `/invites/{token}/preview`)
Idempotent preview of an invitation before accepting or declining. Works with or without authentication.
* **Response:**
```json
{
  "workspace_id": "8a7b6c5d-4e3f-2a1b-0c9d-8e7f6a5b4c3d",
  "workspace_name": "Payment Platform",
  "workspace_slug": "payment-platform",
  "workspace_description": "Core payments and ledger",
  "email": "teammate@company.com",
  "role": "member",
  "invited_by_name": "Sarah Connor",
  "invited_by_email": "sarah@company.com",
  "created_at": "2026-09-27T12:00:00Z",
  "expires_at": "2026-10-04T12:00:00Z",
  "is_expired": false,
  "already_accepted": false,
  "is_current_user_member": false,
  "current_user_role": null
}
```

### `POST /api/v1/workspaces/join/{token}/accept` (or `POST /join/{token}`)
Explicitly accepts the invitation. Requires authenticated user. Adds user to workspace members.
* **Response:** `WorkspaceResponse`

### `POST /api/v1/workspaces/join/{token}/decline`
Explicitly declines and invalidates the invitation token.
* **Response:** `{ "status": "success", "message": "Invitation declined successfully" }`

### `DELETE /api/v1/workspaces/{workspace_id}/invites/{invite_id}`
Admin/Owner revokes a pending invitation.
* **Response:** `204 No Content`


---

## 2. Repositories & AST Indexing

### `GET /api/v1/repositories`
Lists connected repositories. Supports `?all=true` or automatically filtered by `X-Workspace-Id`.
```json
[
  {
    "id": "repo_123",
    "name": "enterprise-api",
    "repo_url": "https://github.com/org/enterprise-api",
    "default_branch": "main",
    "sync_status": "completed",
    "ast_symbols_count": 4820,
    "workspace_id": "ws_team_infra",
    "auto_review_enabled": true,
    "created_at": "2026-08-10T09:00:00Z"
  }
]
```
`sync_status` enum: `pending | syncing | completed | failed`

### `POST /api/v1/repositories`
Connects repository and kicks off background Tree-sitter AST parsing and Gemini vector embedding.
* **Body:** `{ "repo_url": "https://github.com/org/enterprise-api", "workspace_id": "ws_team_infra" }`
* **Response:** Created repository object with `sync_status: "pending"`.

### `POST /api/v1/repositories/{id}/sync`
Manually trigger re-indexing and AST code graph construction.
* **Response:** `202 Accepted` with `{ "message": "Repository indexing scheduled." }`

### `PATCH /api/v1/repositories/{id}/settings`
Update repository configuration (e.g. enable/disable automated PR reviews, transfer between workspaces).
* **Body:** `{ "auto_review_enabled": true, "target_workspace_id": "ws_new_id" }`

---

## 3. Product Requirements & Blast Radius Analysis

### `GET /api/v1/requirements`
List requirements with linked Jira ticket keys, versions, and blast radius status.
```json
[
  {
    "id": "req_84",
    "title": "Migrate Token Decoder to RS256 with Redis Revocation",
    "text": "### Acceptance Criteria\n1. Tokens must use RS256 signatures...",
    "repository_id": "repo_123",
    "jira_key": "PROD-104",
    "version_number": 3,
    "last_analyzed_at": "2026-09-20T14:00:00Z",
    "updated_at": "2026-09-20T14:00:00Z"
  }
]
```

### `GET /api/v1/requirements/{id}/versions`
Fetch historical revisions of a requirement specification.
```json
[
  { "version_number": 1, "text": "Initial draft...", "created_at": "2026-09-18T10:00:00Z" },
  { "version_number": 2, "text": "Added Redis revocation requirement...", "created_at": "2026-09-19T11:00:00Z" }
]
```

### `POST /api/v1/requirements/{id}/analyze`
Triggers asynchronous 2-hop graph blast radius analysis job.
* **Response:** `202 Accepted` with `{ "job_id": "job_99a8b" }`

### `GET /api/v1/analysis/jobs/{job_id}`
Poll blast radius computation progress.
```json
{
  "id": "job_99a8b",
  "status": "completed",
  "progress": 100,
  "requirement_id": "req_84",
  "repository_id": "repo_123",
  "created_at": "2026-09-20T14:01:00Z"
}
```

### `GET /api/v1/analysis/{analysis_id}`
Full blast radius result with risk scoring and 2-hop call chains.
```json
{
  "id": "analysis_55c",
  "job_id": "job_99a8b",
  "risk_level": "HIGH",
  "risk_score": 88,
  "summary": "Modifying JWTDecoder impacts 4 downstream callers across 2 graph hops.",
  "impacted_files": {
    "files": [
      {
        "file_path": "backend/app/ai/jwt.py",
        "role": "seed",
        "confidence": 0.94,
        "risk_level": "high",
        "reasoning": "Seed modification in token decode logic."
      },
      {
        "file_path": "backend/app/modules/auth/guard.py",
        "role": "hop_1",
        "confidence": 0.89,
        "risk_level": "high",
        "reasoning": "Direct caller in AuthMiddleware.dispatch."
      },
      {
        "file_path": "backend/app/db/session.py",
        "role": "hop_1",
        "confidence": 0.85,
        "risk_level": "medium",
        "reasoning": "SessionStore.revoke_token handles Redis blacklist TTL."
      }
    ]
  }
}
```

---

## 4. Sub-15ms Hybrid Code Search (RRF)

### `GET /api/v1/search/code?q={query}&repo_id={repo_id}&limit=10`
Executes fused 3-signal search across dense vectors, full-text tsvectors, and AST symbols.
```json
[
  {
    "file_path": "backend/app/ai/jwt.py",
    "symbol_name": "JWTDecoder.verify_token",
    "match_type": "semantic",
    "score": 0.048,
    "snippet": "async def verify_token(token: str) -> TokenPayload: ...",
    "language": "python"
  }
]
```

---

## 5. Automated Pull Request Review Engine

### `GET /api/v1/pr-reviews`
Lists automated PR reviews for connected repositories.
```json
[
  {
    "id": "rev_771",
    "repository_id": "repo_123",
    "pr_number": 342,
    "pr_title": "feat(auth): Migrate Token Claims to v2 RS256",
    "verdict": "changes_requested",
    "summary": "PR modifies token format but fails to invoke Redis revocation store.",
    "requirement_id": "req_84",
    "requirement_title": "[PROD-104] Migrate Token Claims to v2 RS256",
    "requirement_jira_issue_key": "PROD-104",
    "requirement_jira_status": "In Review",
    "requirement_version_number": 2,
    "created_at": "2026-09-20T14:30:00Z"
  }
]
```

### `GET /api/v1/pr-reviews/{id}/diff`
Returns structured per-file diff patches and parsed modifications.

### `GET /api/v1/pr-reviews/{id}/findings`
Line-level findings with requirement gap explanations.
```json
[
  {
    "file_path": "backend/app/ai/jwt.py",
    "line_number": 45,
    "severity": "high",
    "title": "Unaddressed Requirement Gap",
    "message": "RS256 verification added, but SessionStore.revoke_token is not called on logout.",
    "requirement_gap": "Requirement Acceptance Criteria #2: Expired/revoked tokens must be blacklisted in Redis."
  }
]
```

### `POST /api/v1/pr-reviews/{id}/rerun`
Re-runs AI code review on demand using latest commits or adjusted requirement context.

---

## 6. GitHub CI Checks, Actions & Blast-Radius Correlation (NEW)

### `GET /api/v1/github/pull-requests/checks?repo_id={repo_id}&pr_number={pr_number}`
Fetches normalized live CI check runs for a pull request's head commit.
```json
{
  "total": 3,
  "completed": 3,
  "success": 2,
  "failure": 1,
  "pending": 0,
  "overall": "failure",
  "head_sha": "a1b2c3d",
  "checks": [
    {
      "id": 892014,
      "name": "test / backend-unit-tests",
      "status": "completed",
      "conclusion": "failure",
      "bucket": "failure",
      "duration_s": 42,
      "html_url": "https://github.com/org/enterprise-api/actions/runs/12345/job/67890",
      "app": {
        "name": "GitHub Actions",
        "slug": "github-actions"
      }
    },
    {
      "id": 892015,
      "name": "lint / flake8",
      "status": "completed",
      "conclusion": "success",
      "bucket": "success",
      "duration_s": 14,
      "html_url": "https://github.com/org/enterprise-api/actions/runs/12345/job/67891",
      "app": {
        "name": "GitHub Actions",
        "slug": "github-actions"
      }
    }
  ]
}
```
`overall` enum: `success | failure | pending | unknown`

### `GET /api/v1/github/pull-requests/ci-correlation?review_id={review_id}`
Correlates failing GitHub CI checks with predicted blast-radius files from impact analysis.
```json
{
  "ci": {
    "total": 3,
    "failure": 1,
    "overall": "failure"
  },
  "impacted_files": [
    {
      "file_path": "backend/app/ai/jwt.py",
      "confidence": 0.94,
      "risk_level": "high"
    },
    {
      "file_path": "backend/app/modules/auth/guard.py",
      "confidence": 0.89,
      "risk_level": "high"
    }
  ],
  "correlation": {
    "verdict": "in_scope",
    "in_blast_radius": [
      {
        "check_name": "test / backend-unit-tests",
        "matched_files": ["backend/app/ai/jwt.py", "backend/app/modules/auth/guard.py"],
        "html_url": "https://github.com/org/enterprise-api/actions/runs/12345/job/67890"
      }
    ],
    "unrelated": []
  }
}
```
`correlation.verdict` enum:
- `clean`: All CI checks passing (green).
- `in_scope`: One or more failing checks directly overlap files/modules in TraceIQ's predicted blast radius.
- `unrelated`: CI failures are outside the predicted impact radius (e.g. global lint error, flaky infra).

### `GET /api/v1/github/pull-requests/actions?repo_id={repo_id}`
Repository-wide GitHub Actions run history, MTTR, and workflow reliability metrics.
```json
{
  "total": 20,
  "completed": 19,
  "success": 16,
  "failure": 3,
  "pending": 1,
  "success_rate": 84,
  "avg_duration_s": 128,
  "by_workflow": {
    "CI / Unit & Integration Tests": {
      "total": 12,
      "success": 10,
      "failure": 2,
      "streak": 4,
      "streak_type": "passing",
      "last_rate": 83
    }
  },
  "reliability": {
    "mttr_s": 320,
    "recovered_episodes": 2,
    "open_failures": ["Deploy / Staging"],
    "flaky_workflows": [
      {
        "name": "CI / Unit & Integration Tests",
        "recoveries": 2
      }
    ]
  },
  "runs": [
    {
      "id": 987654,
      "name": "CI / Unit & Integration Tests",
      "branch": "main",
      "event": "push",
      "status": "completed",
      "conclusion": "success",
      "bucket": "success",
      "duration_s": 115,
      "created_at": "2026-09-25T14:10:00Z",
      "actor": "sridinesh",
      "html_url": "https://github.com/org/enterprise-api/actions/runs/987654"
    }
  ]
}
```

---

## 7. Jira Bidirectional Synchronization & Webhooks

### `GET /api/v1/jira/config`
Check whether Jira Cloud is connected to the active workspace (token is masked).

### `POST /api/v1/jira/config`
Save Jira Cloud connection (`host`, `email`, `api_token`). Validates credentials against Jira REST API v3 before persisting.

### `GET /api/v1/jira/issues`
Search and list Jira issues using `/rest/api/3/search/jql` (with automatic Server `/search` fallback), up to `100` items per query.

### `POST /api/v1/jira/import-batch`
Batch-import and deduplicate (`repository_id`, `jira_issue_key`) up to `100` Jira issues cleanly.

### `POST /api/v1/jira/requirements/sync-all`
Batch auto-sync all Jira-linked requirements in the active workspace in one upstream `key IN (...)` query, appending new `RequirementVersion` snapshots when titles or descriptions change.

### `POST /api/v1/jira/webhook/test`
Test inbound webhook delivery and status transitions.
* **Body:** `{ "issue_key": "PROD-104", "target_status": "In Progress" }`
* **Response:** `{ "status": "delivered", "verified": true, "signature_algorithm": "HMAC-SHA256" }`

### `GET /api/v1/jira/transitions?issue_key={issue_key}`
Fetch valid next status transitions for a Jira ticket (e.g. *In Progress*, *In Review*, *Done*).

### `POST /api/v1/jira/transition`
Transition Jira issue status with an optional automated comment.
* **Body:**
```json
{
  "issue_key": "PROD-104",
  "transition_id": "31",
  "comment": "TraceIQ: Blast radius analysis completed (Risk: HIGH). Moving ticket to In Progress."
}
```

### `POST /api/v1/jira/comment`
Post an ADF-formatted comment summarizing blast radius or PR review findings to a Jira issue.
* **Body:** `{ "issue_key": "PROD-104", "markdown": "### Blast Radius Analysis\n4 impacted files..." }`

---

## 8. Continuous Traceability Matrix

### `GET /api/v1/traceability`
Retrieves end-to-end traceability matrix mapping product requirements &rarr; blast radius results &rarr; PR reviews &rarr; Jira tickets with an overall repository compliance health score.
```json
{
  "compliance_score": 94.2,
  "total_requirements": 18,
  "verified_requirements": 17,
  "drift_detected_count": 0,
  "records": [
    {
      "requirement_id": "req_84",
      "title": "Migrate Token Decoder to RS256",
      "jira_key": "PROD-104",
      "risk_level": "HIGH",
      "pr_number": 342,
      "pr_verdict": "changes_requested",
      "ci_status": "failure",
      "compliance_status": "verified"
    }
  ]
}
```

---

## 9. Model Context Protocol (MCP) & OAuth 2.1 Specification

TraceIQ provides a first-class Model Context Protocol (MCP) server that enables external AI coding agents (Antigravity CLI `agy`, Claude Desktop, Cursor, Cline, Windsurf) to securely inspect and orchestrate TraceIQ workspace assets over Streamable HTTP and stdio transports.

All MCP interactions are governed by OAuth 2.1, RFC 9728 (OAuth Protected Resource Metadata), RFC 8414 (OAuth Authorization Server Metadata), RFC 7591 (Dynamic Client Registration), RFC 7636 (PKCE with S256), and cryptographic RS256 JWT validation.

### 9.1 Protocol Architecture & Handshake Flow

```
Agent Client (e.g., agy)             TraceIQ Backend                    TraceIQ Web Frontend
       │                                   │                                     │
       │─── 1. GET /.well-known/oauth ────▶│                                     │
       │    -protected-resource metadata   │                                     │
       │◀── Protected Resource JSON ───────│                                     │
       │                                   │                                     │
       │─── 2. GET /.well-known/oauth ────▶│                                     │
       │    -authorization-server          │                                     │
       │◀── Auth Server Metadata JSON ─────│                                     │
       │                                   │                                     │
       │─── 3. POST /register (DCR) ──────▶│                                     │
       │    RFC 7591 dynamic client        │                                     │
       │◀── 201 { client_id, ... } ────────│                                     │
       │                                   │                                     │
       │─── 4. GET /authorize (PKCE S256) ─▶│                                     │
       │                                   │─── Redirect to /mcp/authorize ─────▶│
       │                                   │    Consent Screen                   │
       │                                   │                                     │
       │                                   │◀── POST /oauth/authorize/complete ──│
       │                                   │    User approves workspace/scopes   │
       │◀── Redirect with ?code=&state= ───│                                     │
       │                                   │                                     │
       │─── 5. POST /token ───────────────▶│                                     │
       │    exchange code + verifier       │                                     │
       │◀── 200 { access_token (RS256) } ──│                                     │
       │                                   │                                     │
       │─── 6. POST /mcp (JSON-RPC) ──────▶│                                     │
       │    Authorization: Bearer <token>  │ (Streamable HTTP / SSE transport)   │
       │◀── 200 JSON-RPC Response / SSE ───│                                     │
```

---

### 9.2 OAuth Discovery & Metadata Endpoints

#### `GET /.well-known/oauth-protected-resource` (RFC 9728)
Returns metadata describing the protected MCP resource.
* **Response `200 OK`**:
```json
{
  "resource": "https://api.traceiq.dev",
  "authorization_servers": ["https://api.traceiq.dev"],
  "scopes_supported": ["read", "write", "admin", "external"],
  "bearer_methods_supported": ["header"],
  "resource_documentation": "https://docs.traceiq.dev/mcp"
}
```

#### `GET /.well-known/oauth-authorization-server` (RFC 8414)
Returns metadata describing TraceIQ's integrated OAuth 2.1 authorization server.
* **Response `200 OK`**:
```json
{
  "issuer": "https://api.traceiq.dev",
  "authorization_endpoint": "https://api.traceiq.dev/authorize",
  "token_endpoint": "https://api.traceiq.dev/token",
  "registration_endpoint": "https://api.traceiq.dev/register",
  "revocation_endpoint": "https://api.traceiq.dev/revoke",
  "jwks_uri": "https://api.traceiq.dev/.well-known/jwks.json",
  "response_types_supported": ["code"],
  "grant_types_supported": ["authorization_code", "refresh_token"],
  "code_challenge_methods_supported": ["S256"],
  "token_endpoint_auth_methods_supported": ["client_secret_post", "none"],
  "scopes_supported": ["read", "write", "admin", "external"]
}
```

#### `GET /.well-known/jwks.json`
Returns active RS256 public keys formatted as a JSON Web Key Set (JWKS) for asynchronous token verification.
* **Response `200 OK`**:
```json
{
  "keys": [
    {
      "kty": "RSA",
      "kid": "traceiq-mcp-key-1",
      "use": "sig",
      "alg": "RS256",
      "n": "u1w8e...",
      "e": "AQAB"
    }
  ]
}
```

---

### 9.3 Dynamic Client Registration & PKCE Token Exchange

#### `POST /register` (RFC 7591)
Enables agent clients to register themselves dynamically.
* **Request Body**:
```json
{
  "client_name": "Antigravity CLI Agent",
  "redirect_uris": ["http://localhost:33418/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none"
}
```
* **Response `201 Created`**:
```json
{
  "client_id": "mcp_client_a8f9c1e2d3b4a5",
  "client_name": "Antigravity CLI Agent",
  "redirect_uris": ["http://localhost:33418/callback"],
  "token_endpoint_auth_method": "none",
  "client_id_issued_at": 1795896000
}
```

#### `GET /authorize`
Initiates authorization code flow with PKCE (`S256`).
* **Query Parameters**:
  - `response_type=code`
  - `client_id`: Registered client ID
  - `redirect_uri`: Validated redirect URI matching registration
  - `scope`: Requested scopes (e.g. `read write external`)
  - `state`: Client state parameter for CSRF mitigation
  - `code_challenge`: SHA-256 hash of random verifier (Base64URL encoded)
  - `code_challenge_method=S256`
* **Behavior**: Redirects user's browser to frontend `/mcp/authorize?request_id=<uuid>`.

#### `GET /oauth/authorize/requests/{request_id}`
Internal frontend endpoint to inspect pending authorization details.
* **Headers**: `Authorization: Bearer <clerk_jwt>`
* **Response `200 OK`**:
```json
{
  "request_id": "req_01936c92-1234-7000-8000-000000000001",
  "client_id": "mcp_client_a8f9c1e2d3b4a5",
  "client_name": "Antigravity CLI Agent",
  "scopes": ["read", "write", "external"],
  "redirect_uri": "http://localhost:33418/callback",
  "workspaces": [
    {
      "id": "d55ec610-3425-41a5-b393-349ef8768a6a",
      "name": "Core Platform",
      "role": "Owner"
    }
  ]
}
```

#### `POST /oauth/authorize/complete`
Completes or rejects user consent.
* **Headers**: `Authorization: Bearer <clerk_jwt>`
* **Request Body**:
```json
{
  "request_id": "req_01936c92-1234-7000-8000-000000000001",
  "decision": "approve",
  "workspace_id": "d55ec610-3425-41a5-b393-349ef8768a6a",
  "approved_scopes": ["read", "write", "external"]
}
```
* **Response `200 OK`**:
```json
{
  "redirect_to": "http://localhost:33418/callback?code=code_e1f2a3b4c5d6&state=xyz123"
}
```

#### `POST /token`
Exchanges authorization code or refresh token for access tokens.
* **Authorization Code Grant**:
  - `grant_type=authorization_code`
  - `client_id=mcp_client_a8f9c1e2d3b4a5`
  - `code=code_e1f2a3b4c5d6`
  - `redirect_uri=http://localhost:33418/callback`
  - `code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`
* **Response `200 OK`**:
```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsImtpZCI6InRyYWNlaXEtbWNwLWtleS0xIn0...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "rt_8a7b6c5d4e3f2a1b",
  "scope": "read write external"
}
```

#### `POST /revoke` (RFC 7009)
Revokes an active access token or refresh token.
* **Body Form Data**: `token=<token_value>&client_id=<client_id>`
* **Response `200 OK`**: `{ "status": "revoked" }`

---

### 9.4 Streamable HTTP MCP Transport

#### `POST /mcp`
Streamable HTTP JSON-RPC 2.0 endpoint implementing Model Context Protocol session lifecycle.
* **Headers**:
  - `Authorization: Bearer <mcp_access_token>`
  - `Content-Type: application/json`
  - `Accept: application/json, text/event-stream`
* **Sample JSON-RPC Tool Request**:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_workspace_repositories",
    "arguments": {
      "workspace_id": "d55ec610-3425-41a5-b393-349ef8768a6a"
    }
  }
}
```
* **Sample JSON-RPC Tool Response**:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\"items\": [{\"id\": \"repo_1\", \"name\": \"traceiq-core\", \"default_branch\": \"main\", \"sync_status\": \"completed\"}], \"limit\": 50, \"offset\": 0}"
      }
    ],
    "isError": false
  }
}
```

---

### 9.5 Two-Step Human Approval Protocol for Sensitive Tools

To prevent unauthorized agent side-effects, mutating operations (such as member removal, requirement deletion, Jira issue transitions, or PR review comments) enforce a two-step cryptographic approval challenge mediated by Redis.

#### Step 1: Tool Call Triggers Challenge
When an agent calls a gated tool without a pre-approved token, the tool interceptor suspends execution and responds with `approval_required`:
```json
{
  "status": "approval_required",
  "approval_id": "appr_7c8d9e0f1a2b3c4d",
  "tool_name": "delete_requirement",
  "risk_tier": "destructive",
  "workspace_id": "d55ec610-3425-41a5-b393-349ef8768a6a",
  "message": "Human approval required for action 'delete_requirement'. Please call decide_agent_approval to proceed.",
  "expires_at": "2026-11-28T20:15:00Z"
}
```

#### Step 2: Human Decision Submission
The user or supervising orchestrator decides via the `decide_agent_approval` tool:
```json
{
  "workspace_id": "d55ec610-3425-41a5-b393-349ef8768a6a",
  "approval_id": "appr_7c8d9e0f1a2b3c4d",
  "decision": "approve"
}
```
*Response*:
```json
{
  "approval_id": "appr_7c8d9e0f1a2b3c4d",
  "status": "approved",
  "decided_by": "usr_94a2b1c",
  "message": "Approval granted. You may now retry the original tool call with approval_id='appr_7c8d9e0f1a2b3c4d'."
}
```

#### Step 3: Execution Re-attempt
The agent retries the call with `approval_id: "appr_7c8d9e0f1a2b3c4d"`. The server consumes the token from Redis idempotently and executes the action.

---

### 9.6 Long-Running Asynchronous Operations

Long-running jobs (e.g., Tree-sitter AST reindexing, Gemini vector embedding, blast radius graph computation) return `202 Accepted` status with a trackable `job_id`:
```json
{
  "status": "pending",
  "job_id": "job_c0a80124_reindex_882",
  "message": "Repository indexing scheduled. Poll get_workspace_job_status with this job_id for completion."
}
```
Agents check status via `get_workspace_job_status`:
```json
{
  "job_id": "job_c0a80124_reindex_882",
  "status": "completed",
  "progress": 100,
  "result": {
    "symbols_indexed": 4820,
    "duration_ms": 1420
  }
}
```

---

### 9.7 Governed MCP Tool Catalog (28 Domain Tools)

| Tool Name | Scope | Tier | Description | Key Arguments |
|:---|:---:|:---:|:---|:---|
| `list_workspace_repositories` | `read` | Read | List all indexed code repositories in the workspace | `workspace_id`, `limit`, `offset` |
| `sync_workspace_repository` | `write` | Write | Trigger incremental delta sync for a repository | `workspace_id`, `repository_id` |
| `reindex_workspace_repository` | `admin` | Gated | Wipe and rebuild AST symbol graph and vector embeddings | `workspace_id`, `repository_id` |
| `list_workspace_requirements` | `read` | Read | List product requirement specs and acceptance criteria | `workspace_id`, `limit`, `offset` |
| `create_requirement` | `write` | Write | Author a new requirement specification | `workspace_id`, `title`, `text`, `repository_id` |
| `update_requirement` | `write` | Write | Update specification text, generating a new version snapshot | `workspace_id`, `requirement_id`, `title`, `text` |
| `delete_requirement` | `admin` | Gated | Delete a requirement specification | `workspace_id`, `requirement_id` |
| `list_workspace_traceability` | `read` | Read | Fetch live continuous traceability matrix and drift scores | `workspace_id`, `repository_id` |
| `trigger_impact_analysis` | `write` | Write | Launch 2-hop blast radius call graph analysis job | `workspace_id`, `requirement_id`, `repository_id` |
| `get_impact_analysis_status` | `read` | Read | Fetch status and results of blast radius calculation | `workspace_id`, `analysis_id` |
| `delete_impact_analysis` | `admin` | Gated | Delete a stored impact analysis record | `workspace_id`, `analysis_id` |
| `search_jira_issues` | `external` | Read | Execute JQL search against linked Jira Cloud instance | `workspace_id`, `jql`, `limit` |
| `import_jira_issue` | `external` | Write | Import a Jira ticket as a versioned requirement | `workspace_id`, `jira_issue_key`, `repository_id` |
| `sync_jira_requirement` | `external` | Write | Re-sync requirement description with latest Jira upstream state | `workspace_id`, `requirement_id` |
| `transition_jira_issue` | `external` | Gated | Move Jira issue lifecycle state (e.g., In Progress &rarr; Done) | `workspace_id`, `issue_key`, `transition_id`, `comment` |
| `post_jira_comment` | `external` | Write | Post markdown/ADF comment to a linked Jira issue | `workspace_id`, `issue_key`, `comment` |
| `list_workspace_pr_reviews` | `read` | Read | Fetch automated PR reviews and compliance findings | `workspace_id`, `repository_id`, `limit` |
| `trigger_pr_review` | `write` | Write | Launch AI-powered PR review against repository diff | `workspace_id`, `repository_id`, `pr_number` |
| `post_pr_review_comment_to_github` | `external` | Gated | Publish review summary directly to GitHub Pull Request | `workspace_id`, `review_id` |
| `list_workspace_members` | `read` | Read | List users and roles assigned to the workspace | `workspace_id`, `limit`, `offset` |
| `invite_workspace_member` | `admin` | Gated | Generate an expiring workspace invitation token | `workspace_id`, `email`, `role` |
| `update_workspace_member_role` | `admin` | Gated | Change member authorization role (`Admin`, `Member`, `Viewer`) | `workspace_id`, `target_user_id`, `role` |
| `remove_workspace_member` | `admin` | Gated | Revoke member access from the workspace | `workspace_id`, `target_user_id` |
| `list_agent_sessions` | `read` | Read | List active MCP agent sessions and audit log entries | `workspace_id`, `limit` |
| `create_agent_session` | `write` | Write | Initialize a stateful agent session ledger | `workspace_id`, `session_name` |
| `send_agent_message` | `write` | Write | Record message or scratchpad observation in session history | `workspace_id`, `session_id`, `content` |
| `decide_agent_approval` | `admin` | Gated | Approve or reject a pending two-step approval challenge | `workspace_id`, `approval_id`, `decision` |
| `get_workspace_job_status` | `read` | Read | Poll status and progress of asynchronous background Celery jobs | `workspace_id`, `job_id` |

