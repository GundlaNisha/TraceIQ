"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { Layers, Server, Cpu, Database, Network, ArrowRight, ShieldCheck, Kanban, GitPullRequest, Zap, Sparkles } from "lucide-react";
import { SystemArchitectureVisual } from "../architecture/SystemArchitectureVisual";

export function ArchitectureDoc() {
  return (
    <article className="space-y-12 w-full max-w-none text-[15px] leading-relaxed text-[#222222]">
      
      {/* Title & Introduction */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-3">
          Documentation // Architecture
        </div>
        <h1 id="architecture-overview" className="text-3xl sm:text-5xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          System Architecture
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#56688a] leading-relaxed">
          TraceIQ connects workspace-scoped projects, shared source documents, requirements, repository code graphs, impact analysis, and pull request reviews. Background tasks run in-process on the hosted Render free deployment; Celery with Redis is available when a separate worker is configured.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Interactive Architecture Visual */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 id="architecture-diagram" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
              System Topology &amp; Pipeline Data Flow
            </h2>
            <p className="text-sm text-[#56688a] mt-1 font-sans">
              Follow requests from the web app through the API, job runner, AI providers, database, and GitHub or Jira integrations.
            </p>
          </div>
        </div>

        {/* Custom Interactive Architecture Component */}
        <SystemArchitectureVisual />
      </section>

      {/* The 4-Tier Decoupled Model Deep Dive */}
      <section className="space-y-6 pt-2">
        <h2 id="four-tier-model" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          The 4-Tier Decoupled Model
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          
          {/* Tier 1 */}
          <div className="p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-3 hover:border-[#2f6bff]/45 transition-all">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--landing-mono)] text-[11px] font-bold text-[#2f6bff] bg-[#2f6bff]/10 px-2.5 py-0.5 rounded-full uppercase">
                Tier 01 // Client &amp; Ingress
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-[family-name:var(--landing-mono)] bg-slate-100 text-slate-700 font-semibold">
                Next.js 16 + Webhooks
              </span>
            </div>
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-[#081226]">Client &amp; Interface Layer</h3>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              Next.js 16 App Router with React 19, persistent TanStack Query v5 hydration, Zustand workspace scoping, and an SSE-streaming AI Coding Agent UI. Ingests GitHub App webhooks and Jira OAuth 2.0 (3LO) dynamic webhooks.
            </p>
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] font-[family-name:var(--landing-mono)] text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Workspace-scoped API access</span>
            </div>
          </div>

          {/* Tier 2 */}
          <div className="p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-3 hover:border-[#2f6bff]/45 transition-all">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--landing-mono)] text-[11px] font-bold text-sky-700 bg-sky-500/10 px-2.5 py-0.5 rounded-full uppercase">
                Tier 02 // API Gateway
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-[family-name:var(--landing-mono)] bg-slate-100 text-slate-700 font-semibold">
                FastAPI + Redis
              </span>
            </div>
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-[#081226]">API, Cache &amp; Security Layer</h3>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              High-throughput async Python 3.11 REST API with Pydantic v2, Fernet (<code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 text-xs">enc:v1:</code>) credential encryption, multi-tenant Redis pattern caching, and single-flight Redis locks for rotating OAuth refresh tokens.
            </p>
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] font-[family-name:var(--landing-mono)] text-sky-700">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              <span>Redis caching and distributed locks</span>
            </div>
          </div>

          {/* Tier 3 */}
          <div className="p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-3 hover:border-[#2f6bff]/45 transition-all">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--landing-mono)] text-[11px] font-bold text-purple-700 bg-purple-500/10 px-2.5 py-0.5 rounded-full uppercase">
                Tier 03 // Compute Core
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-[family-name:var(--landing-mono)] bg-slate-100 text-slate-700 font-semibold">
                LangGraph + Tree-sitter
              </span>
            </div>
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-[#081226]">AST, Agent &amp; Multi-Provider AI</h3>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              Executes Tree-sitter multi-language parsing, constructs 2-hop dependency graphs, runs stateful LangGraph agents with HITL gates, and routes LLM calls round-robin across Gemini, NVIDIA Build, and Groq with instant failover.
            </p>
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] font-[family-name:var(--landing-mono)] text-purple-700">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              <span>Incremental indexing • Hybrid RRF k=60</span>
            </div>
          </div>

          {/* Tier 4 */}
          <div className="p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-3 hover:border-[#2f6bff]/45 transition-all">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--landing-mono)] text-[11px] font-bold text-amber-700 bg-amber-500/10 px-2.5 py-0.5 rounded-full uppercase">
                Tier 04 // Storage &amp; Sync
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-[family-name:var(--landing-mono)] bg-slate-100 text-slate-700 font-semibold">
                PostgreSQL + Neon Storage + APIs
              </span>
            </div>
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-[#081226]">Storage &amp; Delivery Layer</h3>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              PostgreSQL stores requirements, project document text, and code indexes. Private Neon Object Storage holds repository snapshots. GitHub and Jira provide pull requests, CI, issues, and workflow actions.
            </p>
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] font-[family-name:var(--landing-mono)] text-amber-700">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Project Context • Private Repository Snapshots</span>
            </div>
          </div>

        </div>
      </section>

      {/* Technology Stack Breakdown */}
      <section className="space-y-4 pt-2">
        <h2 id="technology-stack" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Technology Stack
        </h2>
        <div className="overflow-x-auto border border-[#d6e2f3] rounded-2xl bg-white shadow-sm">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#f4f8fe] border-b border-[#d6e2f3] text-[#56688a] uppercase font-[family-name:var(--landing-mono)] text-[10px] tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Component</th>
                <th className="px-5 py-3.5">Technology</th>
                <th className="px-5 py-3.5">Architectural Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d6e2f3] font-[family-name:var(--landing-mono)] text-xs">
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Frontend Framework</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Next.js 16 + React 19</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">App Router, server/client components, TanStack Query v5, Zustand</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Backend Gateway</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">FastAPI + Python 3.11</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Asynchronous REST endpoints, Pydantic v2 schemas, SQLAlchemy 2.0 async engine</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Database &amp; Vector Index</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">PostgreSQL 15+ &amp; pgvector</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">ACID tables, HNSW cosine vector index, full-text tsvectors, Alembic migrations</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Code Graph Engine</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Tree-sitter Grammars</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Multi-language AST parsing (Python, TS, Go, Rust, Java), symbol extraction, 2-hop caller traversal</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Embeddings Model</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Google Gemini Embedding 2 (384d)</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Dense vector embeddings with 0 MB server RAM overhead and local fallback</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">LLM Engine &amp; Review</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Configured AI Provider</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Provider and model are selected through backend settings; reviews use structured output with LiteLLM and Instructor</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">CI Checks &amp; Actions API</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">GitHub Checks &amp; Actions v3</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Live CI check runs, CI-blast-radius correlation engine, MTTR &amp; flaky workflow metrics</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Task Queuing &amp; Recovery</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Split Celery Queues + DLQ</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Isolated queues (indexing, sync, impact, ai_reviews, maintenance), exponential retries, failed_tasks DLQ ledger, Celery Beat stale-job reaper; Render free runs in-process</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Observability &amp; Health</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">JSON Logs, Metrics &amp; Probes</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">X-Request-ID propagation across API → Celery, secret scrubbing, tiered /health probes, auth-protected /api/v1/health/metrics, optional Sentry &amp; OTel hooks</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Edge &amp; Webhook Safety</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Inbox Dedup &amp; Rate Limits</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Persistent webhook_deliveries idempotency inbox (GitHub, Clerk, Jira) and Redis Lua fixed-window rate limiter with bounded memory fallback</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Project Files</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">PostgreSQL + Neon Object Storage</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Project document text and metadata in PostgreSQL; repository snapshots in a private S3-compatible Neon bucket</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Jira Integration</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">HMAC Webhooks &amp; REST v3</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Bidirectional sync, X-Hub-Signature validation, ADF converter, issue status transitions</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Authentication &amp; RBAC</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">Clerk Auth &amp; Workspaces</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Multi-tenant session verification, team workspace invites (/join/[token]), role-based access control</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    </article>
  );
}
