# TraceIQ — Backend

The backend for TraceIQ is a high-performance Python API built with FastAPI, PostgreSQL (with pgvector for semantic search), and Redis for Celery background tasks. Dependency management is handled by `uv`.

## Prerequisites

- [uv](https://github.com/astral-sh/uv) (Python package manager)
- PostgreSQL (with `pgvector` extension)
- Redis (for Celery workers)

## Setup

1. Sync dependencies using `uv`:
   ```bash
   uv sync
   ```
2. Set up your environment variables:
   ```bash
   cp .env.development.example .env
   ```
   Fill in the required database, Redis, Clerk, and configured AI provider keys in `.env`.

## Database Migrations

Apply Alembic migrations to setup the database schema:

```bash
uv run alembic upgrade head
```

## Running the API

Start the FastAPI development server:

```bash
uv run uvicorn app.main:app --reload --port 8000
```

## Background Workers

TraceIQ relies on Celery for heavy tasks (repo cloning, indexing, AI analysis). Start the Celery worker in a separate terminal:

```bash
uv run celery -A app.workers.celery_app worker --loglevel=info
```

## Clerk authentication

TraceIQ uses [Clerk](https://clerk.com) for auth. Two paths keep the local `users` table in sync with Clerk:

1. **Webhook** (primary) — Clerk posts `user.created` / `user.updated` / `user.deleted` to `POST /api/v1/webhooks/clerk`. The endpoint verifies the Svix signature and upserts the row. To enable this, configure a Clerk webhook in the Clerk dashboard pointing at `<your-public-url>/api/v1/webhooks/clerk`, copy the signing secret into `CLERK_WEBHOOK_SECRET` in `backend/.env`.
2. **JWT lazy-upsert** (safety net) — the very first authenticated request from a new user upserts a placeholder row from the JWT claims. The webhook then upgrades it with the real values.

For the lazy-upsert to carry the real email/name (rather than placeholders), the Clerk **session token template** must expose those claims. Configure it once in the Clerk dashboard:

- **Clerk dashboard → Sessions → edit your active session template** → add the following as JSON in the **Claims** editor:
  ```json
  {
    "email": "{{user.primary_email_address}}",
    "email_verified": "{{user.email_verified}}",
    "first_name": "{{user.first_name}}",
    "last_name": "{{user.last_name}}",
    "username": "{{user.username}}",
    "image_url": "{{user.image_url}}"
  }
  ```
- Even without these claims, the app still works: the row gets a placeholder (`<user_id>@clerk.placeholder`) on first sight and is upgraded the next time the webhook fires. Configuring the template just removes that brief window of placeholder data.

## MCP server

The hosted Streamable HTTP endpoint is disabled by default (`MCP_SERVER_ENABLED=false`). It is exposed at `/mcp` only when `MCP_SERVER_ENABLED=true` and MCP OAuth, Clerk, signing-key, resource URL, and consent UI settings are configured. Set `MCP_OAUTH_ISSUER` to the public backend origin and `MCP_RESOURCE_URL` to `<MCP_OAUTH_ISSUER>/mcp`.

Configure `MCP_OAUTH_ISSUER`, `MCP_RESOURCE_URL`, `MCP_OAUTH_SIGNING_KEY`, `MCP_OAUTH_SIGNING_KEY_ID`, `CLERK_JWKS_URL`, `CLERK_JWT_ISSUER`, `FRONTEND_URL`, and `CREDENTIAL_ENCRYPTION_KEY` before enabling hosted MCP. `MCP_OAUTH_JWKS_URL` defaults to `<MCP_OAUTH_ISSUER>/.well-known/jwks.json`.

### Persistence & Authentication

- **PostgreSQL-backed OAuth persistence** (`mcp_oauth_clients`, `mcp_authorization_codes`, `mcp_access_grants`, `mcp_refresh_grants`): opaque codes/tokens are stored hashed with SHA-256 and confidential client secrets are Fernet-encrypted (`enc:v1:`). Authorization codes are single-use (`consume_authorization_code`) and refresh tokens rotate atomically (`rotate_refresh_grant`) with paired access-token revocation.
- **Local stdio lifecycle** (`traceiq-mcp` / `python -m app.mcp.stdio`): `traceiq-mcp login` opens loopback PKCE (`S256`) login, persists versioned credentials (`0600` file or OS keyring), automatically refreshes expiring access tokens in the background while serving, and revokes grants remotely on `traceiq-mcp logout`. Automation can also set `TRACEIQ_MCP_TOKEN` or `TRACEIQ_MCP_TOKEN_FILE`. Logs go to stderr; stdout is reserved strictly for MCP JSON-RPC.

### MCP Tool Catalog (28 Tools)

Every tool validates `ActorContext(user_id, workspace_id, scopes)`, revalidates live PostgreSQL `WorkspaceMember` roles, and enforces narrow scopes:

- **Repositories**: `list_workspace_repositories` (`read`), `sync_workspace_repository` (`write`), `reindex_workspace_repository` (`write`)
- **Requirements**: `list_workspace_requirements` (`read`), `create_requirement` (`write`), `update_requirement` (`write`), `delete_requirement` (`admin` + approval gate)
- **Impact & Traceability**: `list_workspace_traceability` (`read`), `trigger_impact_analysis` (`write`), `get_impact_analysis_status` (`read`), `delete_impact_analysis` (`admin` + approval gate)
- **Jira Integration**: `search_jira_issues` (`read`), `import_jira_issue` (`write`), `sync_jira_requirement` (`write`), `transition_jira_issue` (`external` + approval gate), `post_jira_comment` (`external` + approval gate)
- **PR Reviews & GitHub**: `list_workspace_pr_reviews` (`read`), `trigger_pr_review` (`write`), `post_pr_review_comment_to_github` (`external` + approval gate)
- **Workspace Governance**: `list_workspace_members` (`admin`), `invite_workspace_member` (`admin` + approval gate), `update_workspace_member_role` (`admin` + approval gate), `remove_workspace_member` (`admin` + approval gate)
- **Agent Sessions**: `list_agent_sessions` (`read`), `create_agent_session` (`write`), `send_agent_message` (`write`), `decide_agent_approval` (`write`)
- **Async Jobs**: `get_workspace_job_status` (`read`)

### Client Configuration Examples

**Antigravity CLI (`agy`):**

```bash
agy mcp add --env MCP_SERVER_ENABLED=true traceiq uv run --directory /path/to/TraceIQ/backend traceiq-mcp
```

**Stdio (`Claude Code` / `Cursor` / `Codex` / `Claude Desktop`):**

```json
{
  "mcpServers": {
    "traceiq": {
      "command": "uv",
      "args": ["run", "--directory", "/path/to/TraceIQ/backend", "traceiq-mcp"],
      "env": {
        "MCP_SERVER_ENABLED": "true"
      }
    }
  }
}
```

Authenticate first with:

```bash
cd backend && uv run traceiq-mcp login
uv run traceiq-mcp status
```

**Hosted HTTP (`MCP Inspector` / remote OAuth clients):**

Point the client at `<MCP_OAUTH_ISSUER>/mcp` (`https://api.example.com/mcp`); RFC 9728 (`/.well-known/oauth-protected-resource`), RFC 8414 (`/.well-known/oauth-authorization-server`), `/register`, `/authorize`, `/token`, and `/revoke` advertise dynamic client registration and PKCE `S256` consent via TraceIQ (`/mcp/authorize`).

### Render hosted endpoint

The Render blueprint uses one free web service with in-process eager task execution. Render's free tier does not provide a free background worker or pre-deploy command, so production startup applies database migrations under a PostgreSQL advisory lock. Repository snapshots are stored in a private Neon Object Storage bucket and remain available after Render restarts.

Before syncing the Blueprint, create a private `repository-snapshots` bucket in the Neon branch used by the app. Neon Object Storage must be available in the project's region. Configure `DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, at least one AI provider key, GitHub App credentials, Clerk keys and issuer/JWKS URL, `CREDENTIAL_ENCRYPTION_KEY`, and `MCP_OAUTH_SIGNING_KEY`. Keep `FRONTEND_URL` and `ALLOWED_ORIGINS` pointed at the deployed TraceIQ frontend so browser requests and OAuth consent use the correct origin. Existing snapshots stored on another provider or local disk are not migrated automatically; re-sync repositories after configuring Neon storage.

The free Render web service sleeps after inactivity and has an ephemeral filesystem. The app uses Neon Object Storage for durable repository tarballs, but in-process background tasks can be interrupted by restarts and long-running repository indexing or reviews have no queue retry guarantee. Use this plan for hobby/testing traffic; durable production workloads need an always-on service and a separate worker.

Generate a Fernet-compatible encryption key and an RSA signing key locally, then store their outputs as Render secrets. Do not commit or share the private key:

```bash
cd backend
uv run python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 \
  | awk '{printf "%s\\n", $0}'
```

Paste the first command's output into `CREDENTIAL_ENCRYPTION_KEY` and the second command's output into `MCP_OAUTH_SIGNING_KEY`. Keep `MCP_OAUTH_SIGNING_KEY_ID` stable for that key; rotate the signing key and key ID together. Redeploy after setting the secrets.

After deployment, check `https://traceiq-backend.onrender.com/.well-known/oauth-authorization-server`, `https://traceiq-backend.onrender.com/.well-known/oauth-protected-resource/mcp`, and `https://traceiq-backend.onrender.com/.well-known/jwks.json`. Add this remote server URL to an MCP client that supports OAuth: `https://traceiq-backend.onrender.com/mcp`. The client should open TraceIQ's consent page; select a workspace and approve only the scopes it needs. This hosted setup does not require installing TraceIQ or running a local MCP process.

### Automated Verification

Run the full 15-step end-to-end verification suite against live PostgreSQL and Redis:

```bash
cd backend
MCP_SERVER_ENABLED=true uv run python scripts/verify_mcp.py
```

To run the unit and integration test suite:

```bash
cd backend
uv run pytest -q tests/mcp
```
