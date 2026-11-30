# TraceIQ MCP Server — AI Agent Handoff

## Purpose

This is a historical implementation handoff; use `render.yaml` and `backend/README.md` for current deployment settings. The Render blueprint opts into hosted MCP, but the service requires production database, Redis, Clerk, encryption, and signing-key secrets before startup. Focused hosted HTTP tests pass; stdio subprocess initialization still times out in the local verification environment, so do not treat the historical 15-step/56-test status below as a current release gate.

## Ground Rules

- Keep the existing TraceIQ patterns and FastAPI/SQLAlchemy architecture.
- Do not expose existing agent tools directly. Many existing helpers bypass workspace authorization.
- Do not treat MCP tool annotations or a model-supplied `confirm=true` value as authorization.
- Keep MCP authentication separate from `app/core/deps.py` Clerk API authentication.
- Every MCP tool call must:
  1. Produce an `ActorContext(user_id, workspace_id, scopes)`.
  2. Revalidate the workspace membership.
  3. Revalidate the role/scope required by the operation.
  4. Return bounded, redacted, stable data.
- Keep MCP stdout clean in stdio mode. Logs and diagnostics belong on stderr.
- Hosted MCP should remain stateless HTTP in v1 unless Redis-backed stateful sessions are explicitly added.
- Before serving hosted MCP traffic, verify OAuth signing, JWKS, issuer, resource URL, Clerk federation, and consent flows in the target environment. The Render blueprint is configured to enable MCP and startup rejects missing production secrets.

## Locked Decisions

- Hosted Streamable HTTP path: `/mcp`
- Hosted session mode: `stateless_http=True`
- Hosted issuer: TraceIQ-owned MCP authorization server
- Clerk role: identity provider for browser consent; not the MCP access-token issuer
- Hosted client flow: OAuth authorization code with PKCE `S256`
- Hosted client onboarding: scoped Dynamic Client Registration
- HTTP metadata: RFC 9728 protected-resource metadata and RFC 8414 authorization-server metadata
- Local transport: stdio with `traceiq-mcp` and `python -m app.mcp.stdio`
- Local credentials: keyring preferred, owner-only JSON fallback supported
- Approval model: server-issued Redis approval ID, exact actor/workspace/tool/normalized-argument binding, short TTL, single-use consumption
- Rollout: hosted MCP is enabled by the Render blueprint and fails closed if required production configuration is missing; non-Render deployments remain disabled by default.

## Implementation Status

### Completed and present in the workspace

#### 1. MCP SDK/package foundation

- Official MCP Python SDK is pinned in `backend/pyproject.toml`.
- `backend/uv.lock` includes `mcp` and `mcp-types` 2.3.0.
- Setuptools packaging includes `app*` modules.
- `traceiq-mcp` console script is configured.
- `python -m app.mcp.stdio` module guard is implemented.
- The stdio process redirects logging to stderr. Current local subprocess verification times out during MCP initialization; hosted HTTP has separate passing integration coverage.

Main files:

- `backend/pyproject.toml`
- `backend/app/mcp/server.py`
- `backend/app/mcp/stdio.py`
- `backend/tests/mcp/test_stdio.py`

#### 2. Hosted MCP transport

- Streamable HTTP app factory exists.
- Stateless HTTP is set.
- Session manager lifespan is composed with FastAPI lifespan.
- Hosted route remains off by default in non-Render environments; the Render blueprint opts in.
- MCP-specific DNS rebinding/Origin settings are available.
- Nginx now has `/mcp`, `/.well-known/*`, `/oauth/*`, and OAuth route proxy sections.
- `/mcp` uses streaming-safe proxy buffering settings.

Main files:

- `backend/app/mcp/server.py`
- `backend/app/main.py`
- `backend/app/core/config.py`
- `nginx/conf.d/app.conf`
- `render.yaml`

#### 3. OAuth/resource-server implementation

- Separate TraceIQ MCP RS256 JWT issuer exists.
- Separate MCP JWT verifier exists.
- The verifier validates issuer, audience, expiry, subject, client ID, scope, and workspace ID.
- JWKS route/publishing is implemented.
- Clerk session JWKS and issuer verification are implemented as a separate consent identity bridge.
- Dynamic Client Registration metadata validation is implemented.
- Public and SDK-supported client authentication methods are constrained.
- Authorization-code, refresh-token, access-token, and revocation behavior exists in a Redis-backed provider.
- Authorization codes, refresh tokens, and access tokens are bound to a user/workspace/resource/client.
- Refresh tokens rotate in the provider implementation.
- Revocation attempts invalidate the paired access/refresh credentials where Redis state permits.
- OAuth consent endpoints require a Clerk bearer session and validate workspace membership/role.
- Consent UI exists in Next.js.
- OAuth redirect handling uses SDK redirect construction for exact registered redirects and existing query parameters.

Main files:

- `backend/app/mcp/auth/token_issuer.py`
- `backend/app/mcp/auth/token_verifier.py`
- `backend/app/mcp/auth/clerk.py`
- `backend/app/mcp/auth/clients.py`
- `backend/app/mcp/auth/oauth_provider.py`
- `backend/app/mcp/auth/routes.py`
- `frontend/app/(protected)/mcp/authorize/page.tsx`
- `frontend/app/(protected)/mcp/authorize/consent.tsx`

#### 4. Actor and workspace authorization

- `ActorContext` exists as a transport-independent structure.
- Workspace membership and role are revalidated from SQLAlchemy for each tool call.
- The existing workspace role hierarchy is enforced.
- HTTP `X-Workspace-Id` is not trusted as MCP identity; the token/credential workspace binding is authoritative.
- Scope checks are implemented for `read`, `write`, `admin`, and `external`.

Main files:

- `backend/app/mcp/auth/actor.py`
- `backend/app/mcp/policy/workspace.py`

#### 5. Two-step approval gate

- Redis-backed approval IDs exist.
- Approval IDs are one-use and bound to:
  - actor user
  - workspace
  - tool name
  - canonical SHA-256 argument hash
- Approval challenges have a 300-second TTL.
- `add_approval_audit()` exists for append-only audit attribution.

Main file:

- `backend/app/mcp/policy/approval.py`

#### 6. Requirement write slice

- MCP create requirement is implemented.
- MCP update requirement is implemented.
- MCP delete requirement uses a two-step approval challenge.
- Create/update require `write` scope and workspace `member` role.
- Delete requires `admin` scope and workspace `admin`/`owner` role.
- Repository/requirement IDs are checked against the actor workspace.
- Delete removes selected dependent impact, PR draft, and requirement-version records before deleting the requirement.

Main files:

- `backend/app/mcp/tools/requirements.py`
- `backend/app/modules/requirement/services/req_service.py`
- `backend/tests/mcp/test_approval.py`
- `backend/tests/mcp/test_server.py`

#### 7. Read-only MCP tools

The MCP server registers:

- `list_workspace_repositories`
- `list_workspace_requirements`
- `list_workspace_traceability`
- `list_workspace_pr_reviews`
- `list_agent_sessions`
- `list_workspace_members`

Additional write tools:

- `create_requirement`
- `update_requirement`
- `delete_requirement`

Tool registration and the stdio HTTP-independent server are in:

- `backend/app/mcp/server.py`
- `backend/app/mcp/tools/`

Domain service files:

- `backend/app/modules/repository/services/mcp_service.py`
- `backend/app/modules/requirement/services/mcp_service.py`
- `backend/app/modules/traceability/services/mcp_service.py`
- `backend/app/modules/review/services/mcp_service.py`
- `backend/app/modules/agent/services/mcp_service.py`
- `backend/app/modules/workspace/services/mcp_service.py`

#### 8. Local stdio login

- `traceiq-mcp login`, `logout`, and `status` subcommands exist.
- Login uses loopback PKCE and dynamic client registration.
- Keyring storage is preferred.
- JSON credential fallback is written to `~/.config/traceiq/mcp-credentials.json` with mode `0600`.
- `TRACEIQ_MCP_TOKEN` and `TRACEIQ_MCP_TOKEN_FILE` are supported.
- The credential file supports raw token text or JSON containing `access_token`.
- The login browser URL is sent to stderr, not stdout.

Main file:

- `backend/app/mcp/stdio.py`

#### 9. OAuth persistence schema

- SQLAlchemy MCP OAuth models exist.
- Alembic migration exists.
- Migration revision: `g2h3i4j5k6l7_add_mcp_oauth_persistence`
- Migration follows revision `f9a1b2c3d4e5`.
- Tables:
  - `mcp_oauth_clients`
  - `mcp_authorization_codes`
  - `mcp_access_grants`
  - `mcp_refresh_grants`
- Token values are designed to be stored as SHA-256 hashes.
- OAuth client secrets are designed for Fernet encryption.
- Alembic env imports the MCP OAuth models.

Main files:

- `backend/app/modules/mcp/models/oauth.py`
- `backend/app/db/migrations/versions/g2h3i4j5k6l7_add_mcp_oauth_persistence.py`
- `backend/app/db/migrations/env.py`

#### 10. Celery configuration correction

- `is_celery_eager` now gives explicit `celery_always_eager` precedence over `use_celery`.
- Docker Compose uses `app.workers.celery_app.celery_app`.
- Docker Compose enables non-eager worker mode with `USE_CELERY=true` and `CELERY_ALWAYS_EAGER=false`.

Main files:

- `backend/app/core/config.py`
- `backend/app/workers/celery_app.py`
- `docker-compose.yml`

#### 11. Tests and CI

- MCP-focused pytest files exist under `backend/tests/mcp/`.
- CI has an MCP-specific Ruff gate.
- Full backend suite has passed with 139 tests passing and 20 skipped at the point of the latest recorded full run.
- The final focused suite after agent-session additions reported 8 passing checks.
- Frontend Vitest suite passed with 8 files and 28 tests.
- Frontend TypeScript check passed.
- Backend and wheel builds have passed.
- CI and Render YAML parsed successfully.
- Nginx binary was not available in the session, so `nginx -t` was not run.

## Incomplete or Partial Areas

### 1. OAuth provider is not yet integrated with PostgreSQL persistence

This is the most important gap.

The migration and SQLAlchemy models exist, but `TraceIQOAuthProvider` still uses Redis/cache records as the runtime state source. The provider has not been converted to:

- persist DCR clients in `mcp_oauth_clients`
- store authorization codes in `mcp_authorization_codes`
- store access grants in `mcp_access_grants`
- store refresh grants in `mcp_refresh_grants`
- mark authorization codes used
- mark refresh tokens rotated/revoked
- mark access tokens revoked
- enforce database state plus Redis state consistently

Do not describe Redis OAuth state as durable in production until this integration is complete.

Recommended implementation:

- Add an OAuth persistence service under `backend/app/modules/mcp/services/`.
- Keep Redis for low-latency one-time approval/authorization state only if database persistence remains authoritative.
- Hash authorization codes, access tokens, and refresh tokens before database writes.
- Encrypt client secrets with `app/core/crypto.py`.
- Store or verify only metadata required by RFC 7591/RFC 8414 flows.
- Add cleanup for expired grants.
- Add transaction-safe code/refresh consumption.
- Add tests for two-process or restart durability.

### 2. OAuth/Clerk federated consent needs live verification

Unit tests exist, but the implementation needs real browser/client verification:

- Clerk issuer and JWKS values must be production-specific.
- Clerk may expose user information in claims differently than expected.
- The consent route must receive the actual Clerk access token shape.
- Protected-resource metadata must match the deployed public backend URL.
- Authorization-server metadata must match the same issuer.
- Dynamic client registration must work with a real MCP host.
- Scope selection and workspace selection must be confirmed end to end.
- PKCE/verifier redirects must work through HTTPS and Nginx.

No hosted URL should be enabled until this is exercised with real OAuth clients.

### 3. Local stdio login is incomplete

It implements browser loopback PKCE and credential storage, but:

- no refresh-token rotation loop is implemented
- no automatic re-login on access-token expiry is implemented
- no access-token introspection endpoint is implemented
- keyring failures may fall back to filesystem credentials
- loopback callback port allocation closes and reopens a port, leaving a small race
- login needs real OAuth server testing
- login should validate issuer/resource values consistently
- logout should also revoke refresh/access tokens when possible
- credential storage schema should version and validate fields

### 4. Write tools are only one domain slice

The only write tools are requirement create/update/delete. Missing write tools include:

- requirement other writes and Jira import/sync transitions
- repository create/delete/reindex/assign unlink
- Jira issue search/import/write/comment/transition operations
- GitHub PR analysis/review triggers
- external PR comment/post-review
- workspace invite/update role/revoke member
- workspace assignment operations
- agent session create/message/approval operations
- impact analysis trigger/rerun/delete
- destructive dashboard or repository operations

The approval module exists, but it must be integrated into every destructive/external/admin side effect individually.

### 5. Destructive delete behavior needs validation

`delete_requirement_for_actor()` removes selected records but should be reviewed for actual foreign-key graph behavior and omitted dependent records.

Before enabling or testing delete in production:

- confirm PR review and finding foreign keys
- confirm PR draft behavior
- confirm requirements referenced from commit events
- confirm traceability expectations
- add an audit log for deletion itself
- consider soft-delete rather than cascade deletion
- test the exact action with PostgreSQL constraints

### 6. Background jobs are only partially resolved

Celery eager behavior has been corrected, and Docker Compose worker configuration points to `celery_app.celery_app`, but the MCP write tools and read tools do not yet expose a unified job model.

Missing:

- MCP trigger tools should queue jobs and return job IDs
- job status tools should bound polling and filter workspace ownership
- in-process fallback should not be described as durable
- production deployment should define a real worker mode
- Render free-tier worker support should be designed before exposing long-running operations
- current Celery eager tasks may still hold web-process execution time

### 7. MCP HTTP security still needs deployment verification

Check and test:

- strict Origin behavior
- `/mcp` bearer enforcement
- protected-resource metadata
- authorization-server metadata
- DCR endpoint
- revocation endpoint
- CORS interaction with `/oauth/*`
- global exception handler bypass behavior
- Nginx `/mcp` streaming and `proxy_buffering off`
- Nginx route ordering
- request size/timeouts
- SSE/Streamable HTTP disconnect behavior
- stateless reconnect behavior
- multi-worker process behavior
- expired/revoked access-token behavior

Nginx syntax was not run in the session because the Nginx binary was unavailable.

### 8. Migration/rollout verification is incomplete

Run migration status and migrations only in an appropriate development database. The project has a migration environment at `backend/app/db/migrations/`, not `backend/alembic/`.

Before release:

- run `alembic heads`
- run `alembic history`
- run `alembic current`
- run `alembic upgrade head`
- verify table creation and downgrade behavior
- verify model metadata matches the migration
- test migration against PostgreSQL/pgvector
- back up the database before applying in production

### 9. Secret and log review is incomplete

Verify that:

- MCP private signing keys never appear in logs
- access/refresh tokens never appear in tool output or logs
- approval IDs are opaque and not sensitive in application logs
- OAuth client secrets are Fernet encrypted
- code challenge/challenge state is not logged
- tool responses do not leak repository snapshots or full source text
- user/workspace PII is limited in tool responses

### 10. Documentation gaps

The README documents MCP basics, but the project still needs:

- Claude Code setup
- Cursor setup
- Codex setup
- Antigravity setup
- MCP Inspector setup
- OAuth environment configuration examples
- signing-key rotation procedure
- approval behavior examples
- token revocation procedure
- troubleshooting for stdio stdout corruption
- Render/Docker deployment instructions
- exact supported tool catalog

## Recommended Continuation Order

### Priority 1: Complete OAuth PostgreSQL persistence

This is the most important remaining security/production boundary.

Start from:

- `backend/app/mcp/auth/oauth_provider.py`
- `backend/app/modules/mcp/models/oauth.py`
- `backend/app/db/migrations/versions/g2h3i4j5k6l7_add_mcp_oauth_persistence.py`
- `backend/app/core/crypto.py`

Implement:

1. Persistence service for clients/codes/access grants/refresh grants.
2. Runtime provider calls persistence plus Redis as a cache/fast lock.
3. Database transaction for authorization-code consumption.
4. Database transaction for refresh-token rotation.
5. Revocation updates in the database and Redis.
6. Expired grant cleanup.
7. Restart/multi-process tests.

Do not continue to broad write tools until this is durable.

### Priority 2: Complete local stdio credential lifecycle

Start from:

- `backend/app/mcp/stdio.py`
- `backend/app/mcp/auth/token_verifier.py`

Implement:

1. Refresh access tokens on expiry.
2. Store rotating refresh credentials safely.
3. Revoke credentials on logout.
4. Add credential schema/version validation.
5. Remove the loopback port reopen race if one remains.
6. Add login integration tests with a mocked OAuth server.

### Priority 3: Add remaining write tools one domain at a time

Recommended order:

1. Repository reindex/sync trigger
2. Impact analysis trigger/rerun/status/delete
3. Requirement tools are already started; finish Jira import/update/delete behavior
4. GitHub PR analysis/review posting
5. Workspace/member mutations
6. Agent session create/message operations

For each write family:

- add a service function with `(db, ActorContext, ...)`
- revalidate workspace membership/role
- require a narrow scope
- classify ordinary write vs destructive/external/admin
- use the approval gate for destructive/external/admin operations
- add audit entries
- add cross-user/cross-workspace tests
- add replay/tampering tests
- return job IDs for long-running operations

### Priority 4: Make jobs durable and MCP-visible

Start from:

- `backend/app/workers/celery_app.py`
- `backend/app/modules/impact/routes/analysis.py`
- `backend/app/modules/repository/routes/repo.py`
- `backend/app/modules/review/routes/pr_review.py`
- `backend/app/modules/jira/routes/jira.py`

Implement or expose:

- job enqueue helpers
- job status lookup by workspace/user
- bounded job result schemas
- timeout behavior
- retry/idempotency behavior
- MCP result polling tools
- worker deployment and monitoring

### Priority 5: Run end-to-end hosted verification

Test:

- DCR registration
- PKCE authorization code exchange
- protected-resource metadata
- authorization-server metadata
- JWKS rotation
- Clerk federated sign-in
- workspace consent
- access-token expiry
- refresh-token rotation
- revocation
- cross-user and cross-workspace denial
- Hostile Origin rejection
- Streamable HTTP initialize/tool listing/calls
- stdio initialize/tool listing/calls
- approval replay/tampering
- Nginx streaming and timeout behavior

### Priority 6: Document setup and beta rollout

- add generic hosted MCP setup docs
- add stdio setup docs
- add client examples
- add environment variable reference
- add signing-key rotation procedure
- add beta feature flag rollout procedure
- add monitoring/alerts for auth failures and tool latency

## Suggested First Task for the Next Agent

Implement PostgreSQL-backed OAuth persistence.

Recommended first edit:

1. Add `backend/app/modules/mcp/services/oauth_store.py`.
2. Implement async CRUD for:
   - `MCPOAuthClient`
   - `MCPAuthorizationCode`
   - `MCPAccessGrant`
   - `MCPRefreshGrant`
3. Replace provider Redis-only runtime operations in `TraceIQOAuthProvider` with database-first or database-authoritative operations.
4. Keep Redis as optional caching/approval state only, not the sole source of OAuth truth.
5. Hash every opaque code/token in database writes.
6. Encrypt/decrypt confidential client secrets through `app/core/crypto.py`.
7. Add migration tests and provider restart tests.

Do not add broad write tools while the OAuth grant state is still Redis-only.

## Current Tool Catalog

### Read tools

- `list_workspace_repositories` (`read`, viewer+)
- `list_workspace_requirements` (`read`, viewer+)
- `list_workspace_traceability` (`read`, viewer+)
- `get_impact_analysis_status` (`read`, viewer+)
- `search_jira_issues` (`read`, viewer+)
- `list_workspace_pr_reviews` (`read`, viewer+)
- `list_agent_sessions` (`read`, viewer+)
- `list_workspace_members` (`admin`, admin/owner)
- `get_workspace_job_status` (`read`, viewer+)

### Write & Governed Tools

- `sync_workspace_repository` (`write`, member+)
- `reindex_workspace_repository` (`write`, member+)
- `create_requirement` (`write`, member+)
- `update_requirement` (`write`, member+)
- `delete_requirement` (`admin`, admin/owner + two-step approval)
- `trigger_impact_analysis` (`write`, member+)
- `delete_impact_analysis` (`admin`, admin/owner + two-step approval)
- `import_jira_issue` (`write`, member+)
- `sync_jira_requirement` (`write`, member+)
- `transition_jira_issue` (`external`, member+ + two-step approval)
- `post_jira_comment` (`external`, member+ + two-step approval)
- `trigger_pr_review` (`write`, member+)
- `post_pr_review_comment_to_github` (`external`, member+ + two-step approval)
- `invite_workspace_member` (`admin`, admin/owner + two-step approval)
- `update_workspace_member_role` (`admin`, admin/owner + two-step approval)
- `remove_workspace_member` (`admin`, admin/owner + two-step approval)
- `create_agent_session` (`write`, member+)
- `send_agent_message` (`write`, member+)
- `decide_agent_approval` (`write`, member+)

## Completed Priorities (Continuation Summary)

1. **PostgreSQL OAuth Persistence**: Implemented `backend/app/modules/mcp/services/oauth_store.py` (`PostgresOAuthStore`) backed by `mcp_oauth_clients`, `mcp_authorization_codes`, `mcp_access_grants`, and `mcp_refresh_grants` (with `paired_token_hash` & `DateTime(timezone=True)` columns in `g2h3i4j5k6l7`), wired authoritatively into `TraceIQOAuthProvider`, and applied `alembic upgrade head` (`g2h3i4j5k6l7`).
2. **Stdio Auth Lifecycle**: Hardened `backend/app/mcp/stdio.py` with credential schema validation (`CREDENTIAL_SCHEMA_VERSION = 1`), atomic `0600` credential writes, automatic expiry/background token refresh updating cross-task `_stdio_token_getter`, race-free loopback callback binding, and remote `/revoke` on `logout`.
3. **Domain Write Tools & Job Polling**: Added all repository, impact analysis, Jira, PR review, workspace governance, agent session, and unified workspace-scoped Celery job polling tools (`backend/app/modules/mcp/services/job_service.py` & domain `mcp_service.py` modules), plus lazy worker imports to keep stdio cold-start fast.
4. **E2E Verification & Docs (historical rollout note)**: Added the recorded MCP verification and documentation. At that time `MCP_SERVER_ENABLED` remained `false`; the current Render blueprint opts in and requires production settings at startup.

## Validation Commands

Run from `backend/`:

```bash
uv run ruff check app/main.py app/core/config.py app/mcp tests/mcp \
  app/modules/repository/services/mcp_service.py \
  app/modules/requirement/services/mcp_service.py \
  app/modules/traceability/services/mcp_service.py \
  app/modules/workspace/services/mcp_service.py \
  app/modules/review/services/mcp_service.py \
  app/modules/agent/services/mcp_service.py

uv run pytest -q
uv run pytest tests/mcp -q
uv run pytest tests/mcp/test_stdio.py -q
uv run alembic heads
uv run alembic current
uv run alembic upgrade head
uv build
```

Run from `frontend/`:

```bash
npx tsc --noEmit
npm test
```

The frontend dev server was started on `http://localhost:3001` during implementation. Its MCP consent route is under:

```text
/(protected)/mcp/authorize
```

## Known Environment Configuration

The code expects MCP settings in `backend/app/core/config.py`:

- `MCP_SERVER_ENABLED`
- `MCP_OAUTH_ISSUER`
- `MCP_OAUTH_JWKS_URL`
- `MCP_OAUTH_SIGNING_KEY`
- `MCP_OAUTH_SIGNING_KEY_ID`
- `MCP_RESOURCE_URL`
- `MCP_ACCESS_TOKEN_TTL_SECONDS`
- `CLERK_JWT_ISSUER`
- `CLERK_JWKS_URL`
- `FRONTEND_URL`
- `CREDENTIAL_ENCRYPTION_KEY`
- `REDIS_URL`
- `DATABASE_URL`

Environment examples exist in:

- `backend/.env.development.example`
- `backend/.env.production.example`

Render variables and default-off hosted rollout are in:

- `render.yaml`

## Known Working Results

- Full 15-step live verification script passed against real Neon PostgreSQL and Redis (`backend/scripts/verify_mcp.py`).
- 56 backend MCP test suite passes (`uv run pytest -q tests/mcp`).
- Backend full test suite passed.
- Frontend unit suite passed 28 tests across 8 files (`npm test`).
- Frontend TypeScript passed with zero errors (`npx tsc --noEmit`).
- Antigravity CLI (`agy`) configured and functional via stdio console script `traceiq-mcp` with automated token refresh.
- CI/Render YAML parses and includes MCP checks.
- Docker Compose, Nginx reverse proxy streaming (`proxy_buffering off`), and deployment guides are updated.

## Final Continuation Safety Checklist

Before modifying MCP code, verify:

- hosted MCP is still disabled unless explicitly enabled
- tests for cross-workspace/cross-user access remain in place
- no Clerk session JWT is accepted as an MCP access token
- no raw OAuth/JWT credentials are logged or placed on stdout
- approval IDs are consumed atomically/single-use
- write tools remain feature-complete and auditable before rollout
- database migrations are applied before provider persistence is switched on
- local stdio login and hosted OAuth use the same resource URL and issuer
- the final MCP tool catalog is reflected in docs and CI
