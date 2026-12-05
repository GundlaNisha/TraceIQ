<p align="center">
  <img src="frontend/public/logo.png" alt="TraceIQ Logo" width="128" />
</p>

<h1 align="center">TraceIQ</h1>

<p align="center">
  <strong>Multi-repository project intelligence, shared product requirements, code impact analysis, a governed AI agent, and production-focused pull request reviews.</strong>
</p>

<p align="center">
  <a href="https://traceiqoffi.vercel.app"><img src="https://img.shields.io/badge/Production-Live_Platform-1B2A4A?style=for-the-badge&logo=vercel" alt="Production Demo" /></a>
  <a href="https://traceiqoffi.vercel.app/docs"><img src="https://img.shields.io/badge/Docs-Architecture_%26_API-059669?style=for-the-badge&logo=googledocs&logoColor=white" alt="Documentation" /></a>
  <a href="https://nextjs.org"><img src="https://img.shields.io/badge/Frontend-Next.js_16_App_Router-black?style=for-the-badge&logo=next.js" alt="Next.js 16" /></a>
  <a href="https://fastapi.tiangolo.com"><img src="https://img.shields.io/badge/Backend-FastAPI_Python_3.11+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
  <a href="https://github.com/pgvector/pgvector"><img src="https://img.shields.io/badge/Vector_DB-Postgres_+_pgvector-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL pgvector" /></a>
  <a href="https://langchain-ai.github.io/langgraph/"><img src="https://img.shields.io/badge/Agent-LangGraph_+_MultiProvider-4285F4?style=for-the-badge&logo=google" alt="LangGraph & Gemini" /></a>
</p>

> 📚 **Technical Guides & Architecture Blueprints**:
> - [**How It Works & Presentation Defense Guide (`HOW_IT_WORKS.md`)**](HOW_IT_WORKS.md) — Technical explainer, 7-step code change lifecycle, 19 presentation terms (*hybrid search*, *2-hop blast radius*, *RRF $k=60$*, *atomic `GETDEL`*), and 7 reviewer defense Q&As.
> - [**AI Agent Context Blueprint (`CONTEXT.md`)**](CONTEXT.md) — Comprehensive technical mental model, architecture, database schemas, pipelines, MCP governance, and golden rules for AI coding agents.
> - [**MCP Server Handoff & Logs (`AGENT_HANDOFF.md`)**](AGENT_HANDOFF.md) — Model Context Protocol implementation details, RFC standards, and 15/15 live test verification logs.

---

## ⚡ Executive Summary

Engineering teams frequently suffer from **"Merge Anxiety"**—the justified fear that altering a shared utility, database model, or API contract will trigger silent, breaking downstream regressions in distant modules. Product requirements written in Jira or project documents can drift from code, while manual reviews miss security, reliability, and acceptance-criteria gaps across repositories.

**TraceIQ** connects **Jira requirements and shared project documents &rarr; repositories linked to a project &rarr; AST code dependency graphs &rarr; impact analysis and pull request reviews &rarr; GitHub CI and Jira workflow state**. Team members can use the AI agent in autonomous or permission-required mode.

TraceIQ connects multiple GitHub repositories to a project, indexes their code, and lets teams maintain shared project documents as source material across the linked repositories. It generates Abstract Syntax Tree (AST) code graphs, searches with **Reciprocal Rank Fusion ($k=60$)**, analyzes caller chains, and reviews pull requests against supplied Jira criteria, central project documents, and general correctness and security concerns. Reviews can include concrete code suggestions. A stateful `@mention`-aware **LangGraph AI Agent** can run tasks directly or pause for approval, depending on the selected execution mode.

---

## 📊 Engineering Capabilities

| Capability | Approach | Implementation |
| :--- | :--- | :--- |
| **Hybrid Search** | **Vector + text + symbols** | Reciprocal Rank Fusion ($k=60$) combines dense vectors, full-text `tsvector`, and AST symbol lookup |
| **AST Indexing** | **Incremental** | Tree-sitter parses supported languages into code units, symbols, and dependency edges; unchanged files can be skipped by content hash |
| **Transitive Impact** | **2-Hop Graph Traversal** | Expands relevant code candidates to direct and second-degree callers over PostgreSQL dependency data |
| **Embeddings** | **Configured provider** | Dense vectors support semantic retrieval through pgvector; provider and dimensions are configured in the backend |
| **API Gateway** | **Async FastAPI** | Pydantic v2 schemas and connection-pooled SQLAlchemy sessions handle API requests |
| **Web Client** | **Next.js App Router** | React Server and Client Components, TanStack Query, and workspace-scoped client state |
| **Requirement Traceability** | **Per mapped repository** | Tracks each requirement/repository pair against impact analysis and the latest linked PR review iteration |
| **Requirement Sync** | **Webhook and on-demand sync** | Inbound HMAC-SHA256 verified Jira webhooks update versioned `RequirementVersion` snapshots (`v1 -> v2`), with manual sync available when needed |

---

## 🧠 Core Engineering Capabilities

### 1. High-Throughput Code Indexing & AST Dependency Graphs
- **Multi-Language Tree-sitter Grammars**: Extracts classes, methods, functions, types, interfaces, and import statements across Python, TypeScript, JavaScript, Go, Rust, Java, and C/C++.
- **Hierarchical Context Breadcrumb Injection**: Instead of slicing text at arbitrary token limits, TraceIQ keeps functions and classes intact and prepends architectural location headers prior to embedding:
  ```python
  // Context: app/modules/auth/guard.py > TokenGuard > validate_session
  async def validate_session(token: str) -> Session:
      payload = await jwt_decoder.verify(token)
      if not payload.valid:
          raise UnauthorizedError()
      return await session_store.touch(payload.sub)
  ```
- **Directed Code Graphs (`code_dependencies`)**: Persists directed edges across files, mapping upstream callers, downstream imports, and cross-package references into relational tables for instant traversal.

### 2. Hybrid Code Search (Reciprocal Rank Fusion)
Pure vector similarity fails on exact variable names and schema IDs, while lexical keyword search misses conceptual synonyms. TraceIQ evaluates three independent search signals and merges them using **Reciprocal Rank Fusion (RRF)**:
$$RRF(d) = \sum_{m \in M} \frac{1}{k + r_m(d)} \quad (k = 60)$$
1. **Dense Vector Cosine Distance**: `pgvector` HNSW index with Google Gemini 384-dimensional embeddings.
2. **Lexical Full-Text Search**: PostgreSQL `tsvector` and `tsquery` with language-specific English stemming.
3. **AST Symbol Lookup**: Exact and prefix matches against the `code_symbols` index.

### 3. Graph-Augmented 2-Hop Blast Radius Engine
- **Deterministic 3-Stage Expansion**:
  - **Depth 0 (Seeds)**: Core candidate functions retrieved via RRF matching requirement semantics.
  - **Depth 1 (Direct Callers)**: Upstream files and services that directly invoke the seed methods.
  - **Depth 2 (Transitive Impact)**: Second-degree caller chains, background worker triggers, and shared data contracts.
- **Risk Assessment Matrix**: Generates structural context prompts for LLMs (Google Gemini 3.6 Flash / LiteLLM) to determine risk classifications (**High**, **Medium**, **Low**), impacted file summaries, and confidence percentages.

### 4. Zero-Click Jira OAuth 2.0 (3LO), Auto-Webhooks & Bidirectional Sync
- **1-Click Atlassian OAuth 2.0 (3LO)**: Authorize Jira Cloud with single-use Redis CSRF `state`, automatic `cloud_id` discovery, and Fernet (`enc:v1:`) AES encryption at rest (`CREDENTIAL_ENCRYPTION_KEY`)—never exposing OAuth tokens or webhook secrets to client responses.
- **Rotating Refresh Token Safety**: Serializes Atlassian OAuth token rotation behind a Redis single-flight distributed lock (`acquire_lock` / `release_lock`) with double-checked expiry so concurrent requests never invalidate active grants.
- **Auto-Registered Dynamic Webhooks**: Registers scoped HTTPS Jira Cloud dynamic webhooks automatically on OAuth callback (`PUBLIC_BACKEND_URL`) with 30-day lease renewal (`POST /api/v1/jira/oauth/webhook/sync`) and per-tenant routing, plus optional Manual API Token fallback.
- **Auto-Fetch & Default-All Import (`/rest/api/3/search/jql`)**: Automatically opens after connecting Jira and queries up to 100 issues via Jira Cloud's bounded `/rest/api/3/search/jql` API (with Server `/search` fallback), pre-selecting all unimported issues by default while letting engineers uncheck items or toggle manual selection—backed by idempotent `(repository_id, jira_issue_key)` upserts.
- **Atlassian Document Format (ADF) Parser**: Recursive parser (`app/integrations/jira/adf_converter.py`) converting complex nested Atlassian JSON trees (headings, tables, callout panels, code blocks) into clean GitHub-Flavored Markdown.
- **Webhook-First Versioned Auto-Sync & Status Transitions**: Inbound Jira webhooks auto-resync summary, Markdown description, status, priority, and issue type into new `RequirementVersion` snapshots while logging `jira.drift_detected`; when running on localhost without HTTPS webhooks, `POST /api/v1/jira/requirements/sync-all` batch-checks linked keys on tab return.

### 5. Autonomous Pull Request Review Engine
- **GitHub App Webhook Ingestion**: Automatically triggered when PRs are opened or new commits are pushed (`pull_request.opened`, `pull_request.synchronize`).
- **Attached Requirement Traceability**: Surfaces `requirement_title`, `requirement_jira_issue_key`, `requirement_jira_status`, and `requirement_version_number` across `/pr-reviews`, `/pr-reviews/[id]`, and `/pull-requests`, with automatic Jira key matching in the **Review PR** modal.
- **Per-File AST Patch Chunking**: Deconstructs raw unified diffs into syntax-aware per-file modifications and displays them in an interactive side-by-side diff viewer.
- **Requirement and General Engineering Review**: When Jira criteria or central project documents are available, checks those sources in addition to correctness, security, reliability, performance, and test coverage. Without requirement context, it still performs a general code review and does not invent requirement gaps.
- **Grounded Code Suggestions**: Provides small, concrete code snippets tied to files in the pull request diff when the supplied evidence supports a useful improvement.
- **Impact Context**: Uses project documents and linked requirements during impact analysis and PR review, scoped to the project's linked repositories.
- **Automated GitHub PR Timeline Comments**: Publishes structured review summaries with severity badges directly to the GitHub PR conversation timeline.
- **On-Demand Reruns**: Re-evaluate PRs with updated criteria or custom prompts in place.

### 6. Multi-Tenant Team Workspaces & RBAC
- **Workspace Scoping (`X-Workspace-Id`)**: Seamlessly toggle between a private Personal Workspace and collaborative Team Workspaces with automatic self-healing if a persisted workspace becomes stale across resets or user switches.
- **Role-Based Access Control**: Strict permissions enforced across `Owner`, `Admin`, `Member`, and `Viewer`.
- **Tokenized Invite Links**: 1-click team member onboarding via cryptographically secure expiring URLs (`/join/[token]`).
- **Repository Mobility**: Seamlessly transfer repositories and their pre-computed AST indexes between personal and team workspaces.

### 7. Multi-Repository Projects & Central Documents
- **Project Repository Groups**: Link multiple repositories from a workspace to one project and manage the group from **Projects**.
- **Shared Source Documents**: Upload up to 10 project documents per request in Markdown, text, PDF, or DOCX format. Each file is limited to 1 MiB. The current document version is shared as context across the project's linked repositories for impact analysis and PR reviews.
- **Versioning and Review**: Documents are parsed into text, versioned, previewable, and removable by workspace members with the required project permissions. TraceIQ does not convert a document into a requirement automatically; add Jira or canonical requirements separately.
- **Storage**: Project document text and metadata are stored in PostgreSQL. Repository snapshots use private, S3-compatible Neon Object Storage when configured.

### 8. Interactive Requirement Management
- **Instant Search & Multi-Filter**: Filter specifications in real time by title, Jira ticket key (e.g., `SAM1-4`), or repository.
- **Zero-Hover Action Toolbar**: Instant access to **Analyze Blast Radius**, **Sync Jira**, **Transition Status**, **Post Comment**, and **Edit**.
- **Slide-in Inspector Drawer**: Side drawer featuring clean document reading, 1-click Markdown copying, and an interactive **Version History Timeline**.

### 9. Live GitHub CI Checks & Blast-Radius Correlation Engine (Commit `07666b3`)
- **Live Status Badges (`GET /api/v1/github/pull-requests/checks`)**: Real-time CI check runs tracking directly in pull request lists and detail views with passing/failing/pending status pills, check durations, and deep links to GitHub Actions logs.
- **Automated Failure Correlation (`GET /api/v1/github/pull-requests/ci-correlation`)**: Cross-references failing CI checks with the files flagged in the PR review's 2-hop blast-radius impact analysis. Returns deterministic verdicts:
  - `clean`: All CI checks passing (green).
  - `in_scope`: One or more failing checks directly overlap files or modules flagged in TraceIQ's predicted blast radius (`in_blast_radius`).
  - `unrelated`: CI failures are outside the predicted impact radius (e.g. global lint error, flaky infra, unrelated test).
- **CI-Aware AI Code Reviews**: The automated PR review engine ingests `<ci_status>` in real time. When CI is failing, TraceIQ automatically refuses to present the PR as safe to merge and elevates severity for findings in files touched by failing checks that overlap the blast radius.

### 10. Repository Actions Health & CI Reliability Analytics (Commit `98bed56`)
- **Interactive Actions Dashboard (`GET /api/v1/github/pull-requests/actions`)**: Dedicated Actions tab in repository details tracking workflow runs, overall success rate, and average run durations.
- **Flaky Workflow Detection**: Identifies "recovery episodes" (a failed run followed by a successful run of the same workflow) to isolate and rank flaky workflows.
- **Mean Time to Resolution (MTTR)**: Measures average duration from initial failure to recovery across closed episodes.
- **Consecutive Streak Tracking**: Computes passing and failing run streaks per workflow with trailing 10-run success rates.

### 11. LangGraph AI Coding Agent
- **Stateful Multi-Agent Orchestration**: LangGraph workflow (`app/modules/agent/graphs/workflow.py`) routing across `supervisor`, `conversational_chat`, `code_explorer`, `verify_implementation`, `pre_review`, and `pr_drafter`.
- **Workspace Context & `@Mention` Binding**: Preserves your Personal or Team Workspace selection, provides top-bar **Repo**, **Story**, and **PR** quick-tag selectors, and opens `AgentMentionMenu` on `@` backed by live GitHub Pull Requests (`GET /api/v1/github/pull-requests`) and TraceIQ PR reviews; auto-indexes bound repositories lacking AST indexes.
- **Execution Modes**: Permission-required mode asks for approval before agent tasks run. Autonomous mode runs the requested task directly. Both modes use the same workspace authorization and tool safety checks.
- **Human-in-the-Loop (HITL) Approval Gates**: Permission-required actions pause and show an approval prompt before execution. The user can approve or reject the task.
- **Real-Time SSE Streaming & Dynamic Titling**: Streams tokens, structured GFM tables, syntax-highlighted code blocks, and tool execution logs over Server-Sent Events (`/api/v1/agent/sessions/{id}/stream`) with automated session titles (`title_generator.py`) and inline renaming.

### 12. Multi-Provider AI Router & Health Telemetry
- **Round-Robin Load Balancing & Instant Failover**: `MultiProviderRouter` (`app/ai/providers/multi_provider.py`) balances requests across **Google Gemini (`gemini-3.5-flash-lite`)**, **NVIDIA Build (`z-ai/glm-5.3-flash`)**, and **Groq** with automatic cooldown recovery on 429/transient errors.
- **Embedding Fallback & Observability**: Combines Google Gemini `gemini-embedding-2` 384-dimensional embeddings with NVIDIA Build / custom endpoint fallback and exposes real-time provider telemetry at `GET /api/v1/health/ai`.
- **Reduced Repeat Work**: Repository indexing uses file-content hashes to skip unchanged files, and AI review dispatch reuses available impact context and limits repeated work where possible.

### 13. Traceability Matrix, Caching & Public Pages
- **Requirement-to-Repository Matrix**: Tracks each requirement for each mapped repository, showing the latest impact analysis, latest review iteration per pull request, run status, and reviewed coverage. Failed and in-progress runs are distinct from completed reviews.
- **Distributed Pattern Cache (`app/core/cache.py`)**: Caches workspace dashboards, repositories, traceability matrices, Jira configs, and invites with scoped pattern invalidation (`invalidate_workspace`, `invalidate_user`) paired with frontend TanStack Query persistence.
- **Public Portal & Atlassian Compliance Routes**: Includes `/docs`, `/contact` (customer support), `/privacy` (Clerk, Atlassian OAuth 3LO & encryption disclosures), `/terms`, `sitemap.xml`, and `robots.txt`.

---

## 🏛️ System Architecture

```mermaid
graph TD
    subgraph Client Layer ["Client Layer (Next.js 16 + React 19)"]
        UI[Next.js 16 Web Dashboard]
        Auth[Clerk Multi-Tenant Auth]
        State[TanStack Query v5 + Zustand]
        Docs[Built-in /docs Portal]
        UI --> Auth
        UI --> State
        UI --> Docs
    end

    subgraph Gateway Layer ["API Gateway (FastAPI + Pydantic v2)"]
        API[FastAPI Async REST Engine]
        CORS[Dynamic CORS & Middleware]
        Runner[In-Process Task Dispatcher]
        API --> CORS
        API --> Runner
    end

    subgraph Data & Cache Layer ["Storage & Message Broker"]
        PG[(PostgreSQL 15+ & pgvector)]
        Redis[(Redis Message Broker)]
        ObjectStore[(Private Neon Object Storage for Repository Snapshots)]
        ProjectDocs[(Project Document Text & Metadata)]
        PG --> ProjectDocs
    end

    subgraph Compute Layer ["Async Compute & Code Intelligence"]
        Jobs[In-Process Jobs on Render Free / Optional Celery]
        LG[LangGraph AI Coding Agent]
        TS[Tree-sitter AST Multi-Language Parser]
        GeminiEmb[Google Gemini Embedding 2 + NVIDIA Build]
        LLM[MultiProviderRouter: Gemini / NVIDIA Build / Groq]
    end

    subgraph External Ecosystem ["External Ecosystem"]
        Jira[Atlassian Jira OAuth 2.0 3LO & Auto-Webhooks]
        GitHub[GitHub App API, Checks & PR Webhooks]
    end

    %% Client to Gateway
    UI -->|Bearer JWT + X-Workspace-Id| API

    %% Gateway to Storage & Agent
    API -->|SQLAlchemy AsyncSession| PG
    API -->|Cache / Locks / Optional Queue| Redis
    API -->|SSE Stream / HITL Checkpoints| LG
    LG --> LLM

    %% Worker Execution Modes
    Runner -.->|Production: Safe In-Process Execution| TS
    API --> Jobs
    Redis -.->|Optional Celery Queue| Jobs
    Jobs --> TS
    Jobs --> GeminiEmb
    Jobs --> LLM

    %% AST & Embedding to Storage
    TS -->|AST Symbols & Dependencies| PG
    GeminiEmb -->|384d Dense Vectors| PG
    TS -->|Repository Snapshots| ObjectStore

    %% External Integrations
    Jira -->|Inbound HMAC Webhooks| API
    API -->|ADF Comments & Status Transitions| Jira
    GitHub -->|PR Webhooks| API
    LLM -->|Inline Code Reviews| GitHub
```

---

## 🔬 Engineering Problem Solving: Production Architecture Highlights

### 1. In-Process Direct Execution & Event Loop Collision Guard (Commit `4fa03e8`)
* **Problem**: In containerized serverless or single-process deployment environments without dedicated Celery worker containers, executing asynchronous background jobs via Celery's eager mode caused `RuntimeError: asyncio.run() cannot be called from a running event loop` when invoked from within FastAPI's async request handlers.
* **Solution**: Developed `app/workers/runner.py` with the `run_async` executor. It inspects the current thread's event loop:
  - If invoked inside a running loop (FastAPI HTTP thread), it schedules the task via `loop.create_task()` and registers it in a strong-reference set to prevent garbage collection while returning an immediate `202 Accepted` HTTP response.
  - If invoked in a separate process or standalone Celery worker, it safely falls back to synchronous `asyncio.run()`.

### 2. High-Performance Multi-Model AI Routing (Commit `5c4f6eb`)
* **Problem**: Fluctuating API rate limits, vendor lock-in, and payload serialization discrepancies between OpenAI, Anthropic, and Google Gemini schemas.
* **Solution**: Unified all AI operations behind `LiteLLMAdapter` with `instructor` structured outputs. The engine dynamically sets Google Gemini as the high-speed default with 0 MB server RAM overhead, while providing automatic fallback to custom base URLs or OpenAI endpoints (`OPENAI_API_BASE`).

### 3. Robust Jira Integration with HMAC Verification & Isolated Sessions (Commit `675ae37` & `38c100e`)
* **Problem**: Jira Cloud webhooks operate over public networks without standard session cookies and transmit complex nested JSON trees (ADF) rather than standard Markdown. Long-running webhook processing frequently collided with request database sessions, producing SQLAlchemy detached instance errors.
* **Solution**:
  - Implemented `verify_jira_webhook_signature` supporting native Atlassian HMAC-SHA256 headers (`X-Hub-Signature`), authorization tokens, and query secrets.
  - Built isolated database sessions (`AsyncSessionLocal`) inside webhook worker handlers to prevent connection pool starvation.
  - Created a recursive ADF parser handling headings, code blocks, lists, panels, and tables with full Markdown conversion.

### 4. Live GitHub CI Synchronization & Blast-Radius Correlation Engine (Commits `07666b3` & `98bed56`)
* **Problem**: CI failures often produce noisy test suites where engineers cannot easily tell whether a broken test is directly caused by their PR's code modifications or by an unrelated flaky infrastructure failure. Furthermore, standard AI code reviews lacked visibility into live CI results, risking approving pull requests that broke existing builds.
* **Solution**:
  - Implemented parallel GitHub Check-Run and Check-Suite fetching (`fetch_pr_checks`) via async HTTP client with head SHA resolution and graceful degradation (never blocks review on GitHub API hiccups).
  - Built `correlate_ci_with_blast_radius` which mathematically intersects failing check names with predicted 2-hop impacted file paths, assigning deterministic verdicts (`clean`, `in_scope`, `unrelated`).
  - Injected dynamic `<ci_status>` into PR review system prompts: when failing checks are in-scope, the AI automatically escalates finding severities and refuses to emit a passing verdict.
  - Developed `analyze_reliability` for repository Actions health: detects "recovery episodes" to flag flaky workflows, tracks MTTR, and computes consecutive passing/failing run streaks.

### 5. Multi-Provider AI Routing and Reduced Repeat Work
* **Provider selection**: The model and provider are configured through backend environment settings. The router supports configured Gemini, Groq, and OpenAI-compatible endpoints with cooldown and fallback handling.
* **Avoiding duplicate work**: Repository indexing skips unchanged files by content hash. Identical structured AI requests can reuse a short-lived workspace-scoped result cache, and review processing reuses available impact context when possible.

### 6. Governed Autonomous Agent Integration via Custom Model Context Protocol (MCP) Server
* **Problem**: Connecting third-party AI coding agents (Antigravity, Cursor, Claude Desktop, Claude Code) directly to repository and AST intelligence creates significant security risks: accidental requirement deletion, untracked GitHub/Jira comments, cross-tenant data leaks, and token hijacking.
* **Solution**:
  - Built a custom RFC-compliant Model Context Protocol (MCP) server supporting low-latency local `stdio` (`traceiq-mcp`) and hosted Streamable HTTP (`/mcp`).
  - Implemented a dedicated OAuth 2.1 + PKCE (`S256`) authorization server with PostgreSQL persistence (`mcp_oauth_clients`, `mcp_authorization_codes`, `mcp_access_grants`, `mcp_refresh_grants`), Fernet secret encryption (`enc:v1:`), and SHA-256 token hashing.
  - Enforced an atomic Two-Step Redis Approval Gate: all destructive actions, external Jira/GitHub mutations, and workspace membership changes issue a 300-second cryptographic challenge requiring human confirmation before execution.
  - Re-evaluates PostgreSQL workspace membership and role hierarchy (`viewer`, `member`, `admin`, `owner`) on every single tool call via strict `ActorContext`.

---

## 🛠️ Technology Stack Breakdown

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | **Next.js** | `16.3.0` | App Router, Server & Client Components, Route Handlers |
| **UI Library** | **React** | `19.2.8` | Component architecture, Transitions, Hooks |
| **Styling & Design** | **Tailwind CSS** | `v4.0` | High-performance CSS-first styling, Typography plugin |
| **Server State** | **TanStack Query** | `v5.101` | Asynchronous caching, background polling, refetching |
| **Client State** | **Zustand** | `v5.0` | Active workspace context and lightweight UI state |
| **Backend Framework** | **FastAPI** | `0.115+` | High-throughput asynchronous Python REST API |
| **Validation** | **Pydantic** | `v2.10` | Type-safe request/response schema serialization |
| **Database** | **PostgreSQL** | `15+` | Relational storage with ACID compliance and full-text search |
| **Vector Engine** | **pgvector** | `0.7+` | HNSW cosine vector indexing for 384d embeddings |
| **ORM & Migrations** | **SQLAlchemy + Alembic** | `2.0+` | Async engine, connection pooling, schema migrations |
| **Code Parsing** | **Tree-sitter** | `0.23+` | Multi-language AST parsing and symbol extraction |
| **Embeddings** | **Google Gemini Embedding 2** | `384d` | Fast semantic vector embeddings with zero RAM overhead |
| **LLM Orchestration** | **LiteLLM + Instructor** | `1.50+` | Configured provider and model, structured Pydantic dispatching |
| **CI & Webhooks** | **GitHub Checks & Actions API** | `REST v3` | Live CI check runs, Actions health dashboard, blast-radius correlation |
| **Task Queue** | **Celery + Redis / In-Process** | `5.4+` | Event-loop safe background worker execution and caching |
| **Authentication** | **Clerk** | `v7.7` | Multi-tenant auth, user profile sync, and JWT verification |

---

## 📂 Repository Structure

```text
TraceIQ/
├── backend/
│   ├── app/
│   │   ├── ai/                      # AI Prompts, context builders, and MultiProviderRouter
│   │   │   ├── context/             # Code chunk context formatters
│   │   │   ├── parsers/             # Pydantic structured output models
│   │   │   ├── prompts/             # Domain prompts (impact, review, pr_draft)
│   │   │   └── providers/           # MultiProviderRouter (Gemini, NVIDIA Build, Groq)
│   │   ├── core/                    # Settings, Fernet crypto, Redis CacheService, deps, exceptions
│   │   ├── db/                      # SQLAlchemy async engine, base models, mixins
│   │   ├── integrations/            # External API clients
│   │   │   ├── github/              # GitHub REST client & webhook parsers
│   │   │   └── jira/                # Jira OAuth 2.0 / REST client & ADF Markdown converter
│   │   ├── modules/                 # Domain-driven feature modules
│   │   │   ├── agent/               # LangGraph chatbot, HITL approvals, SSE streaming, @mentions
│   │   │   ├── audit/               # Audit log models and drift tracking
│   │   │   ├── auth/                # Clerk JWT verification and user sync
│   │   │   ├── dashboard/           # Aggregated workspace summary metrics
│   │   │   ├── github/              # GitHub live CI checks, correlation, Actions health, webhooks
│   │   │   ├── health/              # Service liveness & /api/v1/health/ai provider telemetry
│   │   │   ├── impact/              # Blast radius jobs, results, and schemas
│   │   │   ├── indexing/            # Tree-sitter parsers, chunkers, and embedders
│   │   │   ├── jira/                # Jira OAuth 2.0 3LO, auto-webhooks, transitions, comments
│   │   │   ├── pr/                  # PR draft generation and patch schemas
│   │   │   ├── repository/          # Repository CRUD, settings, and tarball sync
│   │   │   ├── requirement/         # Requirements versioning and inspector schemas
│   │   │   ├── retrieval/           # Hybrid RRF search (pgvector + Text + Symbols)
│   │   │   ├── review/              # PR review models, reruns, and findings
│   │   │   ├── traceability/        # Continuous traceability matrix aggregation
│   │   │   └── workspace/           # Multi-tenant workspaces, invites, and RBAC
│   │   └── workers/                 # Background tasks (sync, index, impact, review)
│   │       ├── celery_app.py        # Celery application & eager mode settings
│   │       └── runner.py            # Event loop safe in-process executor
│   ├── alembic/                     # Database migration scripts
│   ├── pyproject.toml               # Python dependencies managed with uv
│   └── tests/                       # Pytest test suite (unit, integration, AI)
├── frontend/
│   ├── app/                         # Next.js 16 App Router
│   │   ├── (protected)/             # Authenticated workspace pages
│   │   │   ├── agent/               # Autonomous LangGraph AI Coding Agent UI
│   │   │   ├── analysis/            # Impact blast radius jobs & graph viewer
│   │   │   ├── dashboard/           # Executive intelligence dashboard
│   │   │   ├── pr-drafts/           # AI PR draft generator & Markdown editor
│   │   │   ├── pr-reviews/          # Automated PR review feed & diff viewer
│   │   │   ├── repositories/        # Repository management & settings
│   │   │   ├── requirements/        # Requirements list & Inspector drawer
│   │   │   ├── traceability/        # Traceability matrix & compliance score
│   │   │   └── workspaces/          # Workspace management & team invites
│   │   ├── contact/                 # Public customer support & contact page
│   │   ├── docs/                    # Production documentation portal (/docs)
│   │   ├── privacy/                 # Privacy Policy (Atlassian OAuth & Clerk disclosures)
│   │   ├── terms/                   # Terms of Service
│   │   └── layout.tsx               # Root layout with ClerkProvider & QueryClient
│   ├── components/                  # Reusable UI primitives (landing, docs, ui)
│   │   └── docs/                    # Interactive documentation components & visuals
│   ├── features/                    # Domain-driven frontend feature modules
│   │   ├── agent/                   # AI coding agent chat, @mentions, SSE stream hooks
│   │   ├── analysis/                # Blast radius UI and polling hooks
│   │   ├── github/                  # Live CI badges, check popovers, and Repo Actions dashboard
│   │   ├── jira/                    # Jira configuration, transition, and comment modals
│   │   ├── pr-drafts/               # PR draft list and live editor
│   │   ├── pr-reviews/              # Review detail, diff viewer, and CI correlation panel
│   │   ├── requirements/            # Requirement table and Inspector drawer
│   │   └── search/                  # Global search bar and RRF results
│   ├── lib/                         # API client wrapper, types, and utilities
│   ├── stores/                      # Zustand state stores (workspace selection)
│   └── package.json                 # Frontend dependencies and scripts
├── CONTEXT.md                    # Universal AI coding agent architecture & implementation blueprint
├── HOW_IT_WORKS.md               # Technical explainer, 7-step lifecycle & presentation glossary
├── AGENT_HANDOFF.md              # Model Context Protocol (MCP) server logs & verification
└── README.md
```

---

## 🚀 Getting Started & Local Development

### Prerequisites
- **Node.js**: `v20+` (`v22 LTS` recommended for Next.js 16 & Vitest 4) and `npm`
- **Python**: `3.11+` and **uv** package manager (`curl -LsSf https://astral.sh/uv/install.sh | sh`)
- **PostgreSQL**: `15+` with the `pgvector` extension enabled
- **Redis**: `v6.0+` when you enable Celery tasks. Set `USE_CELERY=false` to run tasks in-process during local development.

---

### 1. Backend Installation & Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/GundlaNisha/TraceIQ.git
   cd TraceIQ/backend
   ```

2. **Sync virtual environment with `uv`**:
   ```bash
   uv sync
   source .venv/bin/activate
   ```

3. **Configure Environment Variables**:
   Copy `backend/.env.development.example` to `backend/.env`. Set your database URL, Clerk keys, and at least one AI provider key. The template enables Celery, so either start Redis or set `USE_CELERY=false` to run tasks in-process during local development. Add GitHub App and Jira credentials only when you use those integrations.

4. **Run Database Migrations**:
   ```bash
   uv run alembic upgrade head
   ```

5. **Start the API Server**:
   ```bash
   uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   If you keep `USE_CELERY=true`, start Redis and a Celery worker in separate terminals. The Render free plan has no background worker, so its deployment runs tasks in the web process. Those in-process jobs are not durable across service restarts.

---

### 2. Frontend Installation & Setup

1. **Navigate to the frontend directory**:
   ```bash
   cd ../frontend
   npm install
   ```

2. **Configure Environment Variables**:
   Copy `frontend/.env.development.example` to `frontend/.env.local`. Set the Clerk keys and `NEXT_PUBLIC_API_URL=http://localhost:8000`.

3. **Start the Development Server**:
   ```bash
   npm run dev
   ```

4. **Access the Application**:
   Open **`http://localhost:3000`** in your browser.

---

### 3. Jira Cloud OAuth 2.0 & Webhook Setup (Local Testing)

Because Jira Cloud sends webhooks from Atlassian's public servers, it requires a public HTTPS endpoint (`PUBLIC_BACKEND_URL`) to enable zero-click auto-webhook registration:

1. **Expose port 8000 via ngrok**:
   ```bash
   ngrok http 8000
   ```
2. **Option A — Zero-Click OAuth 2.0 (Recommended)**:
   - Set `PUBLIC_BACKEND_URL=https://<your-ngrok-id>.ngrok-free.app` in `backend/.env` and restart FastAPI.
   - Click **Connect with Jira (OAuth 2.0)** in TraceIQ; TraceIQ exchanges tokens securely and auto-registers the Jira webhook with 30-day renewal.
3. **Option B — Manual Webhook Configuration**:
   - In Jira: **Settings ⚙️ &rarr; System &rarr; WebHooks &rarr; Create a WebHook**.
   - URL: `https://<your-ngrok-id>.ngrok-free.app/api/v1/jira/webhook`
   - Paste the secret from the TraceIQ Jira modal and select **Issue: updated** and **Issue: deleted**.
4. **Verify Connection**:
   - Click **"Send Test Ping"** inside TraceIQ's Jira modal to simulate an inbound webhook and verify live status sync + Redis cache invalidation.

---

## 🧪 Testing & Code Quality

### Backend Test Suite
```bash
cd backend

# Run all test suites
uv run pytest

# Run Jira integration tests (ADF parsing, transitions, HMAC verification)
uv run pytest tests/jira/

# Run AI and AST code indexing tests
uv run pytest tests/ai/ tests/indexing/

# Code quality and style checks
uv run ruff check .
uv run ruff format --check .
```

### Frontend Type Checking & Tests
```bash
cd frontend

# Run unit tests
npm run test

# TypeScript type check & production build validation
npm run build
```

---

## 📡 API Reference & Core Endpoints

Interactive OpenAPI Swagger UI is available at **`http://localhost:8000/docs`**.

### Primary Gateway Routes

| Method | Endpoint Path | Scoped Header | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | `X-Workspace-Id` | Workspace statistics, active KPI deck, and activity timeline |
| `GET` | `/api/v1/workspaces` | — | List all accessible Personal and Team workspaces |
| `POST` | `/api/v1/workspaces` | — | Create a new Team Workspace |
| `POST` | `/api/v1/workspaces/{id}/invites` | — | Generate tokenized invite link (`/join/[token]`) |
| `GET` / `POST` | `/api/v1/workspaces/{workspace_id}/projects` | `X-Workspace-Id` | List or create multi-repository projects |
| `GET` / `POST` | `/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents` | `X-Workspace-Id` | List or upload shared, versioned project source documents |
| `GET` / `DELETE` | `/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents/{document_id}` | `X-Workspace-Id` | Preview extracted document text or remove a document version |
| `GET` / `POST` | `/api/v1/workspaces/{workspace_id}/projects/{project_id}/repositories` | `X-Workspace-Id` | List or link project repositories |
| `GET` | `/api/v1/repositories` | `X-Workspace-Id` | List tracked repositories (supports `?all=true`) |
| `POST` | `/api/v1/repositories` | `X-Workspace-Id` | Connect repository and trigger AST background indexing |
| `PATCH` | `/api/v1/repositories/{id}/settings` | — | Update review automation or transfer workspace |
| `GET` | `/api/v1/requirements` | `X-Workspace-Id` | List requirements with version tags and Jira keys |
| `POST` | `/api/v1/requirements` | `X-Workspace-Id` | Create requirement with Markdown text |
| `POST` | `/api/v1/requirements/{id}/analyze` | `X-Workspace-Id` | Trigger 2-hop graph blast radius analysis job |
| `GET` | `/api/v1/analysis` | `X-Workspace-Id` | List past analysis runs and job statuses |
| `GET` | `/api/v1/analysis/{job_id}` | `X-Workspace-Id` | Fetch completed blast radius impacted files and graph |
| `GET` | `/api/v1/pr-drafts` | `X-Workspace-Id` | List generated PR drafts |
| `POST` | `/api/v1/pr-drafts` | `X-Workspace-Id` | Trigger AI PR draft generation from requirement |
| `GET` | `/api/v1/search/code` | `X-Workspace-Id` | Execute hybrid RRF search (`q=query`) |
| `POST` | `/api/v1/jira/oauth/authorize` | `X-Workspace-Id` | Generate Atlassian 3LO OAuth URL with Redis CSRF state |
| `GET` | `/api/v1/jira/oauth/callback` | — | Exchange code for Fernet-encrypted tokens & auto-register webhook |
| `POST` | `/api/v1/jira/oauth/webhook/sync` | `X-Workspace-Id` | Register or renew 30-day Jira Cloud dynamic webhook |
| `GET` | `/api/v1/jira/config` | `X-Workspace-Id` | Fetch Jira integration status (never leaks OAuth tokens/secrets) |
| `POST` | `/api/v1/jira/config` | `X-Workspace-Id` | Save Jira domain, email, and Fernet-encrypted manual API token |
| `POST` | `/api/v1/jira/import` | `X-Workspace-Id` | Import/upsert Jira issue as a requirement with ADF conversion |
| `POST` | `/api/v1/jira/requirements/{id}/sync` | `X-Workspace-Id` | Re-sync a single requirement with upstream Jira issue |
| `POST` | `/api/v1/jira/requirements/sync-all` | `X-Workspace-Id` | Batch-sync all Jira-linked requirements in one `key IN (...)` query |
| `POST` | `/api/v1/jira/requirements/{id}/transition` | `X-Workspace-Id` | Transition Jira issue workflow status with audit comment |
| `POST` | `/api/v1/jira/webhook` | — | Inbound Jira webhook listener (HMAC-SHA256, versioned auto-resync) |
| `POST` | `/api/v1/jira/webhook/test` | `X-Workspace-Id` | Simulate inbound Jira webhook delivery & invalidate caches |
| `POST` | `/api/v1/agent/sessions` | `X-Workspace-Id` | Create stateful LangGraph AI coding agent session |
| `POST` | `/api/v1/agent/sessions/{id}/messages` | `X-Workspace-Id` | Run agent with `@repo` / `@req` / `@pr` mentions |
| `GET` | `/api/v1/agent/sessions/{id}/stream` | — | Subscribe to real-time SSE agent tokens & HITL events |
| `POST` | `/api/v1/agent/sessions/{id}/approvals/{aid}` | — | Approve or reject a paused HITL checkpoint |
| `GET` | `/api/v1/health/ai` | — | Multi-provider AI router status & cooldown telemetry |
| `GET` | `/api/v1/pr-reviews` | `X-Workspace-Id` | List AI PR reviews with severity verdicts and attached requirement metadata |
| `POST` | `/api/v1/pr-reviews/{id}/rerun` | `X-Workspace-Id` | Re-evaluate PR review against updated requirement rules |
| `GET` | `/api/v1/traceability` | `X-Workspace-Id` | Retrieve end-to-end traceability compliance matrix |

---

## 🔌 TraceIQ Custom MCP Server

TraceIQ features an enterprise-grade **Model Context Protocol (MCP)** server providing autonomous AI coding agents (Antigravity CLI, Cursor, Claude Desktop, Claude Code) with structured, governed access to TraceIQ's AST code graphs, requirements, and blast radius intelligence.

It supports local **`stdio`** (`traceiq-mcp`) and hosted **Streamable HTTP** (`/mcp`). The Render deployment enables the hosted endpoint. Local deployments keep it disabled until OAuth issuer, signing keys, and resource URLs are configured.

```
┌────────────────────────────────────────────────────────┐
│             AI Agent (Antigravity / Cursor)            │
└──────────────────────────┬─────────────────────────────┘
                           │ Stdio (JSON-RPC) or Streamable HTTP
                           ▼
┌────────────────────────────────────────────────────────┐
│                  TraceIQ MCP Server                    │
│  - RS256 JWT Verification                              │
│  - ActorContext Enforcement (Tenant Scoping)           │
│  - Workspace Role Hierarchy (Viewer, Member, Admin)    │
└────────────┬─────────────────────────────┬─────────────┘
             │                             │
             ▼                             ▼
┌──────────────────────────┐  ┌──────────────────────────┐
│  Neon PostgreSQL (State) │  │    Redis (Security Gate) │
│  - Repositories & AST    │  │  - Two-Step Approvals    │
│  - Requirements & Jira   │  │  - Background Job Status │
│  - OAuth Grants & Audit  │  │  - Distributed Locks     │
└──────────────────────────┘  └──────────────────────────┘
```

### Core Architecture & Governance

- **PostgreSQL OAuth Persistence**: Implements RFC 7591 Dynamic Client Registration, single-use authorization code exchange with PKCE (`S256`), and rotating refresh tokens stored in `mcp_oauth_clients`, `mcp_authorization_codes`, `mcp_access_grants`, and `mcp_refresh_grants`. Opaque codes/tokens are SHA-256 hashed and client secrets are Fernet-encrypted (`enc:v1:`).
- **Interactive Consent UI (`/mcp/authorize`)**: Integrates with Clerk as the identity provider, presenting a web UI (`frontend/app/(protected)/mcp/authorize`) where users select their target workspace and explicitly review/approve requested scopes (`read`, `write`, `admin`, `external`).
- **Two-Step Redis Approval Gate**: Destructive actions (`delete_requirement`, `delete_impact_analysis`), external mutations (`post_jira_comment`, `transition_jira_issue`, `post_pr_review_comment_to_github`), and workspace membership changes generate a short-lived (300s) cryptographic challenge token in Redis requiring human-in-the-loop confirmation before execution.
- **Asynchronous Job Polling**: Heavy operations (code syncing, AST indexing, blast radius traversal) dispatch through the configured job runner and return a job ID. Agents monitor progress via `get_workspace_job_status` without blocking connections.

### Governed Tool Catalog (28 Tools)

| Domain | Tool Name | Scope | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| **Repositories** | `list_workspace_repositories` | `read` | Viewer+ | List connected repositories and sync status in the active workspace. |
| | `sync_workspace_repository` | `write` | Member+ | Trigger asynchronous repository sync and snapshot creation through the configured job runner. |
| | `reindex_workspace_repository` | `write` | Member+ | Queue AST code graph reindexing for a repository snapshot. |
| **Requirements** | `list_workspace_requirements` | `read` | Viewer+ | Query specifications with version numbers, Jira keys, and repo links. |
| | `create_requirement` | `write` | Member+ | Create a new project requirement linked to a target repository. |
| | `update_requirement` | `write` | Member+ | Update title/description, automatically creating a new `RequirementVersion`. |
| | `delete_requirement` | `admin` | Admin+ | **[Approval Gated]** Permanently delete a requirement and dependent analyses. |
| **Impact Analysis** | `list_workspace_traceability` | `read` | Viewer+ | Retrieve end-to-end requirement-to-code traceability records. |
| | `trigger_impact_analysis` | `write` | Member+ | Dispatch autonomous 2-hop AST blast radius calculation. |
| | `get_impact_analysis_status` | `read` | Viewer+ | Poll blast radius progress, impacted file counts, and risk levels. |
| | `delete_impact_analysis` | `admin` | Admin+ | **[Approval Gated]** Delete obsolete impact analysis records. |
| **Jira Integration** | `search_jira_issues` | `read` | Viewer+ | Search upstream Jira Cloud tickets via JQL. |
| | `import_jira_issue` | `write` | Member+ | Import and convert an upstream Jira ticket into a TraceIQ requirement. |
| | `sync_jira_requirement` | `write` | Member+ | Resync requirement text from upstream Jira mutations. |
| | `transition_jira_issue` | `external` | Member+ | **[Approval Gated]** Advance Jira ticket workflow status. |
| | `post_jira_comment` | `external` | Member+ | **[Approval Gated]** Post ADF-formatted blast radius summaries to Jira. |
| **PR Reviews** | `list_workspace_pr_reviews` | `read` | Viewer+ | List automated PR reviews with attached requirement metadata. |
| | `trigger_pr_review` | `write` | Member+ | Dispatch autonomous AI PR review comparing diffs against requirements. |
| | `post_pr_review_comment_to_github` | `external` | Member+ | **[Approval Gated]** Publish review findings to the GitHub PR timeline. |
| **Governance** | `list_workspace_members` | `admin` | Admin+ | List all workspace collaborators and assigned access roles. |
| | `invite_workspace_member` | `admin` | Admin+ | **[Approval Gated]** Generate tokenized 7-day workspace invite links. |
| | `update_workspace_member_role` | `admin` | Admin+ | **[Approval Gated]** Modify collaborator role (`viewer`, `member`, `admin`). |
| | `remove_workspace_member` | `admin` | Admin+ | **[Approval Gated]** Remove a member from the workspace. |
| **Agent Sessions** | `list_agent_sessions` | `read` | Viewer+ | List multi-agent reasoning sessions and progress states. |
| | `create_agent_session` | `write` | Member+ | Scaffold an autonomous LangGraph coding session. |
| | `send_agent_message` | `write` | Member+ | Deliver user prompts or tool feedback into an active agent thread. |
| | `decide_agent_approval` | `write` | Member+ | Approve or reject a paused Human-in-the-Loop checkpoint. |
| **Job Monitoring** | `get_workspace_job_status` | `read` | Viewer+ | Unified polling tool for analysis, review, and repository jobs. |

### Client Setup Examples

#### 1. Antigravity CLI (`agy`)
Configure the server in one command using the Antigravity CLI:
```bash
agy mcp add --env MCP_SERVER_ENABLED=true traceiq uv run --directory /path/to/TraceIQ/backend traceiq-mcp
```

#### 2. Cursor / Claude Desktop / Claude Code (`stdio`)
Add to `~/.cursor/mcp.json` or `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "traceiq": {
      "command": "uv",
      "args": [
        "run",
        "--directory",
        "/path/to/TraceIQ/backend",
        "traceiq-mcp"
      ],
      "env": {
        "MCP_SERVER_ENABLED": "true"
      }
    }
  }
}
```
Log in via CLI:
```bash
cd backend
uv run traceiq-mcp login
uv run traceiq-mcp status
```

#### 3. Hosted Streamable HTTP (`MCP Inspector` / Remote Clients)
Point your client at `https://api.yourdomain.com/mcp` (or test visually):
```bash
cd backend
npx @modelcontextprotocol/inspector uv run python -m app.mcp.stdio
```

#### 4. Live Automated Verification Suite
Run the full 15-step operational verification suite:
```bash
cd backend
MCP_SERVER_ENABLED=true uv run python scripts/verify_mcp.py
```

---

## 🔒 Security & Data Privacy

- **Fernet (`enc:v1:`) Secret Encryption**: Atlassian OAuth tokens (`oauth_access_token`, `oauth_refresh_token`), Jira API tokens, and GitHub App private keys are encrypted at rest and never exposed in client API payloads.
- **CSRF Protection & Distributed Token Locks**: Jira OAuth 2.0 (3LO) enforces single-use Redis CSRF states (`cache.pop`) and Redis single-flight locks (`acquire_lock` / `release_lock`) for safe rotating refresh token exchanges.
- **HMAC-SHA256 Signature Verification**: Inbound Jira and GitHub webhooks validate cryptographic signatures and isolate processing per matched tenant.
- **Isolated Multi-Tenant Access**: Every database query verifies workspace ownership via foreign key scoping (`user_id`, `workspace_id`), strictly preventing cross-tenant data leaks.
- **Versioned Synchronization**: Upstream Jira updates create new `RequirementVersion` snapshots (`v1 -> v2`) while logging `jira.drift_detected`, preserving prior specification history without data loss.

---

## 📄 License

TraceIQ is open-source software licensed under the [MIT License](LICENSE).
