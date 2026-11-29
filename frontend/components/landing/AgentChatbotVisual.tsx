"use client";

import React, { useState } from "react";
import {
  Bot,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  FileCode2,
  Radio,
  Check,
  X,
  Workflow,
  Activity,
  Layers,
  Maximize2,
  Columns,
  Terminal,
} from "lucide-react";

type ScenarioId = "verify" | "mention" | "hitl";
type ViewMode = "split" | "diagram" | "trace";

interface Scenario {
  id: ScenarioId;
  label: string;
  badge: string;
  activeNode: "verify_implementation" | "code_explorer" | "hitl_pre_review" | "pr_drafter";
  userPrompt: React.ReactNode;
  tools: { name: string; latency: string }[];
  responseTitle: string;
  summary: string;
  codeFile: string;
  codeLines: string[];
  approvalRequired?: boolean;
}

const SCENARIOS: Record<ScenarioId, Scenario> = {
  verify: {
    id: "verify",
    label: "Verify Implementation",
    badge: "2-Hop AST Audit",
    activeNode: "verify_implementation",
    userPrompt: (
      <>
        Verify{" "}
        <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-white/10 text-white font-mono text-xs border border-white/20">
          @req:SAM1-4
        </span>{" "}
        against{" "}
        <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-white/10 text-white font-mono text-xs border border-white/20">
          @pr:#142
        </span>{" "}
        and check 2-hop callers.
      </>
    ),
    tools: [
      { name: "fetch_github_pr_diff(#142)", latency: "48ms" },
      { name: "search_codebase_rrf(k=60)", latency: "11ms" },
      { name: "trace_2hop_callers(guard.py)", latency: "19ms" },
    ],
    responseTitle: "Implementation Verification: 1 Transitive Gap",
    summary:
      "Refresh token rotation updates users.session_version, while 2-hop caller AuthMiddleware.dispatch still reads cached Redis session TTLs.",
    codeFile: "backend/app/modules/auth/guard.py",
    codeLines: [
      "+ await session_store.revoke_all(user_id)",
      "! missing: cache.invalidate_user(user_id) # 2-hop caller impact",
    ],
  },
  mention: {
    id: "mention",
    label: "@Mention Scoping",
    badge: "Live Autocomplete",
    activeNode: "code_explorer",
    userPrompt: (
      <>
        Trace webhook signature verification in{" "}
        <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-white/10 text-white font-mono text-xs border border-white/20">
          @repo:enterprise/core
        </span>
      </>
    ),
    tools: [
      { name: "resolve_tagged_repo(enterprise/core)", latency: "6ms" },
      { name: "ast_symbol_lookup(verify_jira_webhook)", latency: "9ms" },
    ],
    responseTitle: "Starting Points Resolved (3 AST Symbols)",
    summary:
      "Webhook signatures validate HMAC-SHA256 digests with constant-time comparison before resolving the scoped tenant row.",
    codeFile: "backend/app/modules/jira/routes/jira.py",
    codeLines: [
      "verify_jira_webhook_signature(body, sig_header, secret)",
      "return await handle_jira_webhook(db, payload, secret)",
    ],
  },
  hitl: {
    id: "hitl",
    label: "HITL Approval Gate",
    badge: "Human-in-the-Loop",
    activeNode: "hitl_pre_review",
    userPrompt: (
      <>
        Audit test coverage gaps in{" "}
        <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-white/10 text-white font-mono text-xs border border-white/20">
          @repo:TraceIQ/backend
        </span>{" "}
        and prepare a PR draft.
      </>
    ),
    tools: [
      { name: "audit_missing_tests(python, ts)", latency: "22ms" },
      { name: "check_existing_pr_reviews()", latency: "8ms" },
    ],
    responseTitle: "Pre-Review Audit Complete — Checkpoint Paused",
    summary:
      "Found 2 missing edge-case tests for OAuth refresh token lock contention. LangGraph checkpoint paused cleanly awaiting confirmation before drafting.",
    codeFile: "backend/tests/jira/test_jira_oauth.py",
    codeLines: [
      "def test_rotating_refresh_token_single_flight_concurrency():",
      "    # Verifies Redis NX lock prevents duplicate Atlassian rotation",
    ],
    approvalRequired: true,
  },
};

export function AgentChatbotVisual() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("verify");
  const [approvalState, setApprovalState] = useState<"pending" | "approved" | "rejected">("pending");
  const [viewMode, setViewMode] = useState<ViewMode>("split");

  const scenario = SCENARIOS[scenarioId];

  const handleSelectScenario = (id: ScenarioId) => {
    setScenarioId(id);
    setApprovalState("pending");
  };

  const activeGraphNode =
    scenarioId === "hitl" && approvalState === "approved"
      ? "pr_drafter"
      : scenario.activeNode;

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 shadow-2xl overflow-hidden font-sans">
      
      {/* Top App Frame Header */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        
        {/* Brand & Window Dots */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/40" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/60" />
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
            <Bot className="w-3.5 h-3.5 text-white" />
            <span className="font-semibold text-white">TraceIQ Coding Agent</span>
            <span className="text-slate-500">//</span>
            <span className="text-slate-400">LangGraph Stateful Orchestration</span>
          </div>
        </div>

        {/* View Mode Controls + Scenario Switcher */}
        <div className="flex items-center gap-3">
          
          {/* Scenario Tabs */}
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
            {(Object.keys(SCENARIOS) as ScenarioId[]).map((key) => {
              const item = SCENARIOS[key];
              const isSelected = scenarioId === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectScenario(key)}
                  className={`px-2.5 py-1 rounded text-xs font-mono transition-all cursor-pointer ${
                    isSelected
                      ? "bg-white text-black font-bold shadow-xs"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* View Mode Buttons */}
          <div className="hidden sm:flex items-center gap-1 border-l border-white/10 pl-3">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              title="Split View"
              className={`p-1.5 rounded transition-all cursor-pointer ${
                viewMode === "split" ? "bg-white/15 text-white" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("diagram")}
              title="Diagram Only"
              className={`p-1.5 rounded transition-all cursor-pointer ${
                viewMode === "diagram" ? "bg-white/15 text-white" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("trace")}
              title="Execution Trace Only"
              className={`p-1.5 rounded transition-all cursor-pointer ${
                viewMode === "trace" ? "bg-white/15 text-white" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Body */}
      <div className={`grid grid-cols-1 ${viewMode === "split" ? "lg:grid-cols-12" : ""}`}>
        
        {/* LEFT PANEL: Execution Trace (shown in 'split' or 'trace') */}
        {(viewMode === "split" || viewMode === "trace") && (
          <div className={`${viewMode === "split" ? "lg:col-span-5" : "w-full max-w-4xl mx-auto"} p-5 sm:p-6 space-y-4 border-b lg:border-b-0 ${viewMode === "split" ? "lg:border-r border-white/10" : ""} bg-[#090D14]`}>
            
            {/* Session Header Strip */}
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 pb-2 border-b border-white/10">
              <span className="flex items-center gap-2 text-white font-medium truncate">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
                Session: Auth Token Rotation
              </span>
              <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px] shrink-0">
                {scenario.badge}
              </span>
            </div>

            {/* User Request Bubble */}
            <div className="p-3.5 rounded-xl bg-[#0E1420] border border-white/10 text-xs sm:text-sm text-white leading-relaxed">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-1 font-semibold">User Prompt</span>
              {scenario.userPrompt}
            </div>

            {/* Invoked Tools Strip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <span className="flex items-center gap-1.5 text-white">
                  <Radio className="w-3 h-3 text-white" />
                  SSE Tool Stream
                </span>
                <span>Gemini ↗ Groq</span>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {scenario.tools.map((tool) => (
                  <span
                    key={tool.name}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0E1420] border border-white/10 text-slate-300"
                  >
                    <CheckCircle2 className="w-3 h-3 text-white shrink-0" />
                    <span>{tool.name}</span>
                    <span className="text-white font-semibold">{tool.latency}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Finding & Diff Snippet */}
            <div className="p-4 rounded-xl bg-[#0E1420] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                  <span className="font-semibold text-xs sm:text-sm text-white">
                    {scenario.responseTitle}
                  </span>
                </div>
                <span className="font-mono text-[9px] text-slate-400 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded">
                  AST Match
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed font-sans">
                {scenario.summary}
              </p>

              {/* Code Snippet */}
              <div className="rounded-lg bg-black/50 border border-white/10 overflow-hidden font-mono text-[11px]">
                <div className="px-3 py-1 bg-white/[0.03] border-b border-white/10 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="flex items-center gap-1.5 text-slate-300 truncate">
                    <FileCode2 className="w-3 h-3 text-slate-400" />
                    {scenario.codeFile}
                  </span>
                  <span className="shrink-0">Unified Diff</span>
                </div>
                <div className="p-2.5 space-y-1 overflow-x-auto">
                  {scenario.codeLines.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.startsWith("+")
                          ? "text-white font-semibold"
                          : line.startsWith("!")
                            ? "text-slate-300"
                            : "text-slate-400"
                      }
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </div>

              {/* HITL Checkpoint Controls */}
              {scenario.approvalRequired && (
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-white shrink-0" />
                    <span className="text-slate-300 font-medium text-[11px]">
                      {approvalState === "pending" && "Gate Checkpoint: Generate PR Draft?"}
                      {approvalState === "approved" && "Checkpoint Approved — Graph Resumed"}
                      {approvalState === "rejected" && "Checkpoint Halted"}
                    </span>
                  </div>
                  {approvalState === "pending" && (
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                      <button
                        type="button"
                        onClick={() => setApprovalState("approved")}
                        className="px-2.5 py-1 rounded bg-white text-black font-bold hover:bg-slate-200 cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setApprovalState("rejected")}
                        className="px-2.5 py-1 rounded bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                      >
                        Hold
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* RIGHT PANEL: Spacious, Clean LangGraph Diagram (shown in 'split' or 'diagram') */}
        {(viewMode === "split" || viewMode === "diagram") && (
          <div className={`${viewMode === "split" ? "lg:col-span-7" : "w-full max-w-4xl mx-auto"} p-5 sm:p-6 bg-[#0B0F19] flex flex-col justify-between gap-5 relative bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:24px_24px]`}>
            
            <div>
              {/* Diagram Header */}
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-white" />
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                    LangGraph Orchestration Flow
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
                  Click any node to trace flow
                </span>
              </div>

              {/* Clean, Spacious SVG State Machine Diagram */}
              <div className="p-4 rounded-xl bg-[#080C14] border border-white/10 shadow-inner overflow-hidden">
                <svg
                  viewBox="0 0 460 320"
                  className="w-full h-auto select-none"
                  role="img"
                  aria-label="TraceIQ LangGraph state machine topology"
                >
                  <defs>
                    <marker
                      id="lg-arrow-active"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFFFFF" />
                    </marker>
                    <marker
                      id="lg-arrow-muted"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#475569" />
                    </marker>
                  </defs>

                  {/* Connecting Dotted Wireframe Paths */}
                  {/* 1. Supervisor to Code Explorer */}
                  <path
                    d="M 195 58 C 195 85, 80 85, 80 110"
                    fill="none"
                    stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                    strokeWidth={activeGraphNode === "code_explorer" ? "2" : "1.25"}
                    strokeDasharray="4 4"
                    markerEnd={activeGraphNode === "code_explorer" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                    className="transition-all duration-200"
                  />

                  {/* 2. Supervisor to Verify Impl */}
                  <path
                    d="M 230 58 L 230 110"
                    fill="none"
                    stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                    strokeWidth={activeGraphNode === "verify_implementation" ? "2" : "1.25"}
                    strokeDasharray="4 4"
                    markerEnd={activeGraphNode === "verify_implementation" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                    className="transition-all duration-200"
                  />

                  {/* 3. Supervisor to Pre-Review */}
                  <path
                    d="M 265 58 C 265 85, 380 85, 380 110"
                    fill="none"
                    stroke={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "#FFFFFF"
                        : "rgba(255,255,255,0.18)"
                    }
                    strokeWidth={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "2"
                        : "1.25"
                    }
                    strokeDasharray="4 4"
                    markerEnd={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "url(#lg-arrow-active)"
                        : "url(#lg-arrow-muted)"
                    }
                    className="transition-all duration-200"
                  />

                  {/* 4. Code Explorer to HITL Checkpoint */}
                  <path
                    d="M 80 158 C 80 185, 190 185, 190 205"
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="1.25"
                    strokeDasharray="4 4"
                    markerEnd="url(#lg-arrow-muted)"
                  />

                  {/* 5. Verify Impl to HITL Checkpoint */}
                  <path
                    d="M 230 158 L 230 205"
                    fill="none"
                    stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                    strokeWidth={activeGraphNode === "verify_implementation" ? "2" : "1.25"}
                    strokeDasharray="4 4"
                    markerEnd={activeGraphNode === "verify_implementation" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                  />

                  {/* 6. Pre-Review to HITL Checkpoint */}
                  <path
                    d="M 380 158 C 380 185, 270 185, 270 205"
                    fill="none"
                    stroke={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "#FFFFFF"
                        : "rgba(255,255,255,0.18)"
                    }
                    strokeWidth={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "2"
                        : "1.25"
                    }
                    strokeDasharray="4 4"
                    markerEnd={
                      activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                        ? "url(#lg-arrow-active)"
                        : "url(#lg-arrow-muted)"
                    }
                  />

                  {/* 7. HITL Gate to PR Drafter */}
                  <path
                    d="M 230 251 L 230 275"
                    fill="none"
                    stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                    strokeWidth={activeGraphNode === "pr_drafter" ? "2" : "1.25"}
                    strokeDasharray="4 4"
                    markerEnd={activeGraphNode === "pr_drafter" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                  />

                  {/* NODE 1: Supervisor Router (Top) */}
                  <g
                    transform="translate(145, 16)"
                    onClick={() => handleSelectScenario("verify")}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="170"
                      height="42"
                      rx="8"
                      fill="#111726"
                      stroke="#FFFFFF"
                      strokeWidth="1.25"
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="85" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                      Supervisor Router
                    </text>
                    <text x="85" y="33" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                      Intent &amp; @Mention Resolver
                    </text>
                  </g>

                  {/* NODE 2: Code Explorer */}
                  <g
                    transform="translate(20, 110)"
                    onClick={() => handleSelectScenario("mention")}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="120"
                      height="48"
                      rx="8"
                      fill={activeGraphNode === "code_explorer" ? "#161E2E" : "#0E1420"}
                      stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                      strokeWidth={activeGraphNode === "code_explorer" ? "1.75" : "1"}
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="60" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                      Code Explorer
                    </text>
                    <text x="60" y="37" textAnchor="middle" fill={activeGraphNode === "code_explorer" ? "#E2E8F0" : "#94A3B8"} fontSize="8.5" fontFamily="monospace">
                      Hybrid RRF Search
                    </text>
                  </g>

                  {/* NODE 3: Verify Implementation */}
                  <g
                    transform="translate(170, 110)"
                    onClick={() => handleSelectScenario("verify")}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="120"
                      height="48"
                      rx="8"
                      fill={activeGraphNode === "verify_implementation" ? "#161E2E" : "#0E1420"}
                      stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                      strokeWidth={activeGraphNode === "verify_implementation" ? "1.75" : "1"}
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="60" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                      Verify Impl
                    </text>
                    <text x="60" y="37" textAnchor="middle" fill={activeGraphNode === "verify_implementation" ? "#E2E8F0" : "#94A3B8"} fontSize="8.5" fontFamily="monospace">
                      PR Diff &amp; 2-Hop AST
                    </text>
                  </g>

                  {/* NODE 4: Pre-Review Audit */}
                  <g
                    transform="translate(320, 110)"
                    onClick={() => handleSelectScenario("hitl")}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="120"
                      height="48"
                      rx="8"
                      fill={activeGraphNode === "hitl_pre_review" ? "#161E2E" : "#0E1420"}
                      stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                      strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="60" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                      Pre-Review
                    </text>
                    <text x="60" y="37" textAnchor="middle" fill={activeGraphNode === "hitl_pre_review" ? "#E2E8F0" : "#94A3B8"} fontSize="8.5" fontFamily="monospace">
                      Test Gap Audit
                    </text>
                  </g>

                  {/* NODE 5: HITL Approval Gate */}
                  <g
                    transform="translate(140, 205)"
                    onClick={() => handleSelectScenario("hitl")}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="180"
                      height="46"
                      rx="8"
                      fill={activeGraphNode === "hitl_pre_review" ? "#1A1726" : "#0E1420"}
                      stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                      strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="90" y="22" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                      HITL Approval Gate
                    </text>
                    <text x="90" y="35" textAnchor="middle" fill={activeGraphNode === "hitl_pre_review" ? "#E2E8F0" : "#94A3B8"} fontSize="8.5" fontFamily="monospace">
                      Pause / Resume Checkpoint
                    </text>
                  </g>

                  {/* NODE 6: PR Drafter & Export */}
                  <g
                    transform="translate(150, 275)"
                    onClick={() => {
                      handleSelectScenario("hitl");
                      setApprovalState("approved");
                    }}
                    className="cursor-pointer group"
                  >
                    <rect
                      width="160"
                      height="38"
                      rx="8"
                      fill={activeGraphNode === "pr_drafter" ? "#161E2E" : "#0E1420"}
                      stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                      strokeWidth={activeGraphNode === "pr_drafter" ? "1.75" : "1"}
                      className="group-hover:stroke-white transition-all"
                    />
                    <text x="80" y="22" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                      PR Drafter &amp; Delivery
                    </text>
                  </g>
                </svg>
              </div>
            </div>

            {/* Clean Telemetry Strip (Minimal 1-Row Status) */}
            <div className="px-4 py-2.5 rounded-xl bg-[#080C14] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2 text-slate-300">
                <Activity className="w-3.5 h-3.5 text-white" />
                <span className="text-white font-semibold">AI Cluster:</span>
                <span className="text-slate-400">Gemini (420ms Primary) • Groq (310ms LPU) • OpenCode (480ms Failover)</span>
              </div>
              <span className="text-[10px] text-slate-400 font-semibold bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Healthy
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
