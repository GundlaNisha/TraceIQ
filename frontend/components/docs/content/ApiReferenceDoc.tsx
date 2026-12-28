"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { Terminal, Lock, Globe } from "lucide-react";

export function ApiReferenceDoc() {
  const endpoints = [
    {
      method: "GET",
      path: "/api/v1/dashboard/summary",
      desc: "Retrieve aggregated statistics and recent activity stream scoped by workspace.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces",
      desc: "List accessible Personal and Team Workspaces for the current user.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces",
      desc: "Create a new Team Workspace with the current user as Owner.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces/{id}/invites",
      desc: "Generate a secure expiring tokenized invite link for team member onboarding.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/repositories",
      desc: "List all connected repositories (supports ?all=true or scoped by X-Workspace-Id).",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/repositories",
      desc: "Connect a repository and trigger background AST indexing.",
      auth: true,
    },
    {
      method: "PATCH",
      path: "/api/v1/repositories/{id}/settings",
      desc: "Update automated review settings or transfer repository between workspaces.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces/{workspace_id}/projects",
      desc: "List workspace projects and their linked repositories.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces/{workspace_id}/projects",
      desc: "Create a project in the active workspace.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/repositories",
      desc: "List repositories linked to a project.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/repositories",
      desc: "Link a workspace repository to a project.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents",
      desc: "List versioned central documents shared across the project's repositories.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents",
      desc: "Upload up to 10 central documents at once. Accepts Markdown, text, PDF, and DOCX files up to 1 MiB each.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents/{document_id}",
      desc: "Read extracted text for a project document version.",
      auth: true,
    },
    {
      method: "DELETE",
      path: "/api/v1/workspaces/{workspace_id}/projects/{project_id}/documents/{document_id}",
      desc: "Remove a project document version when the caller has project management permission.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/requirements",
      desc: "List all product requirements with version numbers and Jira links.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/requirements",
      desc: "Create a new requirement with Markdown text and optional Jira metadata.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/requirements/{id}/analyze",
      desc: "Trigger asynchronous 2-hop graph blast radius analysis job.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/jira/config",
      desc: "Get current Jira integration status (masked token preview).",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/config",
      desc: "Verify credentials with Jira and save workspace connection.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/jira/boards",
      desc: "List Kanban and Scrum boards from connected Jira instance.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/jira/issues",
      desc: "Search Jira issues via /rest/api/3/search/jql (Server fallback) by keyword, project, board, sprint, or status.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/import",
      desc: "Import or upsert a Jira issue as a versioned requirement with ADF conversion.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/import-batch",
      desc: "Batch import/upsert up to 100 Jira issues into a repository.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/requirements/{id}/sync",
      desc: "Re-sync requirement with latest upstream Jira issue changes.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/requirements/sync-all",
      desc: "Batch auto-sync all Jira-linked requirements in scope in one upstream JQL query.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/search/code",
      desc: "Execute hybrid RRF search across pgvector, tsvector, and AST symbols.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/pr-reviews",
      desc: "List AI PR reviews with severity verdicts and attached requirement metadata.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/pr-reviews/{id}/rerun",
      desc: "Re-evaluate pull request against custom requirement criteria.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/github/pull-requests/checks",
      desc: "Fetch normalized live CI check runs (passing/failing/pending) for a PR head SHA.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/github/pull-requests/ci-correlation",
      desc: "Correlate failing CI checks with predicted blast radius files (clean/in_scope/unrelated).",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/github/pull-requests/actions",
      desc: "Get repository-wide GitHub Actions run history, MTTR, streaks, and flaky workflow stats.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/oauth/authorize",
      desc: "Generate Atlassian 3LO OAuth authorization URL with single-use Redis CSRF state.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/jira/oauth/callback",
      desc: "Exchange authorization code for encrypted tokens and register HTTPS dynamic webhook.",
      auth: false,
    },
    {
      method: "POST",
      path: "/api/v1/jira/oauth/webhook/sync",
      desc: "Register or renew 30-day Jira Cloud dynamic webhook when PUBLIC_BACKEND_URL is HTTPS.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/webhook/test",
      desc: "Simulate inbound webhook delivery and invalidate Redis requirement/dashboard caches.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/jira/issues/{issue_key}/transitions",
      desc: "Fetch valid workflow transitions for a Jira ticket.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/requirements/{req_id}/transition",
      desc: "Execute Jira workflow transition with optional Markdown-to-ADF audit comment.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/jira/requirements/{req_id}/post-comment",
      desc: "Convert Markdown to Atlassian Document Format (ADF) and post comment to Jira.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/agent/sessions",
      desc: "Create a persistent LangGraph AI coding agent session scoped to user/workspace.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/agent/sessions/{id}/messages",
      desc: "Dispatch prompt with @repo/@req/@pr mentions into LangGraph workflow.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/agent/sessions/{id}/stream",
      desc: "Subscribe to live SSE agent tokens, tool logs, and HITL interrupts.",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/agent/sessions/{id}/approvals/{approval_id}",
      desc: "Approve or reject a paused LangGraph HITL checkpoint.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/health/liveness",
      desc: "Public lightweight liveness probe returning {\"status\": \"alive\"} with no dependency checks.",
      auth: false,
    },
    {
      method: "GET",
      path: "/api/v1/health/readiness",
      desc: "Public binary readiness probe (DB + Redis when Celery is not eager). Returns 200 ready or 503 not_ready (Cache-Control: no-store).",
      auth: false,
    },
    {
      method: "GET",
      path: "/health",
      desc: "Root alias for the public binary readiness probe (200 ready / 503 not_ready).",
      auth: false,
    },
    {
      method: "GET",
      path: "/api/health",
      desc: "Frontend Next.js health probe checking backend liveness (200 ok / 503 degraded, Cache-Control: no-store).",
      auth: false,
    },
    {
      method: "GET",
      path: "/api/v1/health",
      desc: "Authenticated operator breakdown across backend, frontend, database, redis, celery, object_storage, ai, clerk, github, and jira.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/health/ai",
      desc: "Authenticated MultiProviderRouter health, cooldown timers, and active model pool.",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/health/metrics",
      desc: "Authenticated bounded operational metrics snapshot (HTTP, task, webhook, rate-limit counters, and DB pool stats).",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/traceability",
      desc: "Fetch per-repository requirement mappings with the latest impact analysis, review iterations, run statuses, and coverage summary.",
      auth: true,
    },
  ];

  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#081226]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // Reference
        </div>
        <h1 id="api-reference" className="text-3xl sm:text-4xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          REST API Reference
        </h1>
        <p className="mt-3 text-base text-[#56688a] leading-relaxed">
          Complete specification for the FastAPI REST gateway endpoints, headers, authentication, and payload formats.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Authentication Headers */}
      <section className="space-y-4">
        <h2 id="authentication-headers" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Authentication &amp; Workspace Headers
        </h2>
        <p>
          All protected endpoints require a Clerk JWT in the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">Authorization</code> header. Team Workspace operations are scoped using the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">X-Workspace-Id</code> header:
        </p>

        <DocsCodeBlock
          code={`# Standard Request Headers:
Authorization: Bearer <clerk_session_jwt>
X-Workspace-Id: <workspace_uuid>  # Optional: defaults to Personal Workspace
X-Request-ID: <correlation_id>    # Optional: echoed back and propagated to background jobs
Content-Type: application/json

# Rate-Limit Response Headers (Redis-backed, bounded memory fallback):
X-RateLimit-Limit: 120
X-RateLimit-Remaining: 119
Retry-After: 42                   # Included on HTTP 429 responses (with CORS headers)`}
          language="http"
          filename="HTTP Request & Rate-Limit Headers"
        />
        <p className="text-xs text-[#56688a]">
          Inbound webhooks are deduplicated atomically via the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">webhook_deliveries</code> inbox using <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">X-GitHub-Delivery</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">svix-id</code>, and <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">X-Atlassian-Webhook-Identifier</code>. Failed deliveries are re-claimed on provider retry so transient outages do not drop events.
        </p>
      </section>

      {/* Complete Endpoints Table */}
      <section className="space-y-4 pt-4">
        <h2 id="endpoints-table" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          API Endpoints Directory
        </h2>

        <div className="border border-[#d6e2f3] rounded-xl overflow-hidden bg-white">
          <table className="w-full text-left text-xs font-[family-name:var(--landing-mono)]">
            <thead className="bg-[#f4f8fe] border-b border-[#d6e2f3] text-[#56688a] uppercase text-[10px]">
              <tr>
                <th className="px-3 py-2.5 w-20">Method</th>
                <th className="px-4 py-2.5">Endpoint Path</th>
                <th className="px-4 py-2.5 font-sans">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d6e2f3]">
              {endpoints.map((ep, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5">
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                        ep.method === "GET"
                          ? "bg-blue-100 text-blue-800"
                          : ep.method === "POST"
                          ? "bg-emerald-100 text-emerald-800"
                          : ep.method === "PATCH"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {ep.method}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-bold text-[#081226] whitespace-nowrap">
                    {ep.path}
                  </td>
                  <td className="px-4 py-2.5 font-sans text-[#56688a]">
                    {ep.desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Example cURL */}
      <section className="space-y-4 pt-4">
        <h2 id="example-requests" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Example cURL Requests
        </h2>

        <h4 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226]">1. Execute Hybrid Search</h4>
        <DocsCodeBlock
          code={`curl -X GET "http://localhost:8000/api/v1/search/code?q=session%20revocation&repo_id=repo_123" \\
  -H "Authorization: Bearer $CLERK_TOKEN" \\
  -H "X-Workspace-Id: $WORKSPACE_ID"`}
          language="bash"
        />

        <h4 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] mt-4">2. Analyze Blast Radius for Requirement</h4>
        <DocsCodeBlock
          code={`curl -X POST "http://localhost:8000/api/v1/requirements/req_84/analyze" \\
  -H "Authorization: Bearer $CLERK_TOKEN" \\
  -H "X-Workspace-Id: $WORKSPACE_ID"`}
          language="bash"
        />

        <h4 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] mt-4">3. Correlate CI Checks with Blast Radius</h4>
        <DocsCodeBlock
          code={`curl -X GET "http://localhost:8000/api/v1/github/pull-requests/ci-correlation?review_id=rev_771" \\
  -H "Authorization: Bearer $CLERK_TOKEN" \\
  -H "X-Workspace-Id: $WORKSPACE_ID"`}
          language="bash"
        />
      </section>

    </article>
  );
}
