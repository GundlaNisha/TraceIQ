"use client";

import React, { useState } from "react";
import {
  Globe,
  FileCode2,
  Sparkles,
  Network,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Zap,
} from "lucide-react";

interface WorkflowStage {
  id: string;
  stageNumber: number;
  badge: string;
  title: string;
  shortDesc: string;
  icon: React.ElementType;
  input: string;
  process: string;
  output: string;
  techStack: string[];
  latencyMetric: string;
  sourceModule: string;
}

const STAGES: WorkflowStage[] = [
  {
    id: "ingestion",
    stageNumber: 1,
    badge: "01 // INGRESS",
    title: "Event Inbound & Instant ACK",
    shortDesc: "Captures developer PR updates and Jira requirement tickets via cryptographic HMAC webhooks.",
    icon: Globe,
    input: "GitHub PR opened/synchronized, Jira issue created/transitioned",
    process: "FastAPI validates the webhook signature, resolves the workspace and repository, then dispatches work through the configured job runner.",
    output: "Webhook acknowledged and review or indexing work started by the in-process runner or an optional Celery worker.",
    techStack: ["FastAPI", "In-Process or Celery", "HMAC-SHA256", "Workspace RBAC"],
    latencyMetric: "Background execution",
    sourceModule: "backend/app/modules/github/routes/webhooks.py:42",
  },
  {
    id: "ast_parsing",
    stageNumber: 2,
    badge: "02 // SYNTAX",
    title: "AST Parsing & Directed Call Graphing",
    shortDesc: "Extracts functions, classes, and call relationships from supported programming languages.",
    icon: FileCode2,
    input: "Repository source code files (Python, TS/JS, Go, Rust, Java, C/C++)",
    process: "Tree-sitter native grammar parsers extract intact code units (classes, methods, parameters) and map caller-to-callee directed edges.",
    output: "Populated code_dependencies graph table and structured AST code chunks.",
    techStack: ["Tree-sitter Grammars", "PostgreSQL Directed Edges", "Content Hashes"],
    latencyMetric: "Incremental indexing",
    sourceModule: "backend/app/workers/repo_index.py:90",
  },
  {
    id: "hybrid_rrf",
    stageNumber: 3,
    badge: "03 // SEARCH",
    title: "Tri-Signal Hybrid Search (RRF k=60)",
    shortDesc: "Matches requirements and project source material to code using embeddings, full-text search, and AST symbols.",
    icon: Sparkles,
    input: "Jira requirement, central project documents, or changed pull request code",
    process: "Queries dense vector similarity, PostgreSQL full-text search, and exact AST symbol matches. Fuses rankings using Reciprocal Rank Fusion at k=60.",
    output: "Top candidate code units ranked with precision without second-stage LLM latency.",
    techStack: ["pgvector HNSW", "PostgreSQL Full-Text", "AST Symbols", "RRF Fusion"],
    latencyMetric: "RRF k=60",
    sourceModule: "backend/app/modules/retrieval/services/semantic.py:16",
  },
  {
    id: "blast_radius",
    stageNumber: 4,
    badge: "04 // GRAPH WALK",
    title: "2-Hop Blast Radius Traversal",
    shortDesc: "Computes downstream impact surfaces using recursive BFS graph queries in PostgreSQL.",
    icon: Network,
    input: "Modified code symbols from incoming pull request diff",
    process: "Walks directed call edges up to 2 hops deep to identify untested dependencies, shared utility callers, and broken API contracts.",
    output: "Graph of directly and indirectly impacted code symbols with risk scores.",
    techStack: ["Recursive SQL CTEs", "In-Memory Graph Traversal", "Coverage Metrics"],
    latencyMetric: "2-Hop Graph Traversal",
    sourceModule: "backend/app/modules/retrieval/services/graph.py:54",
  },
  {
    id: "correlation_synthesis",
    stageNumber: 5,
    badge: "05 // DELIVERY",
    title: "CI Correlation & LLM Review Synthesis",
    shortDesc: "Checks requirements and general engineering risks, then returns evidence-based findings and code suggestions.",
    icon: ShieldCheck,
    input: "Pull request diff, available requirements and project docs, impact context, and CI checks",
    process: "Reviews correctness, security, reliability, performance, and tests. It also checks supplied requirements and uses CI as evidence. Structured output can include grounded code snippets.",
    output: "Findings, requirement gaps when supported, CI context, and code suggestions for changed files.",
    techStack: ["Multi-Provider AI", "GitHub Checks API", "Structured Review Output"],
    latencyMetric: "Evidence-based review",
    sourceModule: "backend/app/modules/github/services/checks.py:434",
  },
];

interface WorkflowView {
  id: string;
  label: string;
  badge: string;
  focus: string[];
  note: string;
}

const WORKFLOW_VIEWS: WorkflowView[] = [
  {
    id: "all-stages",
    label: "End-to-End Pipeline",
    badge: "5 Phases",
    focus: ["ingestion", "ast_parsing", "hybrid_rrf", "blast_radius", "correlation_synthesis"],
    note: "PR workflow: from webhook intake through AST indexing, requirement retrieval, impact analysis, CI correlation, and code review.",
  },
  {
    id: "ast-graph",
    label: "AST Graph & Blast Radius",
    badge: "Code Core",
    focus: ["ast_parsing", "blast_radius"],
    note: "Syntax and dependency analysis: parsing AST structures and calculating two-hop downstream risk radius.",
  },
  {
    id: "search-synthesis",
    label: "RRF Search & Delivery",
    badge: "AI Review",
    focus: ["hybrid_rrf", "correlation_synthesis"],
    note: "Retrieval and evaluation: Tri-signal reciprocal rank fusion converging into multi-model AI synthesis.",
  },
];

export function WorkingWorkflowVisual() {
  const [activeViewId, setActiveViewId] = useState<string>("all-stages");
  const [selectedStageId, setSelectedStageId] = useState<string>("hybrid_rrf");

  const currentView = WORKFLOW_VIEWS.find((v) => v.id === activeViewId) || WORKFLOW_VIEWS[0];
  const selectedStage = STAGES.find((s) => s.id === selectedStageId) || STAGES[2];

  const isFocused = (id: string) => currentView.focus.includes(id);

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header & Chapter Switcher */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              PR ANALYSIS PIPELINE // 5-PHASE EXECUTION
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            PIPELINE v2.17
          </span>
        </div>

        {/* View Selection Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {WORKFLOW_VIEWS.map((view) => {
            const isActive = view.id === activeViewId;
            return (
              <button
                key={view.id}
                onClick={() => setActiveViewId(view.id)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? "bg-white text-black font-bold shadow-sm"
                    : "bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-transparent"
                }`}
              >
                <span>{view.label}</span>
                <span className={`text-[10px] px-1 py-0.2 rounded ${isActive ? "bg-black/20 text-black" : "bg-white/10 text-slate-400"}`}>
                  {view.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* View Subtitle */}
      <div className="px-5 py-2.5 bg-white/[0.02] border-b border-white/5 flex items-center justify-between gap-4 text-xs font-mono text-slate-400">
        <p className="line-clamp-1">{currentView.note}</p>
        <span className="text-[11px] text-slate-400 shrink-0 hidden md:inline">
          Click step to inspect data contract
        </span>
      </div>

      {/* Main Pipeline Canvas */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px]">
        
        {/* Horizontal Dotted Connector Flow Line (SVG) */}
        <div className="hidden md:block mb-4">
          <svg viewBox="0 0 900 24" className="w-full h-6" fill="none">
            <line x1="40" y1="12" x2="860" y2="12" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeDasharray="4 4" />
            {[90, 270, 450, 630, 810].map((cx, idx) => (
              <circle
                key={idx}
                cx={cx}
                cy="12"
                r="4"
                fill={selectedStage.stageNumber === idx + 1 ? "#FFFFFF" : "#090D14"}
                stroke={selectedStage.stageNumber === idx + 1 ? "#FFFFFF" : "rgba(255,255,255,0.4)"}
                strokeWidth="1.5"
              />
            ))}
          </svg>
        </div>

        {/* 5-Step Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 relative z-10">
          {STAGES.map((stage, idx) => {
            const isSelected = stage.id === selectedStageId;
            const focused = isFocused(stage.id);
            const IconComponent = stage.icon;

            return (
              <button
                key={stage.id}
                onClick={() => setSelectedStageId(stage.id)}
                className={`text-left p-3.5 rounded-xl border transition-all relative group cursor-pointer ${
                  isSelected
                    ? "bg-[#161E2E] border-white text-white ring-1 ring-white/50 shadow-lg scale-[1.02] z-20"
                    : focused
                      ? "bg-[#0E1420] border-white/10 hover:border-white/30 text-slate-200 opacity-100 z-10"
                      : "bg-[#090D14] border-white/5 opacity-35 hover:opacity-60"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                    isSelected ? "bg-white text-black border-white" : "bg-white/5 text-slate-400 border-white/10"
                  }`}>
                    {stage.badge}
                  </span>
                  <IconComponent className={`w-3.5 h-3.5 ${isSelected ? "text-white" : "text-slate-400 group-hover:text-white"}`} />
                </div>

                <h4 className="font-semibold text-xs text-white group-hover:text-white transition-colors leading-snug">
                  {stage.title}
                </h4>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                  {stage.shortDesc}
                </p>

                <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className={isSelected ? "text-white font-bold" : "text-slate-400"}>{stage.latencyMetric}</span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Inspector Panel */}
      <div className="p-5 sm:p-6 bg-[#0D121D] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6">
        <div className="space-y-3.5 max-w-3xl flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white text-black">
              {selectedStage.badge}
            </span>
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedStage.title}</span>
            </h3>
            <span className="text-[11px] font-mono bg-white/5 px-2 py-0.5 rounded text-white border border-white/10">
              {selectedStage.latencyMetric}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs pt-1">
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Input Artifact</span>
              <p className="text-[11px] text-slate-200 font-sans leading-relaxed">{selectedStage.input}</p>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Execution Mechanics</span>
              <p className="text-[11px] text-slate-200 font-sans leading-relaxed">{selectedStage.process}</p>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Output Artifact</span>
              <p className="text-[11px] text-slate-200 font-sans leading-relaxed">{selectedStage.output}</p>
            </div>
          </div>
        </div>

        {/* Tech Stack & Implementation Card */}
        <div className="lg:w-72 shrink-0 space-y-3 bg-black/40 p-4 rounded-xl border border-white/10 text-xs font-mono">
          <div>
            <span className="text-[10px] uppercase text-slate-400 block font-bold mb-1">
              Technology Stack
            </span>
            <div className="flex flex-wrap gap-1">
              {selectedStage.techStack.map((t) => (
                <span key={t} className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px]">
                  {t}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-white/10">
            <span className="text-[10px] uppercase text-slate-400 block font-bold mb-1">
              Implementation File
            </span>
            <div className="text-white flex items-center gap-1.5 truncate">
              <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="truncate text-[11px]">{selectedStage.sourceModule}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
