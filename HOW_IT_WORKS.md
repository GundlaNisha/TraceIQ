# How TraceIQ Works

TraceIQ is an **AI-powered code intelligence and traceability platform** that connects product requirements (Jira & Central Project Docs) to your codebase, pull requests, and CI checks — so teams know what will break *before* merging code.

---

## 1. Under the Hood: How the Application Works

### 1.1 Connecting & Indexing a Repository
1. You connect a GitHub repository (via GitHub App / OAuth).
2. **Snapshot & Incremental Hashing**: TraceIQ fetches the repository files and computes a `content_hash` for each file. If a file hasn't changed since the last sync, TraceIQ skips re-parsing and re-embedding it (saving time and AI tokens).
3. **Tree-sitter AST Parsing**: Instead of splitting code blindly every 50 lines, **Tree-sitter** parses each file into an **AST (Abstract Syntax Tree)** — extracting whole functions, classes, imports, and call relationships.
4. **Dual Storage**:
   - **Code chunks + 384-dim embeddings** (`gemini-embedding-2`) are stored in **PostgreSQL + `pgvector`**, along with full-text search indexes (`tsvector`).
   - **Dependency edges** (who calls whom) are stored as a code graph.
   - **Repository snapshots** are stored in **Neon/S3 Object Storage** so the backend doesn't waste local disk or RAM.

### 1.2 Sub-15ms Hybrid Code Search (RRF)
When you (or the AI Agent) search for code, TraceIQ runs three searches in parallel:
- **Semantic search (`pgvector`)**: finds code by *meaning*.
- **Full-text search (`tsvector`)**: finds *exact keywords/identifiers*.
- **AST symbol lookup**: finds *exact function/class definitions*.

It combines all three using **RRF (Reciprocal Rank Fusion)** into one ranked list in **under 15ms**, without needing slow LLM file scans.

### 1.3 Requirements, Projects & Central Docs
- **Jira Sync & Auto-Import**: Connect Jira Cloud via **OAuth 2.0 (3LO)**. TraceIQ registers dynamic webhooks across all Jira spaces so newly created tickets (`jira:issue_created`) are **auto-imported**, and ticket edits (`jira:issue_updated`) create new versioned `RequirementVersion` records with drift logs.
- **Multi-Repo Projects & Central Docs**: Group related repositories (e.g., Frontend + Backend) under one **Project** and upload shared PRD/BRD/API specs (PDF, DOCX, Markdown). Both Impact Analysis and PR Reviews automatically read those central docs.
- **Autonomous Impact Analysis**: Whenever a requirement is created, imported, or modified (and the repo is indexed), TraceIQ automatically runs **2-Hop Blast Radius Analysis** — finding direct (1-hop) and indirect (2-hop) callers, scoring risk, and flagging missing tests.

### 1.4 Automated PR Reviews & CI Correlation
1. **GitHub Webhooks**:
   - When a PR is **opened, reopened, or receives new commits (`synchronize`)**, TraceIQ automatically matches it to the linked Jira requirement, fetches the diff, runs 2-hop blast-radius checks, and posts grounded line-level code suggestions.
   - When code is **pushed or merged to `main` (default branch)**, TraceIQ automatically triggers incremental re-indexing so the code graph stays up to date.
2. **CI Correlation**: TraceIQ checks GitHub Actions runs and correlates failing tests against the PR's 2-hop blast radius (`in_scope` vs unrelated flaky failures).

### 1.5 LangGraph AI Coding Agent & Hosted MCP Server
- **AI Agent**: Built with **LangGraph**, it supports `@repo`, `@req`, and `@pr` mentions, reads indexed files/READMEs/diffs, runs blast-radius & PR tools, and pauses at **HITL (Human-in-the-Loop)** approval gates before high-impact actions.
- **Multi-Provider AI Router**: Balances requests across **Google Gemini (`gemini-3.5-flash-lite`)**, **NVIDIA Build (`z-ai/glm-5.3-flash`)**, and **Groq** with automatic failover and cooldowns.
- **Hosted MCP Server**: Exposes TraceIQ's tools over OAuth 2.1 so external AI clients (like Antigravity, Cursor, or Claude) can query your workspace safely.

---

## 2. Key Terms Explained Simply

| Term | Simple Explanation |
| :--- | :--- |
| **AST (Abstract Syntax Tree)** | A tree-shaped map of your code's structure (functions, classes, imports, calls) instead of plain text lines. |
| **Tree-sitter** | The fast, multi-language parser engine that reads source code and builds the AST. |
| **RRF (Reciprocal Rank Fusion)** | A simple formula (`1 / (k + rank)`) that merges rankings from vector, keyword, and symbol searches into one best-ranked list. |
| **`pgvector` & Embeddings** | A PostgreSQL extension that stores 384-number "meaning vectors" of code so you can search by concept, not just exact words. |
| **`tsvector`** | PostgreSQL's built-in full-text keyword search index. |
| **2-Hop Blast Radius** | Tracing not just the file you changed, but the functions that call it (**1-hop**) and the functions that call *those* (**2-hop**). |
| **Content-Hash Indexing** | Saving a fingerprint (`content_hash`) of each file so unchanged files are skipped on re-sync. |
| **LangGraph** | A stateful AI workflow framework that lets the agent use tools, remember context, and pause for human approval. |
| **HITL (Human-in-the-Loop)** | A safety pause where the AI asks the developer to approve before running a major action. |
| **MCP (Model Context Protocol)** | An open standard that lets external AI assistants connect to TraceIQ's tools and data securely. |
| **OAuth 2.0 (3LO)** | Secure 3-legged login flow used to connect Jira Cloud without sharing passwords. |
| **Traceability Matrix** | A single compliance view linking **Requirement → Impacted Files → PR Review → CI Status**. |
| **Multi-Tenancy & RBAC** | Isolating data per workspace with role-based permissions (**Owner, Admin, Member, Viewer**). |
| **Webhook HMAC Signature** | A cryptographic `sha256` signature check verifying that GitHub/Jira webhooks are authentic. |
| **Fernet Encryption** | Symmetric encryption used to store Jira OAuth tokens and secrets safely at rest. |
| **SSE (Server-Sent Events)** | Real-time one-way streaming used by the AI Agent to stream responses token-by-token. |
| **Celery & Redis** | Background task queue + in-memory store used for async repo indexing, PR reviews, and caching. |
| **CI Correlation** | Matching failing GitHub Actions checks against a PR's 2-hop blast radius (`in_scope` vs unrelated). |

---

## 3. Presentation Q&A (Predicted Questions & Answers)

### Q1: How is TraceIQ different from SonarQube or CodeRabbit?
**Answer:** SonarQube checks static code quality rules, and CodeRabbit reviews isolated PR diffs. **TraceIQ connects product requirements (Jira + Central Docs) to a 2-hop AST dependency graph and live CI**, so it catches *requirement gaps* and *indirect downstream regressions* that diff-only tools miss.

### Q2: How do you prevent the AI from hallucinating file names or code?
**Answer:** Every answer and PR review is **grounded** in real indexed data: Tree-sitter AST symbols, `pgvector` + `tsvector` RRF search results, and actual file snippets/diffs. If a repository isn't indexed or no match exists, the agent explicitly says so instead of guessing.

### Q3: Why use RRF instead of just vector search?
**Answer:** Vector search understands meaning (*"user login"*), but can miss exact function names (`verify_jira_webhook`). Keyword/symbol search finds exact names, but misses synonyms. RRF combines both by rank position so the most relevant code always surfaces first in under 15ms.

### Q4: How do you keep LLM costs and latency low?
**Answer:** Three ways:
1. **Incremental `content_hash` indexing** skips unchanged files.
2. **AST 2-hop pre-filtering** sends only relevant symbols/files to the LLM instead of the whole repo.
3. **Redis caching + multi-provider failover** (Gemini 3.5 Flash Lite, NVIDIA Build `glm-5.3-flash`, Groq) avoids rate-limit stalls.

### Q5: What happens if a Jira ticket changes after development starts?
**Answer:** Jira's webhook notifies TraceIQ, which creates a new `RequirementVersion`, logs a **drift alert**, and automatically re-runs impact analysis so engineers see the updated blast radius immediately.

### Q6: What happens when a PR is updated or merged to `main`?
**Answer:**
- Pushing new commits to an open PR (`synchronize`) automatically **re-runs the PR review** in place.
- Merging or pushing to `main` automatically **re-indexes the repository** incrementally so the AST graph stays up to date.

### Q7: What if an AI provider hits a rate limit or goes down?
**Answer:** TraceIQ's `MultiProviderRouter` automatically marks that provider in cooldown and fails over in milliseconds to the next healthy provider (Gemini 3.5 Flash Lite → NVIDIA Build `glm-5.3-flash` → Groq).

### Q8: What if a PR is opened without any Jira ticket ID in its title or branch?
**Answer:** TraceIQ still runs the PR review using the repository's indexed AST context, central project documents, and diff — and marks the requirement link as unmatched instead of failing.

### Q9: What if a repository is huge or not indexed yet when someone asks the AI Agent?
**Answer:** If the index is empty, the agent never guesses files — it tells the user and automatically triggers background indexing if a snapshot exists. For large repos, `content_hash` skips unchanged files so re-indexing only processes diffs.

### Q10: How do you prevent duplicate jobs or race conditions from rapid webhook events?
**Answer:** Active `AnalysisJob` and `PRReview` checks reuse in-progress (`queued`/`running`) jobs, `synchronize` resets existing PR reviews in-place, and Redis cooldowns + `SET NX` locks prevent duplicate Jira token refreshes or sync storms.

### Q11: What if someone tries to delete a repository that's still linked to shared Project requirements?
**Answer:** TraceIQ checks if another repository in the same Project can take over the requirement anchor. If it's the project's *only* mapped repository, the backend returns `409 Conflict` with a clear message instead of leaving orphaned data.
