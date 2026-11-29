# TraceIQ — Master AI Agent Context & System Architecture

> **Purpose of this Document**:  
> This file serves as the definitive, single-source-of-truth architectural and operational context for any AI coding agent (e.g., Claude, Cursor, Antigravity, Devin, Codex) interacting with the **TraceIQ** repository. An agent reading this document can understand the platform's purpose, design, data models, workflows, API contracts, and security boundaries **without needing to scan the entire codebase**.

---

## 1. Executive Summary & Problem Domain

### What is TraceIQ?
**TraceIQ** is an autonomous code intelligence, blast radius analysis, and continuous compliance platform designed to eliminate **"Merge Anxiety"** in modern software engineering teams.

### Core Problems Solved
1. **Transitive Regressions ("Merge Anxiety")**: Developers modifying a shared utility, database model, or internal API cannot easily predict which distant microservices or downstream modules will break.
2. **Requirement Drift**: Product acceptance criteria written in Jira drift away from actual code implementations over time, creating undocumented compliance violations.
3. **Superficial Code Reviews**: Manual pull request reviews routinely miss subtle contract violations, untested transitive call paths, and failing CI pipeline correlations.
4. **Governed AI Coding Agent Access**: External coding agents require deep codebase access, but direct execution poses severe risks of unapproved mutations, cross-tenant data leaks, or unmonitored repository alterations.

### TraceIQ's Solution Pipeline
```
[ Product Requirements / Jira 3LO ] 
                 │
                 ▼
[ Tree-sitter AST & Directed Call Graph ] ──(Tri-Signal RRF k=60)──► [ 2-Hop Blast Radius Engine ]
                 │                                                                 │
                 ▼                                                                 ▼
[ Governed MCP Server (28 Tools) ] ◄──(Redis 300s Approval Gate)─── [ LangGraph AI Coding Agent ]
                 │                                                                 │
                 ▼                                                                 ▼
[ GitHub Checks & Live CI Correlation ] ◄─────────────────────────── [ Automated Line-Level PR Review ]
```

---

## 2. Technology Stack & Platform Runtimes

| Layer | Technologies | Key Responsibilities |
| :--- | :--- | :--- |
| **Frontend UI** | **Next.js 16 (App Router)**, **React 19**, **Turbopack**, **TypeScript 5.x**, **Tailwind CSS v4** | Client hydration, optimistic mutations, real-time SSE subscriptions, documentation visuals. |
| **Frontend State** | **TanStack Query v5**, **Zustand** | Multi-tenant workspace scoping, query caching, optimistic UI updates, modal state. |
| **API Gateway** | **FastAPI 0.115+ (Python 3.11+)**, **Pydantic v2**, **Uvicorn ASGI** | High-concurrency async REST routes, request validation, tenant isolation middleware. |
| **Identity & IAM** | **Clerk IAM**, **PyJWT (RS256 JWKS)**, **OAuth 2.1 PKCE** | Offline JWT signature verification via cached JWKS; federated consent screen for MCP. |
| **Relational & Vector DB** | **Neon PostgreSQL 16**, **pgvector 0.7+**, **SQLAlchemy 2.0 (asyncpg)** | Multi-tenant relational schema, HNSW vector cosine search, GIN tsvector lexical full-text index. |
| **Message Bus & Cache** | **Redis 7.x (TLS)**, **Celery 5.4+** | Asynchronous background worker tasks, single-flight mutex locks, 300s MCP approval challenge state. |
| **Code Syntax Analysis** | **Tree-sitter native grammars** (Python, TS/JS, Go, Rust, Java, C/C++) | AST extraction, intact function/class chunking, directed dependency call graph generation. |
| **Hybrid Search Engine** | **Reciprocal Rank Fusion ($k=60$)** | Tri-signal ranking merging dense 384d vector cosine, PostgreSQL `tsvector`, and AST exact symbols. |
| **Multi-Provider AI** | **Google Gemini** (`gemini-3.5-flash-lite`), **Groq** (`llama-3.3-70b`), **OpenCode Zen** | Multi-provider fallback router with automated circuit breaking, cooldowns, and structured outputs. |
| **Agent Orchestration** | **LangGraph**, **LangChain Core** | Stateful multi-turn code assistant with `@mention` DB resolution and Human-in-the-Loop checkpoints. |
| **Agent Protocol (MCP)** | **Official MCP Python SDK 1.2+**, **Streamable HTTP + Stdio** | RFC 9728 resource discovery, RFC 7591 dynamic client registration, Two-Step Redis Approval Gate. |
| **Integrations** | **GitHub REST/Checks API (PyGithub / Octokit)**, **Atlassian Jira REST v3 & ADF** | HMAC-SHA256 verified webhooks, bidirectional ticket transitions, PR inline review comments. |

---

## 3. High-Level System Architecture (4-Tier Model)

```
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│ TIER 1 // CLIENT & INGRESS                                                                     │
│  - Next.js 16 Web Application (:3000)                                                          │
│  - External Coding Agents: Antigravity CLI (agy), Claude Desktop, Cursor                       │
└────────────────────────┬───────────────────────────────────────┬───────────────────────────────┘
                         │                                       │
                         ▼                                       ▼
┌────────────────────────────────────────┐     ┌─────────────────────────────────────────────────┐
│ TIER 2 // GATEWAY & GOVERNANCE         │     │ IDENTITY FEDERATION                             │
│  - FastAPI Gateway (:8000)             │◄────┤  - Clerk IAM (Public RS256 JWKS offline cache)  │
│  - Governed TraceIQ MCP Server (/mcp)  │     └─────────────────────────────────────────────────┘
│  - Redis 7.x TLS Broker & Locks (:6379)│
└────────────────────────┬───────────────┘
                         │
                         ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│ TIER 3 // INTELLIGENCE & WORKER CORE                                                           │
│  - Celery Distributed Workers (AST Indexing, PR Reviews, Embeddings)                           │
│  - Tree-sitter Multi-Language Grammars (Python, TS, Go, Rust, Java, C/C++)                     │
│  - Tri-Signal Reciprocal Rank Fusion Search (RRF k=60, sub-15ms)                               │
│  - 2-Hop Graph Blast Radius Engine (PostgreSQL Recursive CTEs)                                 │
│  - MultiProviderRouter (Gemini 3.5 Flash Lite ──► Groq LPU ──► OpenCode Zen)                   │
└────────────────────────┬───────────────────────────────────────────────────────────────────────┘
                         │
                         ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│ TIER 4 // PERSISTENCE & EXTERNAL SAAS BOUNDARY                                                 │
│  - Neon PostgreSQL 16 + pgvector (HNSW Index, GIN tsvector, Relational Data)                   │
│  - Atlassian Jira Cloud (OAuth 2.0 3LO, ADF Converter, Fernet enc:v1: Encryption)              │
│  - GitHub Platform (Checks API, Webhooks, Line Comments)                                       │
│  - Google AI Studio (Gemini Embedding 2 384d Dense Vectors)                                    │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Repository Directory Structure

```
TraceIQ/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI application entrypoint, lifespan, CORS, routers
│   │   ├── core/                    # Core infrastructural singletons
│   │   │   ├── config.py            # Pydantic BaseSettings (all backend environment vars)
│   │   │   ├── security.py          # Cryptography, HMAC verification, Fernet enc:v1: tokens
│   │   │   └── deps.py              # FastAPI dependencies (get_db, get_current_user, Clerk JWKS)
│   │   ├── db/                      # Database engine and models
│   │   │   ├── session.py           # Async SQLAlchemy sessionmaker & engine pooling
│   │   │   ├── base.py              # DeclarativeBase with shared UUID/timestamp mixins
│   │   │   └── models/              # ORM models (workspace, repo, requirement, ast, mcp)
│   │   ├── modules/                 # Modular domain subsystems
│   │   │   ├── auth/                # Clerk identity synchronization & membership
│   │   │   ├── workspaces/          # Multi-tenant workspace management & invite tokens
│   │   │   ├── github/              # Repositories, webhooks, PR review engine, CI checks
│   │   │   ├── jira/                # Jira Cloud OAuth 2.0 (3LO), ADF converter, webhooks
│   │   │   ├── requirements/        # Product requirement specs, versions (v1->v2), links
│   │   │   ├── analysis/            # Blast radius calculation, risk assessment, coverage
│   │   │   └── retrieval/           # Tree-sitter parsers, 384d embeddings, RRF search engine
│   │   ├── mcp/                     # TraceIQ Custom Model Context Protocol (MCP) Server
│   │   │   ├── server.py            # FastMCP / Official MCP SDK initialization
│   │   │   ├── stdio.py             # CLI launcher (`traceiq-mcp`) with clean stdout/stderr
│   │   │   ├── auth/                # RFC 8414, RFC 7591 DCR, RFC 9728 metadata, PKCE routes
│   │   │   ├── policy/              # ActorContext, workspace RBAC, Redis 2-Step Approval Gate
│   │   │   └── tools/               # 28 Governed domain tools (repos, reqs, jira, reviews)
│   │   ├── workers/                 # Celery task definitions
│   │   │   ├── celery_app.py        # Celery application initialization with Redis broker
│   │   │   ├── repo_index.py        # Background AST parsing, chunking, and embedding
│   │   │   └── pr_review.py         # Async automated PR review synthesis and CI correlation
│   │   └── ai/                      # AI providers and agent state machines
│   │       ├── providers/           # MultiProviderRouter (Gemini, Groq, OpenCode Zen)
│   │       ├── langgraph/           # LangGraph stateful multi-agent supervisor workflow
│   │       └── prompts/             # System prompts for blast radius, reviews, and Jira sync
│   ├── tests/                       # Pytest test suite
│   │   ├── conftest.py              # Test database fixtures, mock Redis, client fixtures
│   │   └── mcp/                     # 58 MCP protocol, auth, approval, and tool unit tests
│   ├── pyproject.toml               # Poetry/pip project config with CLI entrypoint `traceiq-mcp`
│   └── uv.lock                      # Fast reproducible Python dependency lockfile
│
├── frontend/
│   ├── app/                         # Next.js 16 App Router
│   │   ├── layout.tsx               # Root layout, ClerkProvider, TanStack Query client
│   │   ├── page.tsx                 # Public marketing landing page
│   │   ├── docs/page.tsx            # Technical web documentation page
│   │   ├── dashboard/page.tsx       # Workspace overview, metrics, connected integrations
│   │   ├── repositories/page.tsx    # GitHub repository connection & AST indexing jobs
│   │   ├── requirements/page.tsx    # Requirement specs, version history, Jira link modal
│   │   ├── traceability/page.tsx    # Traceability compliance matrix & audit view
│   │   ├── pull-requests/page.tsx   # Pull requests list, review status, blast radius links
│   │   ├── pr-reviews/[id]/page.tsx # Detailed PR review findings, AST gap diff, CI correlation
│   │   ├── agent/page.tsx           # LangGraph AI Coding Agent chat interface with @mentions
│   │   ├── workspaces/page.tsx      # Multi-tenant workspace switcher & member role management
│   │   └── mcp/authorize/page.tsx   # Interactive OAuth 2.1 consent screen for external agents
│   ├── components/                  # Reusable UI component library
│   │   ├── docs/                    # Docs navigation, search modal, table of contents
│   │   │   └── architecture/        # 6 Interactive monochrome blueprint diagrams
│   │   ├── landing/                 # Landing page visual components (AgentChatbotVisual, etc.)
│   │   └── ui/                      # Base primitives (button, badge, modal, input, dropdown)
│   ├── features/                    # Modular feature-specific hooks, stores, and components
│   │   ├── agent/                   # Agent chat hook, mention autocomplete, streaming
│   │   ├── analysis/                # Job polling hook, blast radius graph visualizer
│   │   ├── github/                  # Repository actions, branch selector, CI badge
│   │   ├── jira/                    # Jira connect button, project picker, transition modal
│   │   ├── pr-reviews/              # PR review diff viewer, CI correlation panel
│   │   └── requirements/            # Requirement editor, version diff viewer
│   ├── lib/                         # Client utilities
│   │   ├── api.ts                   # Axios client with Clerk JWT interceptor & X-Workspace-Id
│   │   └── utils.ts                 # Formatting, class merging (cn), date helpers
│   ├── package.json                 # Frontend dependencies (Next 16, React 19, Tailwind)
│   └── vitest.config.ts             # Vitest test runner configuration
│
├── docs/                            # Markdown documentation & architecture specs
│   ├── architecture/                # Archify JSON architecture specifications
│   ├── mcp/                         # Detailed MCP guides, API contracts, deployment specs
│   └── guides/                      # Setup and usage guides
├── AGENT_HANDOFF.md                 # Granular handoff and implementation notes for MCP
└── CONTEXT.md                       # THIS DOCUMENT (Universal AI Agent Context Guide)
```

---

## 5. Core Data Models & Database Schema

All database models reside in `backend/app/db/models/`. Multi-tenancy is enforced via a mandatory foreign key to `workspaces.id` on every domain entity.

### Entity Relationship Diagram (Mental Model)
```
Workspace (1)
 ├── User Memberships (N) [Roles: admin, member, viewer]
 ├── Repositories (N)
 │    ├── Branches (N)
 │    ├── CodeChunks (N) [Tree-sitter units + 384d pgvector + GIN tsvector]
 │    ├── CodeDependencies (N) [Directed Caller-to-Callee Edges]
 │    ├── CodeSymbols (N) [Classes, Functions, Interfaces]
 │    └── PullRequests (N)
 │         ├── PullRequestReviews (N) [Automated Gap Findings]
 │         └── CheckRuns (N) [GitHub Actions CI Status Correlation]
 ├── Requirements (N)
 │    ├── RequirementVersions (N) [Immutable Snapshots: v1 -> v2]
 │    └── RequirementLinks (N) [Mapped to Repositories & AST CodeChunks]
 ├── JiraIntegrations (N) [Atlassian Cloud 3LO Tokens with Fernet enc:v1:]
 └── McpOAuthClients (N) [RFC 7591 Dynamic Registration]
      ├── McpGrants (N) [OAuth 2.1 Refresh & Access Grants, SHA-256 hashed]
      └── McpPendingApprovals (N) [Redis-backed 300s TTL mutation challenges]
```

### Key Models & Schemas

#### 1. Multi-Tenant Workspace (`workspaces`, `workspace_members`)
- `workspaces`: `id (UUID)`, `name`, `slug (unique)`, `created_at`.
- `workspace_members`: `workspace_id (FK)`, `user_id (Clerk subject)`, `role ('admin' | 'member' | 'viewer')`.
- *Security Rule*: Every backend endpoint verifies the user's role in the header `X-Workspace-Id`.

#### 2. Code Intelligence & AST Storage (`code_chunks`, `code_dependencies`, `code_symbols`)
- `code_chunks`:
  - `id (UUID)`, `repository_id (FK)`, `file_path`, `start_line`, `end_line`.
  - `chunk_type`: `'function' | 'class' | 'struct' | 'interface' | 'module'`.
  - `chunk_content`: Complete, intact syntax declaration.
  - `context_breadcrumbs`: Prepend header (e.g. `// Context: auth/guard.py > TokenGuard > dispatch`).
  - `embedding`: 384-dimensional dense vector (`vector(384)`) with an HNSW cosine index.
  - `chunk_tsvector`: Full-text search vector with an inverted GIN index for exact keyword matching.
- `code_dependencies`:
  - `source_file`, `source_symbol`, `target_file`, `target_symbol`, `dependency_type` (`'calls' | 'imports' | 'inherits'`).
  - Powers recursive PostgreSQL CTEs to trace 1-hop and 2-hop blast radius in $<15\text{ms}$.
- `code_symbols`:
  - `name`, `kind` (`'class' | 'method' | 'function'`), `file_path`, `line_number`.

#### 3. Requirements & Traceability (`requirements`, `requirement_versions`, `requirement_links`)
- `requirements`: `id (UUID)`, `workspace_id (FK)`, `title`, `key (e.g. SAM1-4)`, `current_version_id`.
- `requirement_versions`:
  - `requirement_id (FK)`, `version_number (1, 2, 3...)`, `description (Markdown)`, `status`, `jira_updated_at`.
  - When Jira webhooks report an update, a new immutable version is appended; history is never overwritten.
- `requirement_links`:
  - Binds a `requirement_id` to a `repository_id` or `code_chunk_id` with an explicit semantic confidence score.

#### 4. Pull Requests & CI Checks (`pull_requests`, `pull_request_reviews`, `check_runs`)
- `pull_requests`: `repository_id (FK)`, `github_pr_id`, `number`, `title`, `diff_content`, `head_sha`.
- `pull_request_reviews`: `pr_id (FK)`, `overall_status` (`'pass' | 'gap_detected' | 'warning'`), `findings (JSONB)`, `suggested_diff`.
- `check_runs`: `pr_id (FK)`, `suite_name`, `status`, `conclusion` (`'success' | 'failure'`), `failed_tests (JSONB)`.

#### 5. Jira 3LO Integration (`jira_integrations`, `jira_audit_logs`)
- `jira_integrations`:
  - `workspace_id (FK)`, `cloud_id`, `client_id`, `encrypted_access_token`, `encrypted_refresh_token`, `expires_at`.
  - Tokens are encrypted at rest using Fernet with key rotation prefix `enc:v1:`.
  - Token refresh operations acquire an atomic Redis single-flight mutex (`jira:refresh:{cloud_id}`) with 30s TTL.

#### 6. MCP Governance (`mcp_oauth_clients`, `mcp_grants`)
- `mcp_oauth_clients`: Registered coding agent clients (RFC 7591 DCR).
- `mcp_grants`: Grants with SHA-256 hashed refresh/access tokens, cryptographic RS256 signatures, and exact scopes (`read`, `write`, `admin`, `external`).

---

## 6. Key Technical Pipelines & Algorithms

### Pipeline 1: AST Parsing & Hierarchical Breadcrumb Injection
Located at: `backend/app/workers/repo_index.py` & `backend/app/modules/retrieval/services/parser.py`
1. When a repo is indexed, Celery workers download the branch tarball or clone the repository.
2. Tree-sitter parsers parse files according to grammar specifications.
3. Rather than splitting on arbitrary token boundaries, TraceIQ identifies **intact structural units** (classes, functions).
4. Each chunk is prepended with a **hierarchical breadcrumb header**:
   ```
   // Context: backend/app/modules/auth/guard.py > TokenGuard > dispatch
   ```
5. Chunks are dispatched to Google Gemini (`gemini-embedding-2`) to produce 384-dimensional dense vectors.
6. Directed caller/callee relationships are extracted and bulk-upserted into `code_dependencies`.

### Pipeline 2: Sub-15ms Tri-Signal Reciprocal Rank Fusion (RRF $k=60$)
Located at: `backend/app/modules/retrieval/services/semantic.py:16`
Pure vector embeddings miss exact symbol names (e.g., `verify_jwt_token`), while lexical search misses conceptual synonyms. TraceIQ evaluates 3 signals concurrently in a single SQL query:
$$RRF\_Score(d) = \sum_{m \in M} \frac{w_m}{60 + r_m(d)}$$
1. **Signal 1 (Dense Vectors, $w=1.0$)**: pgvector cosine distance `<=>` against the HNSW index.
2. **Signal 2 (Lexical Full-Text, $w=0.8$)**: PostgreSQL `ts_rank_cd(chunk_tsvector, query)` using the GIN index.
3. **Signal 3 (AST Symbols, $w=1.2$)**: Exact and ILIKE prefix match against `code_symbols`.
- Yields top code candidates with high precision without invoking a slow, expensive re-ranking LLM.

### Pipeline 3: 2-Hop Blast Radius Traversal
Located at: `backend/app/modules/retrieval/services/graph.py:54`
When a requirement is queried or a PR diff is submitted:
1. **Depth 0 (Seeds)**: Candidate code functions matching the query via Tri-Signal RRF.
2. **Depth 1 (Direct Callers)**: Recursive SQL CTE queries all files/symbols that directly import or call Depth 0 seeds.
3. **Depth 2 (Transitive Impact)**: Traverses callers of Depth 1 nodes to uncover secondary impact zones, background tasks, and shared API endpoints.
4. Generates an architectural blast radius graph displayed in the UI and supplied to the AI review prompt.

### Pipeline 4: Automated PR Review & Live CI Checks Correlation
Located at: `backend/app/workers/pr_review.py` & `backend/app/modules/github/services/checks.py:434`
1. Ingests PR webhook (`pull_request.opened` or `pull_request.synchronize`).
2. Tree-sitter extracts changed function and class symbols from the PR unified diff.
3. Traverses 2-hop blast radius to find all associated requirements and callers.
4. Correlates failed GitHub Check Runs (`check_run.completed` with `conclusion: failure`) against modified functions.
5. Injects the combined context into the MultiProviderRouter:
   - Does this PR satisfy the acceptance criteria of the linked Jira requirement?
   - Did this PR break any 2-hop downstream caller?
   - Does a failed CI test correlate with an untested AST modification?
6. Publishes structured review findings and inline line comments via the GitHub Checks API.

### Pipeline 5: Jira Cloud 3LO & Webhook Engine
Located at: `backend/app/integrations/jira/client.py` & `backend/app/integrations/jira/adf_converter.py`
1. OAuth 2.0 (3LO) handshake exchanges Atlassian authorization code for rotating tokens.
2. Tokens encrypted with Fernet `enc:v1:`. Refresh calls use Redis `SET NX` locks to avoid invalidating grants under concurrent requests.
3. Registers scoped Jira webhooks (`jira:issue_updated`, `jira:issue_created`).
4. Inbound webhooks parse Atlassian Document Format (ADF) into Markdown, extract acceptance criteria, and append an immutable `RequirementVersion` (`v1 -> v2`).
5. Supports outbound transitions (e.g. `In Progress -> Done`) and publishes rich ADF comments back to Jira.

---

## 7. Model Context Protocol (MCP) Governance Architecture

Located at: `backend/app/mcp/`

TraceIQ provides a custom MCP server allowing external AI agents (such as Antigravity CLI, Claude Desktop, Cursor, Devin) to securely inspect and operate on TraceIQ workspaces.

### 4 Governance Pillars

#### Pillar 1: Dual Transport Gateway (`stdio` & Streamable HTTP)
- **Local Stdio (`traceiq-mcp`)**: Designed for local coding agents running in developer environments. Output to `stdout` is reserved **strictly** for framed JSON-RPC 2.0 messages; all logs, diagnostics, and warnings are redirected to `stderr`. Automatically runs background token refreshes.
- **Hosted Streamable HTTP (`/mcp`)**: Mounted directly on FastAPI at `/mcp`. Runs stateless unbuffered HTTP streaming with Server-Sent Events (SSE) support.

#### Pillar 2: OAuth 2.1 & Standards Compliance
- **RFC 9728**: Protected-resource metadata endpoint (`GET /.well-known/oauth-protected-resource`).
- **RFC 8414**: Authorization server metadata endpoint (`GET /.well-known/oauth-authorization-server`).
- **RFC 7591**: Dynamic Client Registration (DCR) endpoint (`POST /mcp/oauth/register`).
- **PKCE**: Enforces code challenge with `S256` transform on authorization code flows.
- **Clerk Federation**: Authorization code endpoint redirects users to Next.js `/mcp/authorize` where Clerk authenticates the user, presents workspace selection, and prompts for scope approval (`read`, `write`, `admin`, `external`).

#### Pillar 3: Two-Step Redis Approval Gate
Located at: `backend/app/mcp/policy/approval.py`
- Read-only tools execute directly.
- Mutating or destructive operations (e.g. `delete_requirement`, `transition_jira_issue`, `remove_workspace_member`) pause execution and return an `approval_required` challenge payload containing an `approval_id` with a **300-second TTL**.
- Stored in Redis under `mcp:approval:{approval_id}` with strict binding to `user_id`, `workspace_id`, `tool_name`, and normalized arguments.
- A human engineer or authorized policy agent calls `decide_agent_approval` to approve.
- The agent retries the call passing `approval_id`. Redis consumes the key atomically using `GETDEL`, guaranteeing **single-use replay attack immunity**.

#### Pillar 4: Governed 28-Tool Catalog
Located at: `backend/app/mcp/tools/`
Every tool constructs an `ActorContext(user_id, workspace_id, scopes)`, validates PostgreSQL workspace membership roles, and returns bounded, redacted data.

| Tool Group | Tools Included | Governance / Approval |
| :--- | :--- | :--- |
| **Workspace & Context** | `get_workspace_context`, `list_workspace_members`, `invite_workspace_member`, `remove_workspace_member` | Read: Direct • Member Removal: 300s Approval Gate |
| **Repositories & Code** | `list_repositories`, `get_repository_details`, `get_repository_tree`, `read_repository_file`, `trigger_repository_index`, `get_code_symbols`, `get_code_dependencies` | Read: Direct • Index Trigger: Rate-limited async Celery |
| **Search & Blast Radius** | `search_codebase_rrf`, `calculate_blast_radius`, `get_code_chunk_details` | Sub-15ms Tri-Signal RRF • 2-Hop Traversal |
| **Requirements** | `list_requirements`, `get_requirement_details`, `create_requirement`, `update_requirement`, `delete_requirement`, `get_requirement_versions`, `link_requirement_to_code` | Read: Direct • Create/Update/Delete/Link: 300s Approval Gate |
| **Pull Requests & Reviews**| `list_pull_requests`, `get_pull_request_details`, `get_pull_request_review`, `trigger_pull_request_review` | Read: Direct • Review Trigger: Async Celery worker |
| **Jira Integration** | `get_jira_status`, `list_jira_issues`, `get_jira_issue`, `transition_jira_issue`, `sync_jira_issue` | Read: Direct • Status Transition: 300s Approval Gate |
| **Approvals & Jobs** | `decide_agent_approval`, `get_workspace_job_status` | Cryptographic Challenge Resolution • Celery Polling |

---

## 8. MultiProvider AI Routing & Circuit Breaker

Located at: `backend/app/ai/providers/multi_provider.py`

TraceIQ uses a unified multi-provider AI pool with automatic failover and circuit breaker protection:
1. **Primary Tier**: Google Gemini (`gemini-3.5-flash-lite` via LiteLLM) for high-speed structured review outputs and 384d vector embeddings.
2. **Round-Robin Pool**: Groq Cloud (`llama-3.3-70b-versatile` on LPU hardware) for sub-400ms inference.
3. **Failover Pool**: OpenCode Zen (`qwen-coder`) as a dedicated coding fallback.
- **Circuit Breaker Mechanics**: If any provider returns HTTP 429 (rate-limit exhaustion) or 5xx errors, it is placed in a **60-second cooldown**. Next requests are transparently rerouted with **zero user-facing downtime**.

---

## 9. Environment Configuration Reference

### Backend Environment Variables (`backend/.env`)

```ini
# Core Configuration
ENVIRONMENT=development
PROJECT_NAME="TraceIQ Backend"
API_V1_STR="/api/v1"
BACKEND_CORS_ORIGINS=["http://localhost:3000","https://traceiqoffi.vercel.app"]

# Database & Redis Persistence
DATABASE_URL=postgresql+asyncpg://user:pass@ep-cool-neon.region.aws.neon.tech/traceiq?ssl=require
REDIS_URL=rediss://default:token@host.upstash.io:6379

# Clerk Identity Provider
CLERK_SECRET_KEY=sk_test_...
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_ISSUER_URL=https://your-tenant.clerk.accounts.dev
CLERK_JWKS_URL=https://your-tenant.clerk.accounts.dev/.well-known/jwks.json

# Multi-Provider AI Inference
GEMINI_API_KEY=AIzaSy...
GROQ_API_KEY=gsk_...
OPENCODE_API_KEY=zen_...
AI_PRIMARY_MODEL=gemini/gemini-3.5-flash-lite
AI_FALLBACK_MODEL=groq/llama-3.3-70b-versatile

# Security & Encryption (Fernet)
SECRET_KEY=your-32-byte-hex-secret-key-for-jwt-signing
ENCRYPTION_KEY=fernet-base64-encoded-encryption-key-32bytes=

# GitHub App / Platform Ingestion
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n..."
GITHUB_WEBHOOK_SECRET=your-hmac-webhook-secret

# Atlassian Jira Cloud Integration
JIRA_CLIENT_ID=your-atlassian-oauth-client-id
JIRA_CLIENT_SECRET=your-atlassian-oauth-client-secret
JIRA_REDIRECT_URI=http://localhost:8000/api/v1/jira/oauth/callback
JIRA_WEBHOOK_SECRET=your-jira-webhook-hmac-secret

# Model Context Protocol (MCP) Server
MCP_SERVER_ENABLED=true
MCP_HOST=0.0.0.0
MCP_PORT=8000
MCP_ISSUER=http://localhost:8000
MCP_PUBLIC_URL=http://localhost:8000
MCP_APPROVAL_TTL_SECONDS=300
```

### Frontend Environment Variables (`frontend/.env.local`)

```ini
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
```

---

## 10. Developer & AI Agent Operations Cheatsheet

### Starting Local Services

```bash
# 1. Start Backend FastAPI Gateway
cd backend
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 2. Start Celery Background Worker
cd backend
uv run celery -A app.workers.celery_app worker --loglevel=info --concurrency=4

# 3. Start Frontend Next.js Client
cd frontend
npm run dev # Runs on http://localhost:3000
```

### Running Test Suites

```bash
# Backend Test Suite (Fast hermetic tests, including MCP)
cd backend
uv run pytest -q tests/mcp

# Frontend Typecheck & Vitest Suites
cd frontend
npx tsc --noEmit
npm test

# Production Build Verification
cd frontend
npm run build
```

### Testing the MCP Server Locally

```bash
# Launch Stdio Daemon via Python module
cd backend
uv run python -m app.mcp.stdio serve

# Or using the console script
uv run traceiq-mcp serve

# Verify RFC 9728 Discovery Endpoint
curl -s http://localhost:8000/.well-known/oauth-protected-resource | jq .

# Verify RFC 8414 Authorization Server Metadata
curl -s http://localhost:8000/.well-known/oauth-authorization-server | jq .
```

---

## 11. Golden Rules for Modifying TraceIQ

When implementing features, fixing bugs, or refactoring code in this repository, **you must adhere to these inviolable rules**:

1. **Always Enforce Multi-Tenant Workspace Isolation**:
   - Every database query must filter by `workspace_id`.
   - Never assume an entity ID is globally unique across tenants.
   - Always extract `workspace_id` from the verified session or `ActorContext`.

2. **Never Bypass the Two-Step Approval Gate**:
   - Any new tool or endpoint that mutates state (creates, updates, deletes, transitions) must require an approval challenge when invoked by an agent.
   - Never accept a client-provided boolean `confirm=true` as authorization. Only single-use Redis-stored `approval_id`s consumed via `GETDEL` are valid.

3. **Keep MCP Stdio Clean**:
   - When writing code in `backend/app/mcp/` or CLI entrypoints, **never write plain `print()` statements to `stdout`**.
   - Output on `stdout` is reserved strictly for framed JSON-RPC 2.0 messages. All logging, warnings, and error messages must go to `sys.stderr` or python `logging`.

4. **Preserve Requirement Version Immutability**:
   - When Jira syncs ticket updates or users edit requirements, **never update the existing version in-place**.
   - Always append a new `RequirementVersion` row (`version_number = current + 1`) to preserve historical audit logs and compliance traceability.

5. **Maintain Minimalist Monochrome Design on Documentation Visuals**:
   - All visual diagrams under `frontend/components/docs/architecture/` and `frontend/components/landing/` must strictly adhere to the **Swiss Minimalist monochrome blueprint theme**.
   - Canvas: Obsidian `#090D14` with a 24px dot-matrix grid.
   - Borders: Crisp `border-white/10` with high-contrast white active states.
   - Wireframes: Elegant dotted connectors (`strokeDasharray="4 4"`) with directional arrowheads.
   - Avoid clashing saturated neon colors (no harsh green, cyan, purple, or pink boxes).

---

*End of Context Document. For MCP-specific implementation logs and verification test cases, also see `AGENT_HANDOFF.md`.*
