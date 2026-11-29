"use client";

import React, { useState } from "react";
import { Terminal, ShieldCheck, KeyRound, Lock, Server, Cpu, CheckCircle2, ArrowRight } from "lucide-react";

export function McpArchitectureVisual() {
  const [activeStep, setActiveStep] = useState<number>(0);

  const steps = [
    {
      title: "1. Dual Transport Gateway",
      badge: "Stdio & Streamable HTTP",
      description:
        "External coding agents connect via low-latency local stdio (traceiq-mcp console binary) or hosted Streamable HTTP (/mcp with unbuffered SSE streaming).",
      detailTitle: "Process Isolation & Clean Stdio Channels",
      detailBody:
        "The stdio daemon reserves stdout strictly for JSON-RPC 2.0 messages while piping logging and diagnostics to stderr. It automatically runs a background token refresh loop so active agent sessions never disconnect unexpectedly.",
      endpoint: "POST /mcp | traceiq-mcp serve",
      color: "border-sky-500 bg-sky-500/10 text-sky-400",
    },
    {
      title: "2. OAuth 2.1 & RFC 9728 Discovery",
      badge: "RFC 8414 & RFC 7591 DCR",
      description:
        "Agent clients auto-discover capabilities via RFC 9728 protected-resource metadata, register via RFC 7591 DCR, and authenticate with PKCE (S256).",
      detailTitle: "PostgreSQL Grants & Interactive Consent UI",
      detailBody:
        "Redirects user to the Next.js consent screen (/mcp/authorize) where Clerk identity federates workspace selection and scope review (read, write, admin, external). Grants are hashed with SHA-256 and client secrets encrypted via Fernet enc:v1.",
      endpoint: "GET /.well-known/oauth-protected-resource",
      color: "border-indigo-500 bg-indigo-500/10 text-indigo-400",
    },
    {
      title: "3. Two-Step Redis Approval Gate",
      badge: "Cryptographic 300s Challenge",
      description:
        "Mutating and destructive tools (e.g. requirement deletion, member removal, Jira status transitions) trigger an atomic challenge before execution.",
      detailTitle: "Single-Use Consumption & Human Oversight",
      detailBody:
        "The server pauses execution and returns an approval_required challenge with a 300s TTL. Once approved via the decide_agent_approval tool, the agent retries with the approval ID, which Redis consumes atomically.",
      endpoint: "Redis key: mcp:approval:{approval_id}",
      color: "border-amber-500 bg-amber-500/10 text-amber-400",
    },
    {
      title: "4. Governed 28-Tool Catalog",
      badge: "Strict ActorContext",
      description:
        "Every tool call constructs a tenant-scoped ActorContext, revalidates PostgreSQL workspace membership roles, and executes within strict bounds.",
      detailTitle: "Async Celery Jobs & Bounded Redaction",
      detailBody:
        "Long-running tasks like Tree-sitter AST reindexing and Gemini vector embedding return 202 Accepted job IDs polled via get_workspace_job_status. Sensitive credentials remain securely masked.",
      endpoint: "28 Tools: Repos, Requirements, Jira, Reviews, Members",
      color: "border-emerald-500 bg-emerald-500/10 text-emerald-400",
    },
  ];

  const current = steps[activeStep];

  return (
    <div className="my-6 rounded-2xl bg-[#0B132B] text-slate-200 border border-white/15 overflow-hidden shadow-xl">
      {/* Top Bar */}
      <div className="px-5 py-3.5 bg-[#111C3A] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-sky-400" />
          <span className="font-mono text-xs font-bold text-white uppercase tracking-wider">
            TraceIQ Custom MCP Server Topology &amp; Governance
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

      {/* Visual Pipeline Grid */}
      <div className="p-5 grid grid-cols-1 md:grid-cols-4 gap-3 border-b border-white/10">
        {steps.map((s, idx) => {
          const isActive = idx === activeStep;
          return (
            <button
              key={s.title}
              onClick={() => setActiveStep(idx)}
              className={`text-left p-3.5 rounded-xl border transition-all relative ${
                isActive
                  ? "bg-white/10 border-white/30 shadow-md ring-1 ring-white/20"
                  : "bg-white/5 border-white/10 hover:bg-white/8 hover:border-white/20 opacity-80"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${s.color}`}>
                  {s.badge}
                </span>
                {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />}
              </div>
              <h4 className="font-serif font-bold text-xs text-white leading-snug">{s.title}</h4>
              <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">{s.description}</p>
            </button>
          );
        })}
      </div>

      {/* Step Detail Panel */}
      <div className="p-6 bg-[#0E1736] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-400 uppercase tracking-wide">
              Step Details: {current.title}
            </span>
            <span className="text-white/20">•</span>
            <code className="text-[11px] font-mono bg-black/40 px-2 py-0.5 rounded text-amber-300 border border-white/10">
              {current.endpoint}
            </code>
          </div>
          <h3 className="text-base sm:text-lg font-serif font-bold text-white">{current.detailTitle}</h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{current.detailBody}</p>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          <button
            onClick={() => setActiveStep((prev) => (prev > 0 ? prev - 1 : steps.length - 1))}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-mono text-slate-200 border border-white/10 transition-colors"
          >
            Prev
          </button>
          <button
            onClick={() => setActiveStep((prev) => (prev < steps.length - 1 ? prev + 1 : 0))}
            className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-mono font-bold text-white transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <span>Next Step</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
