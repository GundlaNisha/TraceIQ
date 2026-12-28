"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { FolderGit2, FileCode2, Database } from "lucide-react";

export function ProjectStructureDoc() {
  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#081226]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // Codebase Guide
        </div>
        <h1 id="project-structure" className="text-3xl sm:text-4xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          Project Structure &amp; Codebase Guide
        </h1>
        <p className="mt-3 text-base text-[#56688a] leading-relaxed">
          Detailed directory hierarchy and modular architecture for both the FastAPI Python backend and the Next.js 16 TypeScript frontend.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Directory Tree */}
      <section className="space-y-4">
        <h2 id="repository-tree" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Repository Directory Tree
        </h2>

        <DocsCodeBlock
          code={`TraceIQ/
├── backend/
│   ├── app/
│   │   ├── ai/                      # LLM prompts, context builders, MultiProviderRouter
│   │   ├── core/                    # Settings, crypto, Redis cache, infra_models, metrics, observability, rate_limit
│   │   ├── db/                      # Async engine/pooling, statement_timeout, migrate.py CLI, Alembic migrations
│   │   ├── integrations/            # External clients (JiraClient, ADF Converter, GitHub App)
│   │   │   └── jira/                # Jira OAuth 2.0 / REST client & Atlassian Document Format parser
│   │   ├── modules/                 # Domain-driven modular service layers
│   │   │   ├── agent/               # LangGraph chatbot, HITL approvals, SSE streaming
│   │   │   ├── audit/               # AuditLog ORM models and activity tracking
│   │   │   ├── auth/                # Clerk JWT auth & user synchronization
│   │   │   ├── dashboard/           # Summary KPI metrics and activity streams
│   │   │   ├── github/              # GitHub App webhooks, live CI checks, correlation, & Actions health
│   │   │   ├── health/              # Tiered health probes, /ai telemetry, and auth-protected /metrics
│   │   │   ├── impact/              # Blast radius jobs, graph traversal, and risk scoring
│   │   │   ├── indexing/            # Tree-sitter AST parsers, semantic chunkers, and embedders
│   │   │   ├── jira/                # Jira OAuth 2.0 3LO, auto-webhooks, Kanban & issue sync routes
│   │   │   ├── pr/                  # Pull request metadata models and synchronizer
│   │   │   ├── repository/          # Repository CRUD, settings, and workspace transfer
│   │   │   ├── requirement/         # Requirement specifications and version history
│   │   │   ├── retrieval/           # Hybrid search (pgvector + Text + Symbols RRF)
│   │   │   ├── review/              # PR review models, patch chunker, and bot comments
│   │   │   ├── traceability/        # Traceability Matrix compliance calculations
│   │   │   ├── webhooks/            # Persistent webhook delivery idempotency inbox helper
│   │   │   └── workspace/           # Multi-tenant workspaces, invites, and RBAC
│   │   ├── workers/                 # Split-queue Celery tasks, dlq.py, maintenance.py stale-job reaper
│   │   └── main.py                  # FastAPI entrypoint, security/CORS/rate-limit/request-id middleware
│   ├── Dockerfile                   # Non-root production container running /app/.venv/bin/uvicorn
│   ├── pyproject.toml               # Python dependencies managed via uv
│   └── tests/                       # Pytest unit, integration & infrastructure test suites
│
├── frontend/
│   ├── app/                         # Next.js 16 App Router
│   │   ├── (protected)/             # Authenticated workspace application routes
│   │   │   ├── agent/               # Autonomous LangGraph AI Coding Agent UI
│   │   │   ├── analysis/            # Blast radius analysis UI
│   │   │   ├── dashboard/           # Executive KPI dashboard & activity feeds
│   │   │   ├── pr-reviews/          # AI PR review feed & diff chunk viewer
│   │   │   ├── pull-requests/       # Pull requests table view
│   │   │   ├── repositories/        # Repository management & automation settings
│   │   │   ├── requirements/        # Requirements & Jira OAuth / import triggers
│   │   │   ├── traceability/        # Traceability matrix & compliance scoring
│   │   │   └── workspaces/          # Workspace management & invite generation
│   │   ├── api/health/route.ts      # Public Next.js health probe (checks backend liveness)
│   │   ├── contact/                 # Public customer support & contact page
│   │   ├── docs/                    # Public Documentation Portal
│   │   ├── privacy/                 # Public Privacy Policy (Atlassian OAuth & Clerk disclosures)
│   │   ├── terms/                   # Public Terms of Service
│   │   ├── sitemap.ts               # Dynamic XML sitemap generation
│   │   ├── robots.ts                # Crawler directives
│   │   ├── page.tsx                 # Public landing page
│   │   └── layout.tsx               # Root HTML layout with ClerkProvider
│   ├── components/                  # Reusable UI components (landing, docs, ui)
│   ├── features/                    # Domain-driven features (agent, analysis, github, jira, pr-reviews, requirements)
│   ├── lib/                         # API client, TypeScript types, and utilities
│   ├── stores/                      # Zustand state stores (workspace selection)
│   └── package.json                 # Frontend dependencies & scripts`}
          language="text"
          filename="Full Directory Hierarchy"
        />
      </section>

      {/* Database Schema Models */}
      <section className="space-y-4 pt-4">
        <h2 id="database-models" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Database Schema &amp; ORM Models
        </h2>
        <div className="overflow-x-auto border border-[#d6e2f3] rounded-xl bg-white">
          <table className="w-full text-left text-xs font-[family-name:var(--landing-mono)]">
            <thead className="bg-[#f4f8fe] border-b border-[#d6e2f3] text-[#56688a] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Table Name</th>
                <th className="px-4 py-2.5">Key Columns</th>
                <th className="px-4 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d6e2f3]">
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">workspaces</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, name, slug, is_personal</td>
                <td className="px-4 py-2.5 font-sans">Multi-tenant workspace isolation container</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">workspace_members</td>
                <td className="px-4 py-2.5 text-[#56688a]">workspace_id, user_id, role</td>
                <td className="px-4 py-2.5 font-sans">RBAC membership roles (Owner, Admin, Member, Viewer)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">repositories</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, workspace_id, name, default_branch</td>
                <td className="px-4 py-2.5 font-sans">Tracked code repositories scoped by workspace</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">code_chunks</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, file_id, embedding (vector 384)</td>
                <td className="px-4 py-2.5 font-sans">AST semantic code chunks with pgvector cosine index</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">code_dependencies</td>
                <td className="px-4 py-2.5 text-[#56688a]">source_symbol_id, target_symbol_id</td>
                <td className="px-4 py-2.5 font-sans">Directed AST dependency graph for 2-hop traversal</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">requirements</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, title, text, jira_issue_key</td>
                <td className="px-4 py-2.5 font-sans">Product requirements with version history and Jira metadata</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">jira_integrations</td>
                <td className="px-4 py-2.5 text-[#56688a]">workspace_id, auth_type, cloud_id, oauth_expires_at, jira_webhook_id</td>
                <td className="px-4 py-2.5 font-sans">Fernet-encrypted Jira OAuth 2.0 / API credentials &amp; auto-webhook lease metadata</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">agent_sessions / agent_messages</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, workspace_id, repository_id, current_phase, artifacts</td>
                <td className="px-4 py-2.5 font-sans">Persistent LangGraph AI coding agent threads &amp; Human-in-the-Loop approvals</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">pr_reviews</td>
                <td className="px-4 py-2.5 text-[#56688a]">id, pr_id, findings (JSON), verdict</td>
                <td className="px-4 py-2.5 font-sans">Autonomous PR review results and line comments</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">failed_tasks</td>
                <td className="px-4 py-2.5 text-[#56688a]">task_id, task_name, queue, correlation_id, status</td>
                <td className="px-4 py-2.5 font-sans">Secret-scrubbed dead-letter ledger for tasks that exhausted retries</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-bold text-[#081226]">webhook_deliveries</td>
                <td className="px-4 py-2.5 text-[#56688a]">provider, delivery_id, payload_sha256, status</td>
                <td className="px-4 py-2.5 font-sans">Idempotency inbox deduplicating GitHub, Clerk, and Jira webhooks (re-claims failed rows)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    </article>
  );
}
