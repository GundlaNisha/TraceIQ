"use client";

import React, { useState } from "react";
import {
  Bot,
  Send,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  FileCode2,
  AtSign,
  Radio,
  Check,
  X,
  Cpu,
  Workflow,
  Activity,
  Layers,
} from "lucide-react";

type ScenarioId = "verify" | "mention" | "hitl";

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
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-white font-mono text-[11px] border border-white/20">
          @req:SAM1-4
        </span>{" "}
        against{" "}
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-white font-mono text-[11px] border border-white/20">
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
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-white font-mono text-[11px] border border-white/20">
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
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-white font-mono text-[11px] border border-white/20">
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
      <div className="px-4 sm:px-6 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/40" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/60" />
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
            <Bot className="w-3.5 h-3.5 text-white" />
            <span className="font-semibold text-white">TraceIQ AI Coding Agent</span>
            <span className="hidden sm:inline text-slate-500">//</span>
            <span className="hidden sm:inline text-slate-400">
              LangGraph Stateful Orchestration
            </span>
          </div>
        </div>

        {/* Interactive Scenario Tabs */}
        <div className="flex items-center gap-1.5">
          {(Object.keys(SCENARIOS) as ScenarioId[]).map((key) => {
            const item = SCENARIOS[key];
            const isSelected = scenarioId === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectScenario(key)}
                className={`px-3 py-1 rounded text-xs font-mono transition-all cursor-pointer ${
                  isSelected
                    ? "bg-white text-black font-bold shadow-sm"
                    : "bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-transparent"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Body: Left Chat Workspace (Span 6) & Right Revamped LangGraph Diagram (Span 6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        
        {/* LEFT COLUMN: Chat Workspace (Span 6) */}
        <div className="lg:col-span-6 p-4 sm:p-6 space-y-4 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#090D14]">
          
          {/* Session Meta Header */}
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-3 border-b border-white/10">
            <span className="flex items-center gap-2 text-white font-semibold truncate">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
              Session: Core Auth Token Rotation
            </span>
            <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 shrink-0">
              {scenario.badge}
            </span>
          </div>

          {/* User Prompt Bubble */}
          <div className="flex justify-end">
            <div className="max-w-[92%] rounded-xl rounded-tr-sm bg-[#161E2E] border border-white/15 px-4 py-3 text-xs sm:text-sm text-white leading-relaxed shadow-sm">
              {scenario.userPrompt}
            </div>
          </div>

          {/* Live Tool Invocation Stream */}
          <div className="rounded-xl bg-[#0E1420] border border-white/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-white font-semibold">
                <Radio className="w-3 h-3 text-white animate-pulse" />
                SSE Tool Invocation Stream
              </span>
              <span className="text-slate-400">MultiProviderRouter: Gemini ↗ Groq</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {scenario.tools.map((tool) => (
                <span
                  key={tool.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/40 border border-white/10 font-mono text-[10px] text-slate-200"
                >
                  <CheckCircle2 className="w-3 h-3 text-white shrink-0" />
                  <span>{tool.name}</span>
                  <span className="text-white font-semibold">{tool.latency}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Agent Structured Response Card */}
          <div className="rounded-xl bg-[#0E1420] border border-white/15 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-white/10 text-white flex items-center justify-center border border-white/20">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <span className="font-semibold text-sm text-white">
                  {scenario.responseTitle}
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-400 bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Grounded AST Context
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              {scenario.summary}
            </p>

            {/* Code Snippet Card */}
            <div className="rounded-lg bg-black/40 border border-white/10 overflow-hidden font-mono">
              <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/10 flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5 text-slate-200">
                  <FileCode2 className="w-3 h-3 text-slate-400" />
                  {scenario.codeFile}
                </span>
                <span>Unified Snippet</span>
              </div>
              <div className="p-3 text-[11px] space-y-1 overflow-x-auto">
                {scenario.codeLines.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.startsWith("+")
                        ? "text-white font-semibold"
                        : line.startsWith("!")
                          ? "text-slate-300 font-medium"
                          : "text-slate-400"
                    }
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive HITL Approval Gate */}
            {scenario.approvalRequired && (
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {approvalState === "pending" && "Human Approval Gate: Generate PR Draft?"}
                      {approvalState === "approved" && "Checkpoint Approved — PR Draft Generated"}
                      {approvalState === "rejected" && "Checkpoint Halted by Reviewer"}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {approvalState === "pending" &&
                        "LangGraph pauses execution until an engineer confirms."}
                      {approvalState === "approved" &&
                        "Resumed graph via Command(resume='approved') and created PRDraftCard."}
                      {approvalState === "rejected" &&
                        "Execution stopped cleanly without mutating repository drafts."}
                    </div>
                  </div>
                </div>
                {approvalState === "pending" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setApprovalState("approved")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-black font-mono text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalState("rejected")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-mono text-[11px] transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Hold
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Input Bar & Context Autocomplete */}
          <div className="pt-1 space-y-2">
            {scenarioId === "mention" && (
              <div className="rounded-xl bg-[#0E1420] border border-white/20 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase px-1">
                  <span className="flex items-center gap-1 text-white">
                    <AtSign className="w-3 h-3" /> Context Autocomplete
                  </span>
                  <span>Live DB Entities</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 font-mono text-[10px]">
                  <div className="px-2 py-1.5 rounded bg-white/10 border border-white/20 text-white font-medium truncate">
                    @repo:enterprise/core
                  </div>
                  <div className="px-2 py-1.5 rounded bg-white/[0.04] border border-white/10 text-slate-400 truncate">
                    @req:SAM1-4 Token Sync
                  </div>
                  <div className="px-2 py-1.5 rounded bg-white/[0.04] border border-white/10 text-slate-400 truncate">
                    @pr:#142 feat/auth-v2
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-[#0E1420] border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400 font-sans truncate">
                Ask about architecture, @repo, @req, or paste a PR diff...
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black font-mono text-[10px] font-bold shrink-0">
                <span>Send</span>
                <Send className="w-3 h-3 text-black" />
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: REVAMPED LANGGRAPH ORCHESTRATION TOPOLOGY (Span 6) */}
        <div className="lg:col-span-6 p-4 sm:p-6 bg-[#0D121D] flex flex-col justify-between gap-5 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px]">
          
          <div>
            {/* Header with Interactive Guide */}
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Workflow className="w-4 h-4 text-white" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                  LANGGRAPH STATE MACHINE TOPOLOGY
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white border border-white/15">
                Click node to switch flow
              </span>
            </div>

            {/* Revamped Spacious SVG State Machine Diagram */}
            <div className="rounded-xl bg-[#090D14] border border-white/10 p-3 shadow-inner overflow-hidden">
              <svg
                viewBox="0 0 520 350"
                className="w-full h-auto select-none"
                role="img"
                aria-label="TraceIQ LangGraph state machine topology"
              >
                <defs>
                  {/* Active and Muted Arrow Markers */}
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
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748B" />
                  </marker>
                </defs>

                {/* Flow Stage Watermark Lanes */}
                <text x="14" y="22" fill="rgba(255,255,255,0.2)" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                  STAGE 01 // ROUTING
                </text>
                <text x="14" y="98" fill="rgba(255,255,255,0.2)" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                  STAGE 02 // SUBGRAPHS
                </text>
                <text x="14" y="202" fill="rgba(255,255,255,0.2)" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                  STAGE 03 // CHECKPOINTS
                </text>

                {/* Dotted Wireframe Connecting Paths */}
                {/* 1. Supervisor to Code Explorer */}
                <path
                  d="M 210 56 C 210 78, 95 72, 95 106"
                  fill="none"
                  stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                  strokeWidth={activeGraphNode === "code_explorer" ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  markerEnd={activeGraphNode === "code_explorer" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                  className="transition-all duration-200"
                />

                {/* 2. Supervisor to Verify Impl */}
                <path
                  d="M 260 56 L 260 106"
                  fill="none"
                  stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                  strokeWidth={activeGraphNode === "verify_implementation" ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  markerEnd={activeGraphNode === "verify_implementation" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                  className="transition-all duration-200"
                />

                {/* 3. Supervisor to Pre-Review */}
                <path
                  d="M 310 56 C 310 78, 425 72, 425 106"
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
                  d="M 95 166 C 95 186, 210 180, 210 206"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.25"
                  strokeDasharray="4 4"
                  markerEnd="url(#lg-arrow-muted)"
                />

                {/* 5. Verify Impl to HITL Checkpoint */}
                <path
                  d="M 260 166 L 260 206"
                  fill="none"
                  stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                  strokeWidth={activeGraphNode === "verify_implementation" ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  markerEnd={activeGraphNode === "verify_implementation" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                />

                {/* 6. Pre-Review to HITL Checkpoint */}
                <path
                  d="M 425 166 C 425 186, 310 180, 310 206"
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
                  d="M 260 262 L 260 286"
                  fill="none"
                  stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                  strokeWidth={activeGraphNode === "pr_drafter" ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  markerEnd={activeGraphNode === "pr_drafter" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
                />

                {/* NODE 1: Supervisor Router (Root) */}
                <g
                  transform="translate(170, 10)"
                  onClick={() => handleSelectScenario("verify")}
                  className="cursor-pointer group"
                >
                  <rect
                    width="180"
                    height="46"
                    rx="8"
                    fill="#111726"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    className="group-hover:stroke-white transition-all"
                  />
                  <rect x="144" y="6" width="28" height="14" rx="3" fill="rgba(255,255,255,0.1)" />
                  <text x="158" y="16" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontFamily="monospace" fontWeight="bold">
                    ROOT
                  </text>
                  <text x="80" y="21" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    Supervisor Router
                  </text>
                  <text x="80" y="36" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Intent &amp; @Mention Resolver
                  </text>
                </g>

                {/* NODE 2: Code Explorer */}
                <g
                  transform="translate(20, 106)"
                  onClick={() => handleSelectScenario("mention")}
                  className="cursor-pointer group"
                >
                  <rect
                    width="150"
                    height="60"
                    rx="8"
                    fill={activeGraphNode === "code_explorer" ? "#161E2E" : "#0E1420"}
                    stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth={activeGraphNode === "code_explorer" ? "1.75" : "1"}
                    className="group-hover:stroke-white transition-all"
                  />
                  <text x="75" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    Code Explorer
                  </text>
                  <text x="75" y="39" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Hybrid RRF Search
                  </text>
                  <text x="75" y="51" textAnchor="middle" fill={activeGraphNode === "code_explorer" ? "#FFFFFF" : "#64748B"} fontSize="8.5" fontFamily="monospace">
                    {activeGraphNode === "code_explorer" ? "● ACTIVE SUBGRAPH" : "k=60 Search"}
                  </text>
                </g>

                {/* NODE 3: Verify Implementation */}
                <g
                  transform="translate(185, 106)"
                  onClick={() => handleSelectScenario("verify")}
                  className="cursor-pointer group"
                >
                  <rect
                    width="150"
                    height="60"
                    rx="8"
                    fill={activeGraphNode === "verify_implementation" ? "#161E2E" : "#0E1420"}
                    stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth={activeGraphNode === "verify_implementation" ? "1.75" : "1"}
                    className="group-hover:stroke-white transition-all"
                  />
                  <text x="75" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    Verify Impl
                  </text>
                  <text x="75" y="39" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Live PR Diff &amp; AST
                  </text>
                  <text x="75" y="51" textAnchor="middle" fill={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "#64748B"} fontSize="8.5" fontFamily="monospace">
                    {activeGraphNode === "verify_implementation" ? "● ACTIVE SUBGRAPH" : "2-Hop Audit"}
                  </text>
                </g>

                {/* NODE 4: Pre-Review Audit */}
                <g
                  transform="translate(350, 106)"
                  onClick={() => handleSelectScenario("hitl")}
                  className="cursor-pointer group"
                >
                  <rect
                    width="150"
                    height="60"
                    rx="8"
                    fill={activeGraphNode === "hitl_pre_review" ? "#161E2E" : "#0E1420"}
                    stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                    className="group-hover:stroke-white transition-all"
                  />
                  <text x="75" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    Pre-Review
                  </text>
                  <text x="75" y="39" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Test Gap Audit
                  </text>
                  <text x="75" y="51" textAnchor="middle" fill={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "#64748B"} fontSize="8.5" fontFamily="monospace">
                    {activeGraphNode === "hitl_pre_review" ? "● CHECKPOINT PAUSED" : "Coverage Audit"}
                  </text>
                </g>

                {/* NODE 5: HITL Approval Gate */}
                <g
                  transform="translate(155, 206)"
                  onClick={() => handleSelectScenario("hitl")}
                  className="cursor-pointer group"
                >
                  <rect
                    width="210"
                    height="56"
                    rx="8"
                    fill={activeGraphNode === "hitl_pre_review" ? "#1A1726" : "#0E1420"}
                    stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.18)"}
                    strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                    className="group-hover:stroke-white transition-all"
                  />
                  <text x="105" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    HITL Approval Gate
                  </text>
                  <text x="105" y="39" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Pause / Resume Checkpoint Gate
                  </text>
                  <text x="105" y="49" textAnchor="middle" fill={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "#64748B"} fontSize="8" fontFamily="monospace">
                    Single-Use Redis Mutex (300s TTL)
                  </text>
                </g>

                {/* NODE 6: PR Drafter & Delivery */}
                <g
                  transform="translate(155, 286)"
                  onClick={() => {
                    handleSelectScenario("hitl");
                    setApprovalState("approved");
                  }}
                  className="cursor-pointer group"
                >
                  <rect
                    width="210"
                    height="44"
                    rx="8"
                    fill={activeGraphNode === "pr_drafter" ? "#161E2E" : "#0E1420"}
                    stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth={activeGraphNode === "pr_drafter" ? "1.75" : "1"}
                    className="group-hover:stroke-white transition-all"
                  />
                  <text x="105" y="22" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    PR Drafter &amp; Delivery
                  </text>
                  <text x="105" y="35" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                    Check Run Annotation &amp; Inline Comments
                  </text>
                </g>
              </svg>
            </div>
          </div>

          {/* Integrated Multi-Provider Cluster Telemetry */}
          <div className="rounded-xl bg-[#090D14] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-slate-400" />
                Multi-Provider Failover Cluster
              </span>
              <span className="text-slate-400">/api/v1/health/ai</span>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10 space-y-0.5">
                <div className="text-white font-bold flex items-center justify-between">
                  <span>Gemini</span>
                  <span className="text-[9px] text-slate-400">420ms</span>
                </div>
                <div className="text-slate-400 text-[10px]">Primary Active</div>
                <div className="text-[9px] text-slate-500 truncate">gemini-3.5-flash-lite</div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10 space-y-0.5">
                <div className="text-white font-bold flex items-center justify-between">
                  <span>Groq</span>
                  <span className="text-[9px] text-slate-400">310ms</span>
                </div>
                <div className="text-slate-400 text-[10px]">Round-Robin</div>
                <div className="text-[9px] text-slate-500 truncate">llama-3.3-70b</div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10 space-y-0.5">
                <div className="text-white font-bold flex items-center justify-between">
                  <span>OpenCode</span>
                  <span className="text-[9px] text-slate-400">480ms</span>
                </div>
                <div className="text-slate-400 text-[10px]">Failover Pool</div>
                <div className="text-[9px] text-slate-500 truncate">qwen-coder</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
