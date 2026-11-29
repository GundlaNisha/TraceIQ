"use client";

import React, { useState } from "react";
import {
  Kanban,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Lock,
  CheckCircle2,
  ArrowRight,
  Zap,
  Globe,
  FileCode2,
} from "lucide-react";

interface JiraStep {
  id: string;
  stepNumber: number;
  badge: string;
  badgeColor: string;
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
    badge: "Stage 01 // 3LO OAuth",
    badgeColor: "bg-sky-500/15 text-sky-300 border-sky-500/30",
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
    badge: "Stage 02 // Webhooks",
    badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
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
    badge: "Stage 03 // Parser",
    badgeColor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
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
    badge: "Stage 04 // Outbound",
    badgeColor: "bg-purple-500/15 text-purple-300 border-purple-500/30",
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
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Kanban className="w-4 h-4 text-sky-400" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              JIRA CLOUD OAUTH 2.0 (3LO) &amp; AUTO-WEBHOOK PIPELINE
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            SEQUENCE v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
            <KeyRound className="w-3 h-3" />
            Fernet enc:v1
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            Redis Mutex Lock
          </span>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* 4 Pipeline Stages */}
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
                    ? "bg-white/10 border-white/40 ring-2 ring-sky-400 shadow-lg scale-[1.02] z-10"
                    : "bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06] opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${step.badgeColor}`}>
                    {step.badge}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">0{idx + 1}</span>
                </div>

                <h4 className="font-serif font-bold text-xs text-white group-hover:text-sky-300 transition-colors">
                  {step.title}
                </h4>
                <p className="text-[11px] text-slate-300 font-sans mt-1 leading-snug line-clamp-2">
                  {step.description}
                </p>

                {isSelected && (
                  <div className="mt-2 pt-1.5 border-t border-white/15 flex items-center justify-between text-[10px] font-mono text-sky-400">
                    <span>Active Stage</span>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspector Drawer */}
      <div className="p-6 bg-[#090F1E] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6 text-xs font-mono">
        <div className="space-y-3 max-w-2xl flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wide">
              Selected Phase // {current.title}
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
            <span className="text-[11px]">{current.securityGuarantee}</span>
          </div>
        </div>

        <div className="lg:w-64 shrink-0 space-y-2 bg-black/40 p-4 rounded-xl border border-white/10 text-xs">
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Implementation Reference</span>
          <code className="text-[11px] text-sky-300 block truncate bg-white/5 p-1.5 rounded border border-white/10">
            {current.sourceFile}
          </code>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <button
              onClick={() => setActiveStepIdx((prev) => (prev > 0 ? prev - 1 : JIRA_STEPS.length - 1))}
              className="text-slate-400 hover:text-white transition-colors"
            >
              &larr; Prev
            </button>
            <button
              onClick={() => setActiveStepIdx((prev) => (prev < JIRA_STEPS.length - 1 ? prev + 1 : 0))}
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
