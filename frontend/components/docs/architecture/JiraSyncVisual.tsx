"use client";

import React, { useState } from "react";
import {
  Kanban,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  FileCode2,
  ArrowRight,
} from "lucide-react";

interface JiraStep {
  id: string;
  stepNumber: number;
  badge: string;
  title: string;
  description: string;
  detailTitle: string;
  detailBody: string;
  endpoint: string;
  sourceFile: string;
  securityGuarantee: string;
}

const JIRA_STEPS: JiraStep[] = [
  {
    id: "oauth-3lo",
    stepNumber: 1,
    badge: "01 // 3LO OAUTH",
    title: "Zero-Click OAuth 2.0 (3LO)",
    description: "Authorizes Atlassian Cloud via single-use Redis CSRF state and resolves accessible resources dynamically.",
    detailTitle: "Fernet enc:v1: Encryption & Redis Single-Flight Lock",
    detailBody: "Atlassian rotating refresh tokens use Redis SET NX single-flight locking (acquire_lock / release_lock) so concurrent API requests never invalidate the active grant. Tokens are encrypted at rest via AES-128-CBC + HMAC-SHA256.",
    endpoint: "POST /api/v1/jira/oauth/authorize",
    sourceFile: "backend/app/integrations/jira/client.py:41",
    securityGuarantee: "Fernet enc:v1: at Rest • Single-Flight Mutex",
  },
  {
    id: "webhooks",
    stepNumber: 2,
    badge: "02 // WEBHOOKS",
    title: "Auto-Registered Webhooks",
    description: "TraceIQ registers scoped HTTPS webhooks on Jira Cloud upon OAuth callback with 30-day dynamic renewal.",
    detailTitle: "Per-Tenant HMAC Webhook Routing & Verification",
    detailBody: "Validates webhook secret digests and routes payload to the matching workspace JiraIntegration record. Automatically falls back on localhost to poll sync-all on browser tab return.",
    endpoint: "POST /api/v1/jira/oauth/webhook/sync",
    sourceFile: "backend/app/modules/jira/routes/webhooks.py:28",
    securityGuarantee: "HMAC-SHA256 Signature • Per-Tenant Verification",
  },
  {
    id: "adf-sync",
    stepNumber: 3,
    badge: "03 // PARSER",
    title: "ADF Parsing & Version Snapshots",
    description: "Inbound ticket events convert ADF JSON into clean Markdown and append immutable RequirementVersion snapshots.",
    detailTitle: "Preserved Version History & Drift Detection",
    detailBody: "Updates requirement specs, status, and priority without losing historical versions (v1 -> v2). Automatically logs jira.drift_detected audit events when upstream Jira descriptions drift from code.",
    endpoint: "POST /api/v1/jira/webhook",
    sourceFile: "backend/app/integrations/jira/adf_converter.py:14",
    securityGuarantee: "Immutable RequirementVersion History • Zero Data Loss",
  },
  {
    id: "transitions",
    stepNumber: 4,
    badge: "04 // OUTBOUND",
    title: "Workflow Transitions & ADF Comments",
    description: "Transition Jira tickets directly from TraceIQ (e.g. In Progress -> Done) and publish structured review findings.",
    detailTitle: "Rich ADF Commenting & Workflow Transitions",
    detailBody: "Translates TraceIQ PR review gap findings, predicted blast radius call chains, and continuous compliance scores back into native Atlassian Document Format blocks on the linked issue.",
    endpoint: "POST /api/v1/jira/requirements/{id}/transition",
    sourceFile: "backend/app/integrations/jira/client.py:168",
    securityGuarantee: "Atlassian Document Format (ADF) Schema Compliant",
  },
];

export function JiraSyncVisual() {
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const current = JIRA_STEPS[activeStepIdx];

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              JIRA CLOUD OAUTH 2.0 (3LO) &amp; AUTO-WEBHOOK PIPELINE
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            SEQUENCE v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-slate-400" />
            Fernet enc:v1
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-slate-400" />
            Redis Mutex Lock
          </span>
        </div>
      </div>

      {/* Main Flow Canvas with Dotted Connections */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* Horizontal Dotted Line Header on Desktop */}
        <div className="hidden lg:block">
          <svg viewBox="0 0 800 24" className="w-full h-6" fill="none">
            <defs>
              <marker id="jira-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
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
                fill={activeStepIdx === idx ? "#FFFFFF" : "#090D14"}
                stroke={activeStepIdx === idx ? "#FFFFFF" : "rgba(255,255,255,0.4)"}
                strokeWidth="1.5"
              />
            ))}
          </svg>
        </div>

        {/* 4 Pipeline Stages Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {JIRA_STEPS.map((step, idx) => {
            const isSelected = activeStepIdx === idx;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStepIdx(idx)}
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
                    {step.badge}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">0{idx + 1}</span>
                </div>

                <h4 className="font-semibold text-xs text-white group-hover:text-white transition-colors">
                  {step.title}
                </h4>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">
                  {step.description}
                </p>

                {isSelected && (
                  <div className="mt-3 pt-1.5 border-t border-white/15 flex items-center justify-between text-[10px] font-mono text-white">
                    <span>Active Stage</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspector Drawer */}
      <div className="p-5 sm:p-6 bg-[#0D121D] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6 text-xs font-mono">
        <div className="space-y-3 max-w-2xl flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-white uppercase tracking-wide">
              Selected Phase // {current.title}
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
            <span className="text-[11px]">{current.securityGuarantee}</span>
          </div>
        </div>

        <div className="lg:w-64 shrink-0 space-y-2 bg-black/40 p-4 rounded-xl border border-white/10 text-xs">
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Implementation File</span>
          <code className="text-[11px] text-white block truncate bg-white/5 p-1.5 rounded border border-white/10">
            {current.sourceFile}
          </code>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <button
              onClick={() => setActiveStepIdx((prev) => (prev > 0 ? prev - 1 : JIRA_STEPS.length - 1))}
              className="text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              &larr; Prev
            </button>
            <button
              onClick={() => setActiveStepIdx((prev) => (prev < JIRA_STEPS.length - 1 ? prev + 1 : 0))}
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
