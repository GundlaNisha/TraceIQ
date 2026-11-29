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
  Cpu,
  Workflow,
  Radio,
  Layers,
  Clock,
  Terminal,
} from "lucide-react";

interface WorkflowStage {
  id: string;
  stageNumber: number;
  badge: string;
  badgeColor: string;
  title: string;
  shortDesc: string;
  icon: React.ElementType;
  iconColor: string;
  borderColor: string;
  glowColor: string;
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
    badge: "Phase 01 // Ingress",
    badgeColor: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    title: "Event Inbound & Instant ACK",
    shortDesc: "Captures developer PR updates and Jira requirement tickets via cryptographic HMAC webhooks.",
    icon: Globe,
    iconColor: "text-blue-400",
    borderColor: "border-blue-500/50 hover:border-blue-400",
    glowColor: "shadow-blue-500/20",
    input: "GitHub PR opened/synchronized, Jira issue created/transitioned",
    process: "FastAPI gateway validates cryptographic HMAC-SHA256 signature, enforces X-Workspace-Id isolation, and dispatches a background task to Celery.",
    output: "Instant HTTP 200 OK ACK (< 30ms) to caller; queued Celery task in Redis.",
    techStack: ["FastAPI 3.11", "Redis Broker", "HMAC-SHA256", "Clerk RBAC"],
    latencyMetric: "< 30ms Instant Response",
    sourceModule: "backend/app/modules/github/routes/webhooks.py:42",
  },
  {
    id: "ast_parsing",
    stageNumber: 2,
    badge: "Phase 02 // Syntax",
    badgeColor: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    title: "AST Parsing & Directed Call Graphing",
    shortDesc: "Extracts complete functions, classes, and call hierarchies across 6 programming languages.",
    icon: FileCode2,
    iconColor: "text-purple-400",
    borderColor: "border-purple-500/50 hover:border-purple-400",
    glowColor: "shadow-purple-500/20",
    input: "Repository source code files (Python, TS/JS, Go, Rust, Java, C/C++)",
    process: "Tree-sitter native grammar parsers extract intact code units (classes, methods, parameters) and map caller-to-callee directed edges.",
    output: "Populated code_dependencies graph table and structured AST code chunks.",
    techStack: ["Tree-sitter Grammars", "PostgreSQL Directed Edges", "Celery Workers"],
    latencyMetric: "100,000 AST nodes / min",
    sourceModule: "backend/app/workers/repo_index.py:90",
  },
  {
    id: "hybrid_rrf",
    stageNumber: 3,
    badge: "Phase 03 // Search",
    badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    title: "Tri-Signal Hybrid Search (RRF k=60)",
    shortDesc: "Matches requirements to code using vector embeddings, full-text keywords, and AST symbols.",
    icon: Sparkles,
    iconColor: "text-emerald-400",
    borderColor: "border-emerald-500/50 hover:border-emerald-400",
    glowColor: "shadow-emerald-500/20",
    input: "Product requirement description or ticket acceptance criteria",
    process: "Queries 3 independent signals in parallel: Gemini 2.0 dense vector cosine, PostgreSQL tsvector keyword match, and exact AST symbol matches. Fuses rankings using Reciprocal Rank Fusion at k=60.",
    output: "Top candidate code units ranked with precision without second-stage LLM latency.",
    techStack: ["Google Gemini 2.0 (384d)", "pgvector HNSW", "tsvector BM25", "RRF Fusion"],
    latencyMetric: "< 15ms Sub-Second Search",
    sourceModule: "backend/app/modules/retrieval/services/semantic.py:16",
  },
  {
    id: "blast_radius",
    stageNumber: 4,
    badge: "Phase 04 // Graph Walk",
    badgeColor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    title: "2-Hop Blast Radius Traversal",
    shortDesc: "Traverses upstream callers to predict downstream breaking changes before code is merged.",
    icon: Network,
    iconColor: "text-amber-400",
    borderColor: "border-amber-500/50 hover:border-amber-400",
    glowColor: "shadow-amber-500/20",
    input: "PR modified file diffs and affected symbol names",
    process: "Recursive graph query over code_dependencies: Hop 1 discovers direct callers; Hop 2 discovers indirect transitive callers. Calculates overall risk severity.",
    output: "Exact list of all impacted downstream functions and risk rating (High, Medium, Low).",
    techStack: ["Recursive SQL CTEs", "code_dependencies Graph", "Transitive Caller Traversal"],
    latencyMetric: "2-Hop Traversal in < 25ms",
    sourceModule: "backend/app/modules/analysis/services/graph.py:64",
  },
  {
    id: "delivery",
    stageNumber: 5,
    badge: "Phase 05 // Delivery",
    badgeColor: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    title: "Autonomous Review & Jira Auto-Sync",
    shortDesc: "Generates structured reviews on GitHub PRs and executes 1-click status transitions in Jira.",
    icon: ShieldCheck,
    iconColor: "text-rose-400",
    borderColor: "border-rose-500/50 hover:border-rose-400",
    glowColor: "shadow-rose-500/20",
    input: "PR diff chunks + linked Jira specs + 2-hop blast radius callers",
    process: "LiteLLM routes prompt to Gemini 2.0/OpenAI with strict Pydantic schemas. Posts inline comments on GitHub PR and publishes ADF impact summary to Jira.",
    output: "Automated GitHub review comments, Check-run green/red status, and 1-click Jira transitions.",
    techStack: ["LiteLLM Routing", "Strict Pydantic JSON", "GitHub REST API", "Jira ADF REST v3"],
    latencyMetric: "Instant PR & Jira Sync",
    sourceModule: "backend/app/workers/pr_review.py:475",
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
    id: "full-pipeline",
    label: "1. End-to-End Pipeline",
    badge: "5 Phases",
    focus: ["ingestion", "ast_parsing", "hybrid_rrf", "blast_radius", "delivery"],
    note: "Complete asynchronous lifecycle from inbound webhook ACK through AST parsing, hybrid search, 2-hop graph walk, and AI review publishing.",
  },
  {
    id: "ast-graph",
    label: "2. AST Graph & Blast Radius",
    badge: "Syntax Core",
    focus: ["ast_parsing", "hybrid_rrf", "blast_radius"],
    note: "Deep-dive into multi-language Tree-sitter CST parsing, breadcrumb chunking, and 2-hop recursive SQL call graph traversal.",
  },
  {
    id: "ci-delivery",
    label: "3. CI Correlation & AI Delivery",
    badge: "Multi-Channel",
    focus: ["blast_radius", "delivery"],
    note: "Examines token overlap correlation between failing GitHub Actions check-runs, predicted blast radius, and automated PR findings.",
  },
];

export function WorkingWorkflowVisual() {
  const [activeViewId, setActiveViewId] = useState<string>("full-pipeline");
  const [selectedStageId, setSelectedStageId] = useState<string>("ast_parsing");

  const currentView = WORKFLOW_VIEWS.find((v) => v.id === activeViewId) || WORKFLOW_VIEWS[0];
  const selectedStage = STAGES.find((s) => s.id === selectedStageId) || STAGES[0];

  const isFocused = (id: string) => currentView.focus.includes(id);

  return (
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Workflow className="w-4 h-4 text-sky-400" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              LOW-LEVEL CODE INTELLIGENCE PIPELINE
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            WORKFLOW v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Deterministic Execution
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Sub-15ms Fusion
          </span>
        </div>
      </div>

      {/* Chapter / Views Selector Strip */}
      <div className="px-5 py-3 bg-[#0B132B]/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {WORKFLOW_VIEWS.map((view) => {
            const isActive = view.id === activeViewId;
            return (
              <button
                key={view.id}
                onClick={() => setActiveViewId(view.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all flex items-center gap-2 ${
                  isActive
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/50 shadow-sm shadow-sky-500/20"
                    : "bg-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/10 border border-transparent"
                }`}
              >
                <span>{view.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-sky-400/20 text-sky-200" : "bg-black/30 text-slate-500"}`}>
                  {view.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>Click stage to inspect contract</span>
        </div>
      </div>

      {/* Active Chapter Note Banner */}
      <div className="px-5 py-2.5 bg-sky-950/30 border-b border-sky-500/20 flex items-center gap-2.5 text-xs text-sky-200 font-sans">
        <span className="font-mono font-bold text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
          Active View
        </span>
        <p className="line-clamp-1">{currentView.note}</p>
      </div>

      {/* Main Pipeline Canvas */}
      <div className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px]">
        
        {/* Horizontal Pipeline Steps */}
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
                    ? `bg-white/10 ${stage.borderColor} ring-2 ring-sky-400 shadow-lg ${stage.glowColor} scale-[1.02] z-20`
                    : focused
                      ? `bg-white/5 ${stage.borderColor} hover:bg-white/8 opacity-100 z-10`
                      : "bg-white/[0.02] border-white/10 opacity-35 hover:opacity-70 grayscale-[60%] hover:grayscale-0"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${stage.badgeColor}`}>
                    Step 0{stage.stageNumber}
                  </span>
                  <IconComponent className={`w-3.5 h-3.5 ${stage.iconColor}`} />
                </div>

                <h4 className="font-serif font-bold text-xs text-white group-hover:text-sky-300 transition-colors leading-snug">
                  {stage.title}
                </h4>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                  {stage.shortDesc}
                </p>

                <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="text-amber-300">{stage.latencyMetric}</span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Archify Stage Inspector Panel */}
      <div className="p-6 bg-[#090F1E] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6">
        <div className="space-y-4 max-w-3xl flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${selectedStage.badgeColor}`}>
              {selectedStage.badge}
            </span>
            <h3 className="text-base sm:text-lg font-serif font-bold text-white flex items-center gap-2">
              <span>{selectedStage.title}</span>
            </h3>
            <span className="text-[11px] font-mono bg-black/50 px-2 py-0.5 rounded text-amber-300 border border-white/10">
              {selectedStage.latencyMetric}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase text-sky-400 block">Input Artifact</span>
              <p className="text-slate-300 leading-relaxed font-sans">{selectedStage.input}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase text-emerald-400 block">Output Artifact</span>
              <p className="text-slate-300 leading-relaxed font-sans">{selectedStage.output}</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
            <span className="text-[10px] font-mono font-bold uppercase text-amber-400 block">Execution Mechanics (Under the Hood)</span>
            <p className="text-slate-300 leading-relaxed font-sans">{selectedStage.process}</p>
          </div>
        </div>

        {/* Tech Stack & Code Module */}
        <div className="lg:w-72 shrink-0 space-y-3 bg-black/40 p-4 rounded-xl border border-white/10 text-xs font-mono">
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
            Implementation Reference
          </span>

          <div className="space-y-1">
            <span className="text-[10px] text-sky-400 block">Source File:</span>
            <code className="text-[11px] text-slate-300 block truncate bg-white/5 p-1.5 rounded border border-white/10">
              {selectedStage.sourceModule}
            </code>
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="text-[10px] text-emerald-400 block">Technology Stack:</span>
            <div className="flex flex-wrap gap-1">
              {selectedStage.techStack.map((tech) => (
                <span key={tech} className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px]">
                  {tech}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <button
              onClick={() => {
                const prevIdx = selectedStage.stageNumber > 1 ? selectedStage.stageNumber - 2 : STAGES.length - 1;
                setSelectedStageId(STAGES[prevIdx].id);
              }}
              className="text-slate-400 hover:text-white transition-colors"
            >
              &larr; Prev Stage
            </button>
            <button
              onClick={() => {
                const nextIdx = selectedStage.stageNumber < STAGES.length ? selectedStage.stageNumber : 0;
                setSelectedStageId(STAGES[nextIdx].id);
              }}
              className="text-sky-400 hover:text-sky-300 font-bold transition-colors"
            >
              Next Stage &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
