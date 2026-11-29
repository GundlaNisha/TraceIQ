"use client";

import React, { useState } from "react";
import {
  Cpu,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  FileCode2,
  ArrowRight,
} from "lucide-react";

interface McpPillar {
  id: string;
  stepNumber: number;
  badge: string;
  title: string;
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
    badge: "01 // TRANSPORT",
    title: "Dual Transport Gateway",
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
    badge: "02 // OAUTH 2.1",
    title: "OAuth 2.1 & RFC 9728 Discovery",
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
    badge: "03 // APPROVAL",
    title: "Two-Step Redis Approval Gate",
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
    badge: "04 // GOVERNANCE",
    title: "Governed 28-Tool Catalog",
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
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              TRACEIQ CUSTOM MCP SERVER TOPOLOGY &amp; GOVERNANCE
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            RFC 9728 v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-slate-400" />
            OAuth 2.1 PKCE
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-slate-400" />
            Two-Step Approval Gate
          </span>
        </div>
      </div>

      {/* Main Flow Canvas with Dotted Connections */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* Horizontal Dotted Line Header on Desktop */}
        <div className="hidden lg:block">
          <svg viewBox="0 0 800 24" className="w-full h-6" fill="none">
            <defs>
              <marker id="mcp-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFFFFF" />
              </marker>
            </defs>
            <line x1="50" y1="12" x2="750" y2="12" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeDasharray="4 4" />
            {[100, 300, 500, 700].map((cx, idx) => (
              <circle
                key={idx}
                cx={cx}
                cy="12"
                r="4"
                fill={activeIdx === idx ? "#FFFFFF" : "#090D14"}
                stroke={activeIdx === idx ? "#FFFFFF" : "rgba(255,255,255,0.4)"}
                strokeWidth="1.5"
              />
            ))}
          </svg>
        </div>

        {/* 4 Governance Pillar Cards */}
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
                    ? "bg-[#161E2E] border-white text-white ring-1 ring-white/50 shadow-lg scale-[1.02] z-10"
                    : "bg-[#0E1420] border-white/10 hover:border-white/25 text-slate-300 opacity-80 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                    isSelected ? "bg-white text-black border-white" : "bg-white/5 text-slate-400 border-white/10"
                  }`}>
                    {pillar.badge}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">0{idx + 1}</span>
                </div>

                <h4 className="font-semibold text-xs text-white group-hover:text-white transition-colors">
                  {pillar.title}
                </h4>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">
                  {pillar.description}
                </p>

                {isSelected && (
                  <div className="mt-3 pt-1.5 border-t border-white/15 flex items-center justify-between text-[10px] font-mono text-white">
                    <span>Active Pillar</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pillar Detail Drawer */}
      <div className="p-5 sm:p-6 bg-[#0D121D] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6 text-xs font-mono">
        <div className="space-y-3 max-w-2xl flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-white uppercase tracking-wide">
              Selected Pillar // {current.title}
            </span>
            <span className="text-white/20">•</span>
            <code className="text-[11px] bg-black/50 px-2 py-0.5 rounded text-slate-300 border border-white/10">
              {current.endpoint}
            </code>
          </div>

          <h4 className="text-sm sm:text-base font-bold text-white">{current.detailTitle}</h4>
          <p className="text-xs text-slate-300 font-sans leading-relaxed">{current.detailBody}</p>

          <div className="pt-1 flex items-center gap-2 text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="text-[11px]">{current.sla}</span>
          </div>
        </div>

        <div className="lg:w-64 shrink-0 space-y-2 bg-black/40 p-4 rounded-xl border border-white/10 text-xs">
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Implementation Reference</span>
          <code className="text-[11px] text-white block truncate bg-white/5 p-1.5 rounded border border-white/10">
            {current.sourceFile}
          </code>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <button
              onClick={() => setActiveIdx((prev) => (prev > 0 ? prev - 1 : MCP_PILLARS.length - 1))}
              className="text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              &larr; Prev
            </button>
            <button
              onClick={() => setActiveIdx((prev) => (prev < MCP_PILLARS.length - 1 ? prev + 1 : 0))}
              className="text-white font-bold transition-colors cursor-pointer"
            >
              Next &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
