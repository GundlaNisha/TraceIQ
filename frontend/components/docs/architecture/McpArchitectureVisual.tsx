"use client";

import React, { useState } from "react";
import { Terminal, ShieldCheck, KeyRound, Lock, Server, Cpu, CheckCircle2, ArrowRight, Zap, FileCode2 } from "lucide-react";

interface McpPillar {
  id: string;
  stepNumber: number;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  detailTitle: string;
  detailBody: string;
  endpoint: string;
  sourceFile: string;
  sla: string;
}

const MCP_PILLARS: McpPillar[] = [
  {
    id: "transport",
    stepNumber: 1,
    title: "Dual Transport Gateway",
    badge: "Stdio & Streamable HTTP",
    badgeColor: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    description: "External coding agents connect via low-latency local stdio (traceiq-mcp binary) or hosted Streamable HTTP (/mcp with unbuffered SSE streaming).",
    detailTitle: "Process Isolation & Clean Stdio Channels",
    detailBody: "The stdio daemon reserves stdout strictly for framed JSON-RPC 2.0 messages while piping logging and diagnostics to stderr. It automatically runs a background token refresh loop so active agent sessions never disconnect unexpectedly.",
    endpoint: "POST /mcp | traceiq-mcp serve",
    sourceFile: "backend/app/mcp/stdio.py:1",
    sla: "Zero Stdio Pollution • Unbuffered SSE Streaming",
  },
  {
    id: "oauth",
    stepNumber: 2,
    title: "OAuth 2.1 & RFC 9728 Discovery",
    badge: "RFC 8414 & RFC 7591 DCR",
    badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    description: "Agent clients auto-discover capabilities via RFC 9728 protected-resource metadata, register via RFC 7591 DCR, and authenticate with PKCE (S256).",
    detailTitle: "PostgreSQL Grants & Interactive Consent UI",
    detailBody: "Redirects user to the Next.js consent screen (/mcp/authorize) where Clerk identity federates workspace selection and scope review (read, write, admin, external). Grants are hashed with SHA-256 and client secrets encrypted via Fernet enc:v1.",
    endpoint: "GET /.well-known/oauth-protected-resource",
    sourceFile: "backend/app/mcp/auth/routes.py:54",
    sla: "Cryptographic RS256 JWT • SHA-256 Hashed Grants",
  },
  {
    id: "approval",
    stepNumber: 3,
    title: "Two-Step Redis Approval Gate",
    badge: "Cryptographic 300s Challenge",
    badgeColor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    description: "Mutating and destructive tools (e.g. requirement deletion, member removal, Jira status transitions) trigger an atomic challenge before execution.",
    detailTitle: "Single-Use Consumption & Human Oversight",
    detailBody: "The server pauses execution and returns an approval_required challenge with a 300s TTL. Once approved via the decide_agent_approval tool, the agent retries with the approval ID, which Redis consumes atomically.",
    endpoint: "Redis key: mcp:approval:{approval_id}",
    sourceFile: "backend/app/mcp/policy/approval.py:20",
    sla: "Atomic GETDEL Consumption • Replay Attack Immunity",
  },
  {
    id: "governance",
    stepNumber: 4,
    title: "Governed 28-Tool Catalog",
    badge: "Strict ActorContext",
    badgeColor: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    description: "Every tool call constructs a tenant-scoped ActorContext, revalidates PostgreSQL workspace membership roles, and executes within strict bounds.",
    detailTitle: "Async Celery Jobs & Bounded Redaction",
    detailBody: "Long-running tasks like Tree-sitter AST reindexing and Gemini vector embedding return 202 Accepted job IDs polled via get_workspace_job_status. Sensitive credentials remain securely masked.",
    endpoint: "28 Tools: Repos, Requirements, Jira, Reviews, Members",
    sourceFile: "backend/app/mcp/server.py:1",
    sla: "Multi-Tenant Workspace RBAC • Redacted Payloads",
  },
];

export function McpArchitectureVisual() {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const current = MCP_PILLARS[activeIdx];

  return (
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-400" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              TRACEIQ CUSTOM MCP SERVER TOPOLOGY &amp; GOVERNANCE
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            RFC 9728 v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
            <KeyRound className="w-3 h-3" />
            OAuth 2.1 PKCE
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Two-Step Approval Gate
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            28 Governed Tools
          </span>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MCP_PILLARS.map((pillar, idx) => {
            const isSelected = activeIdx === idx;
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative group ${
                  isSelected
                    ? "bg-white/10 border-white/40 ring-2 ring-sky-400 shadow-lg scale-[1.02] z-10"
                    : "bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06] opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${pillar.badgeColor}`}>
                    {pillar.badge}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">0{idx + 1}</span>
                </div>

                <h4 className="font-serif font-bold text-xs text-white group-hover:text-sky-300 transition-colors">
                  {pillar.title}
                </h4>
                <p className="text-[11px] text-slate-300 font-sans mt-1 leading-snug line-clamp-2">
                  {pillar.description}
                </p>

                {isSelected && (
                  <div className="mt-2 pt-1.5 border-t border-white/15 flex items-center justify-between text-[10px] font-mono text-sky-400">
                    <span>Active Pillar</span>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspector Panel */}
      <div className="p-6 bg-[#090F1E] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6 text-xs font-mono">
        <div className="space-y-3 max-w-2xl flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wide">
              Selected Governance Tier // {current.title}
            </span>
            <span className="text-white/20">•</span>
            <code className="text-[11px] bg-black/50 px-2 py-0.5 rounded text-amber-300 border border-white/10">
              {current.endpoint}
            </code>
          </div>

          <h4 className="text-base font-serif font-bold text-white">{current.detailTitle}</h4>
          <p className="text-xs text-slate-300 font-sans leading-relaxed">{current.detailBody}</p>

          <div className="pt-1 flex items-center gap-2 text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px]">{current.sla}</span>
          </div>
        </div>

        <div className="lg:w-64 shrink-0 space-y-2 bg-black/40 p-4 rounded-xl border border-white/10 text-xs">
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Implementation Reference</span>
          <code className="text-[11px] text-sky-300 block truncate bg-white/5 p-1.5 rounded border border-white/10">
            {current.sourceFile}
          </code>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <button
              onClick={() => setActiveIdx((prev) => (prev > 0 ? prev - 1 : MCP_PILLARS.length - 1))}
              className="text-slate-400 hover:text-white transition-colors"
            >
              &larr; Prev
            </button>
            <button
              onClick={() => setActiveIdx((prev) => (prev < MCP_PILLARS.length - 1 ? prev + 1 : 0))}
              className="text-sky-400 hover:text-sky-300 font-bold transition-colors"
            >
              Next &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
