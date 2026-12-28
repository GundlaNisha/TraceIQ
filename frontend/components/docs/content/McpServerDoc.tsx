"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { McpArchitectureVisual } from "../architecture/McpArchitectureVisual";
import { ShieldCheck, Lock, Terminal, Cpu, KeyRound, Server, CheckCircle2 } from "lucide-react";

export function McpServerDoc() {
  return (
    <article className="space-y-12 max-w-5xl text-[15px] leading-relaxed text-[#222222]">
      {/* Title & Introduction */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-3">
          Documentation // Model Context Protocol
        </div>
        <h1 id="mcp-overview" className="text-3xl sm:text-5xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          TraceIQ Custom MCP Server
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#56688a] leading-relaxed">
          TraceIQ includes an enterprise-grade <strong>Model Context Protocol (MCP)</strong> server that enables external AI coding agents—including the <strong>Antigravity CLI (<code className="font-[family-name:var(--landing-mono)] text-xs bg-slate-100 px-1">agy</code>)</strong>, <strong>Claude Desktop</strong>, <strong>Cursor</strong>, and <strong>Claude Code</strong>—to securely access TraceIQ&apos;s AST code graphs, requirements traceability, and blast radius intelligence over local <code className="font-[family-name:var(--landing-mono)] text-xs bg-slate-100 px-1">stdio</code> and hosted <strong>Streamable HTTP</strong>.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Interactive Topology Visual */}
      <section className="space-y-4">
        <h2 id="mcp-architecture" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Dual Transport Topology &amp; Governance
        </h2>
        <p className="text-sm text-[#56688a]">
          TraceIQ decouples agent communication into an isolated process architecture with two complementary transports:
        </p>

        <McpArchitectureVisual />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm mt-4">
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-600" />
              <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">1. High-Performance Local Stdio</h3>
            </div>
            <p className="text-xs text-[#56688a]">
              Exposed via the <code className="font-[family-name:var(--landing-mono)] text-[11px]">traceiq-mcp</code> CLI executable. Standard output (<code className="font-[family-name:var(--landing-mono)] text-[11px]">stdout</code>) is reserved strictly for framed JSON-RPC 2.0 messages; all logs and diagnostics route to <code className="font-[family-name:var(--landing-mono)] text-[11px]">stderr</code>. Features a background refresh loop to rotate expiring access tokens seamlessly.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-600" />
              <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">2. Hosted Streamable HTTP (/mcp)</h3>
            </div>
            <p className="text-xs text-[#56688a]">
              Exposed at <code className="font-[family-name:var(--landing-mono)] text-[11px]">/mcp</code> using the MCP Streamable HTTP transport. It is enabled on the TraceIQ Render deployment; other deployments must set <code className="font-[family-name:var(--landing-mono)] text-[11px]">MCP_SERVER_ENABLED=true</code> and configure OAuth, signing keys, storage, and public URLs first.
            </p>
          </div>
        </div>
      </section>

      {/* OAuth 2.1 & RFC Metadata */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-oauth" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          OAuth 2.1, PKCE &amp; RFC Standards Compliance
        </h2>
        <p>
          TraceIQ does not accept raw database credentials or unverified tokens. All agent sessions authenticate via an RFC-compliant OAuth 2.1 authorization server integrated directly with Clerk:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="font-[family-name:var(--landing-mono)] font-bold text-sky-700">RFC 9728</span>
            <div className="font-semibold text-slate-800">Protected Resource Metadata</div>
            <p className="text-slate-500">Advertises resource server URL, issuer, and supported scopes at <code className="font-[family-name:var(--landing-mono)] text-[10px]">/.well-known/oauth-protected-resource</code>.</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="font-[family-name:var(--landing-mono)] font-bold text-indigo-700">RFC 8414</span>
            <div className="font-semibold text-slate-800">Auth Server Metadata</div>
            <p className="text-slate-500">Lists authorization, token, revocation, JWKS, and registration endpoints at <code className="font-[family-name:var(--landing-mono)] text-[10px]">/.well-known/oauth-authorization-server</code>.</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="font-[family-name:var(--landing-mono)] font-bold text-purple-700">RFC 7591</span>
            <div className="font-semibold text-slate-800">Dynamic Client Registration</div>
            <p className="text-slate-500">Enables agent harnesses to auto-register clients dynamically at <code className="font-[family-name:var(--landing-mono)] text-[10px]">POST /register</code> with PKCE <code className="font-[family-name:var(--landing-mono)] text-[10px]">S256</code>.</p>
          </div>
        </div>

        <DocsCallout type="note" title="Interactive Consent Screen & Workspace Scoping">
          When an agent initiates authorization, the user is redirected to the web consent screen at <code className="font-[family-name:var(--landing-mono)] font-bold">/mcp/authorize</code>. The user selects their target workspace and reviews requested scopes (<code className="font-[family-name:var(--landing-mono)] text-xs">read</code>, <code className="font-[family-name:var(--landing-mono)] text-xs">write</code>, <code className="font-[family-name:var(--landing-mono)] text-xs">admin</code>, <code className="font-[family-name:var(--landing-mono)] text-xs">external</code>) before an authorization code is issued.
        </DocsCallout>

        <DocsCodeBlock
          language="bash"
          filename="Discover MCP Protected Resource & Auth Server Metadata"
          code={`# 1. Discover protected resource metadata (RFC 9728)
curl -s http://localhost:8000/.well-known/oauth-protected-resource | jq .

# 2. Discover OAuth 2.1 authorization server endpoints (RFC 8414)
curl -s http://localhost:8000/.well-known/oauth-authorization-server | jq .

# 3. Inspect public RS256 JWKS keys
curl -s http://localhost:8000/.well-known/jwks.json | jq .`}
        />
      </section>

      {/* Two-Step Redis Approval Gate */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-approval-gate" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Two-Step Human Approval Gate Protocol
        </h2>
        <p>
          To safeguard production assets against rogue agent actions, mutating operations—such as requirement deletion, member removal, PR review comments, and Jira workflow transitions—enforce a cryptographic <strong>Two-Step Redis Approval Challenge</strong>:
        </p>

        <div className="space-y-3 text-sm">
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] flex items-start gap-3 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-700 font-[family-name:var(--landing-mono)] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              1
            </div>
            <div>
              <h4 className="font-bold text-slate-900">Agent Calls Sensitive Tool &rarr; Interceptor Returns Challenge</h4>
              <p className="text-xs text-slate-600 mt-1">
                The MCP tool interceptor pauses execution, stores a 300-second cryptographic challenge in Redis bound to the exact <code className="font-[family-name:var(--landing-mono)] text-[11px]">ActorContext</code> and arguments, and returns status <code className="font-[family-name:var(--landing-mono)] text-[11px] text-amber-700 bg-amber-50 px-1 rounded">approval_required</code>.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] flex items-start gap-3 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="w-6 h-6 rounded-full bg-sky-100 text-sky-700 font-[family-name:var(--landing-mono)] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              2
            </div>
            <div>
              <h4 className="font-bold text-slate-900">Human Decides &rarr; decide_agent_approval Tool</h4>
              <p className="text-xs text-slate-600 mt-1">
                The human operator or orchestrator reviews the pending mutation and invokes <code className="font-[family-name:var(--landing-mono)] text-[11px]">decide_agent_approval</code> with the approval ID and decision (<code className="font-[family-name:var(--landing-mono)] text-[11px]">approve</code> or <code className="font-[family-name:var(--landing-mono)] text-[11px]">reject</code>).
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] flex items-start gap-3 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-[family-name:var(--landing-mono)] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              3
            </div>
            <div>
              <h4 className="font-bold text-slate-900">Agent Retries with Approval ID &rarr; Atomic Consumption</h4>
              <p className="text-xs text-slate-600 mt-1">
                The agent re-executes the tool passing <code className="font-[family-name:var(--landing-mono)] text-[11px]">approval_id</code>. Redis consumes the token atomically (<code className="font-[family-name:var(--landing-mono)] text-[11px]">GETDEL</code>), preventing replay attacks, and executes the operation.
              </p>
            </div>
          </div>
        </div>

        <DocsCodeBlock
          language="json"
          filename="Example Challenge & Resolution Payload"
          code={`// 1. Tool Call returns approval challenge:
{
  "status": "approval_required",
  "approval_id": "appr_7c8d9e0f1a2b3c4d",
  "tool_name": "delete_requirement",
  "risk_tier": "destructive",
  "message": "Human approval required for action 'delete_requirement'. Please call decide_agent_approval to proceed.",
  "expires_at": "2026-11-29T18:45:00Z"
}

// 2. Decision invocation:
{
  "name": "decide_agent_approval",
  "arguments": {
    "workspace_id": "d55ec610-3425-41a5-b393-349ef8768a6a",
    "approval_id": "appr_7c8d9e0f1a2b3c4d",
    "decision": "approve"
  }
}`}
        />
      </section>

      {/* 28 Governed Tools Catalog */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-tools-catalog" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Governed Tool Catalog (28 Domain Tools)
        </h2>
        <p>
          Every tool strictly validates the caller&apos;s <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">ActorContext</code>, revalidates live PostgreSQL workspace member roles, and enforces least-privilege scopes:
        </p>

        <div className="overflow-x-auto rounded-xl border border-[#d6e2f3] shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#071530] text-white font-[family-name:var(--landing-mono)] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3">Category</th>
                <th className="p-3">Tool Name</th>
                <th className="p-3">Scope</th>
                <th className="p-3">Tier</th>
                <th className="p-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={3}>Repositories</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_workspace_repositories</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">List connected repositories, sync status, and AST symbol count.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">sync_workspace_repository</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Trigger delta commit sync and AST code graph updates.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">reindex_workspace_repository</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Wipe and rebuild full AST symbol tables and vector embeddings.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={4}>Requirements</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_workspace_requirements</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">List requirement specs, Jira keys, versions, and blast radius state.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">create_requirement</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Create a new requirement with acceptance criteria.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">update_requirement</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Update specification text, appending a new version snapshot.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">delete_requirement</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Delete a requirement and historical revision snapshots.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={3}>Impact &amp; Trace</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_workspace_traceability</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">Continuous matrix linking specs &rarr; blast radius &rarr; PR reviews.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">trigger_impact_analysis</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Launch 2-hop graph blast radius analysis (returns async job_id).</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">get_impact_analysis_status</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">Fetch impact analysis progress, risk score, and call chains.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={5}>Jira Integration</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">search_jira_issues</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-[family-name:var(--landing-mono)]">external</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">Execute JQL search against linked Jira Cloud instance.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">import_jira_issue</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-[family-name:var(--landing-mono)]">external</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Import Jira issue as a versioned requirement spec.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">sync_jira_requirement</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-[family-name:var(--landing-mono)]">external</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Pull latest Jira title/description into requirement snapshot.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">transition_jira_issue</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Transition Jira ticket status (e.g. In Progress &rarr; Done).</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">post_jira_comment</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Publish markdown-to-ADF comments to Jira issue.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={3}>PR Reviews &amp; CI</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_workspace_pr_reviews</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">List automated PR reviews and requirement gap findings.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">trigger_pr_review</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Launch automated code review against GitHub pull request.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">post_pr_review_comment_to_github</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Publish review findings and blast radius comments to GitHub PR.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={4}>Workspace RBAC</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_workspace_members</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">List members and active role assignments in workspace.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">invite_workspace_member</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Create secure tokenized workspace invite link.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">update_workspace_member_role</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Change member role (Admin, Member, Viewer).</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">remove_workspace_member</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Revoke membership and access to workspace entities.</td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-700" rowSpan={5}>Agent Sessions &amp; Jobs</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">list_agent_sessions</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">List active MCP agent sessions and audit trail entries.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">create_agent_session</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Initialize a new stateful session ledger.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">send_agent_message</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-[family-name:var(--landing-mono)]">write</span></td>
                <td className="p-3 text-slate-500">Write</td>
                <td className="p-3 text-slate-600">Post scratchpad notes or observations to session history.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">decide_agent_approval</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-[family-name:var(--landing-mono)]">admin</span></td>
                <td className="p-3 font-semibold text-amber-700">Gated</td>
                <td className="p-3 text-slate-600">Approve or reject a pending two-step approval challenge.</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-[#081226]">get_workspace_job_status</td>
                <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-[family-name:var(--landing-mono)]">read</span></td>
                <td className="p-3 text-slate-500">Read</td>
                <td className="p-3 text-slate-600">Poll status and progress for analysis, review, and repository jobs.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Agent Client Setup Guides */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-client-setup" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Agent Client Configuration (agy, Claude Desktop, Cursor)
        </h2>
        <p>
          For the hosted server, point an MCP client that supports remote Streamable HTTP and OAuth at <code className="font-[family-name:var(--landing-mono)] text-xs">https://traceiq-backend.onrender.com/mcp</code>. The client opens TraceIQ sign-in and workspace consent; no TraceIQ install or local process is needed. For local stdio usage, use the guides below.
        </p>

        {/* Antigravity CLI */}
        <div className="space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-slate-900 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-600" />
            1. Antigravity CLI (agy)
          </h3>
          <p className="text-xs text-slate-600">
            Add the TraceIQ MCP server directly using the native <code className="font-[family-name:var(--landing-mono)] text-xs">agy mcp add</code> command:
          </p>
          <DocsCodeBlock
            language="bash"
            filename="Terminal"
            code={`# Add TraceIQ MCP server to Antigravity CLI
agy mcp add --env MCP_SERVER_ENABLED=true traceiq \\
  uv run --directory /path/to/TraceIQ/backend traceiq-mcp

# Verify registration
agy mcp list`}
          />
        </div>

        {/* Claude Desktop */}
        <div className="space-y-2 pt-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-purple-600" />
            2. Claude Desktop &amp; Claude Code
          </h3>
          <p className="text-xs text-slate-600">
            Add TraceIQ to your <code className="font-[family-name:var(--landing-mono)] text-xs">claude_desktop_config.json</code>:
          </p>
          <DocsCodeBlock
            language="json"
            filename="~/.config/Claude/claude_desktop_config.json"
            code={`{
  "mcpServers": {
    "traceiq": {
      "command": "uv",
      "args": ["run", "--directory", "/absolute/path/to/TraceIQ/backend", "traceiq-mcp"],
      "env": {
        "MCP_SERVER_ENABLED": "true"
      }
    }
  }
}`}
          />
        </div>

        {/* Cursor */}
        <div className="space-y-2 pt-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-lg text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            3. Cursor (.cursor/mcp.json)
          </h3>
          <DocsCodeBlock
            language="json"
            filename=".cursor/mcp.json"
            code={`{
  "mcpServers": {
    "traceiq": {
      "command": "uv",
      "args": ["run", "--directory", "/absolute/path/to/TraceIQ/backend", "traceiq-mcp"],
      "env": {
        "MCP_SERVER_ENABLED": "true"
      }
    }
  }
}`}
          />
        </div>

        <DocsCallout type="tip" title="One-Time Authentication Command">
          Before launching Claude or Cursor, initialize your local credentials file:
          <pre className="mt-2 text-xs font-[family-name:var(--landing-mono)] bg-slate-900 text-slate-200 p-2 rounded">cd backend &amp;&amp; uv run traceiq-mcp login</pre>
          This opens your browser to <code className="font-[family-name:var(--landing-mono)] text-xs">/mcp/authorize</code>, performs loopback PKCE login, and stores your credentials securely with <code className="font-[family-name:var(--landing-mono)] text-xs">0600</code> permissions.
        </DocsCallout>
      </section>

      {/* Environment & Deployment */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-env-config" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Environment Variables &amp; Production Deployment
        </h2>
        <p>
          The TraceIQ Render blueprint configures the public issuer and resource URLs. Add the database, Redis, Clerk, Fernet encryption, and RSA signing secrets in the Render dashboard before the service can start. For another deployment, configure the following variables:
        </p>

        <div className="overflow-x-auto rounded-xl border border-[#d6e2f3] shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-800 font-[family-name:var(--landing-mono)] uppercase text-[11px]">
              <tr>
                <th className="p-3">Variable</th>
                <th className="p-3">Default</th>
                <th className="p-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_SERVER_ENABLED</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">false</td>
                <td className="p-3 text-slate-600">Must be set to <code className="font-[family-name:var(--landing-mono)]">true</code> to mount the /mcp endpoint.</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_OAUTH_ISSUER</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">-</td>
                <td className="p-3 text-slate-600">Public backend URL (e.g. <code className="font-[family-name:var(--landing-mono)]">https://api.traceiq.ai</code>).</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_RESOURCE_URL</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">-</td>
                <td className="p-3 text-slate-600">Public MCP endpoint URL (e.g. <code className="font-[family-name:var(--landing-mono)]">https://api.traceiq.ai/mcp</code>).</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_OAUTH_SIGNING_KEY</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">-</td>
                <td className="p-3 text-slate-600">RSA 2048-bit Private Key PEM string for issuing RS256 access tokens.</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_OAUTH_SIGNING_KEY_ID</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">traceiq-prod-1</td>
                <td className="p-3 text-slate-600">Active key ID advertised in <code className="font-[family-name:var(--landing-mono)]">/.well-known/jwks.json</code>.</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">MCP_ACCESS_TOKEN_TTL_SECONDS</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">900</td>
                <td className="p-3 text-slate-600">Access token lifetime in seconds (15 minutes).</td>
              </tr>
              <tr>
                <td className="p-3 font-[family-name:var(--landing-mono)] font-bold text-slate-900">CREDENTIAL_ENCRYPTION_KEY</td>
                <td className="p-3 font-[family-name:var(--landing-mono)] text-slate-500">-</td>
                <td className="p-3 text-slate-600">32-byte Base64 key for encrypting client secrets and Jira API tokens.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <DocsCodeBlock
          language="nginx"
          filename="Nginx Reverse Proxy Configuration (nginx/conf.d/app.conf)"
          code={`# Ensure buffering is disabled for Streamable HTTP / Server-Sent Events (SSE)
location = /mcp {
    proxy_pass http://backend_upstream;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}`}
        />
      </section>

      {/* Automated Verification */}
      <section className="space-y-4 pt-2">
        <h2 id="mcp-verification" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Automated Verification &amp; Testing
        </h2>
        <p>
          TraceIQ ships with an automated 15-step live verification script that exercises OAuth registration, consent simulation, token exchange, stdio lifecycle, tool discovery, and two-step Redis approvals against real PostgreSQL and Redis instances:
        </p>

        <DocsCodeBlock
          language="bash"
          filename="Run Live 15-Step Verification & Unit Tests"
          code={`# 1. Run live 15-step end-to-end MCP verification suite
cd backend
MCP_SERVER_ENABLED=true uv run python scripts/verify_mcp.py

# 2. Run backend MCP pytest suite (56 tests)
uv run pytest -q tests/mcp

# 3. Check stdio status
uv run traceiq-mcp status`}
        />

        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Verified Production Ready:</strong> 15/15 live checks pass on real Neon Postgres and Redis, 56 unit/integration tests passing.
          </span>
        </div>
      </section>
    </article>
  );
}
