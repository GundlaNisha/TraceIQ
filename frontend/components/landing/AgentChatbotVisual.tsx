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
    <div className="rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 shadow-2xl overflow-hidden font-sans">
      
      {/* Top Browser / App Frame Header */}
      <div className="px-4 sm:px-6 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/40" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/60" />
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
            <Bot className="w-3.5 h-3.5 text-white" />
            <span className="font-semibold text-white">TraceIQ AI Coding Agent</span>
            <span className="hidden sm:inline text-slate-500">//</span>
            <span className="hidden sm:inline text-slate-400">
              LangGraph Stateful Orchestrator
            </span>
          </div>
        </div>

        {/* Scenario Switcher Tabs */}
        <div className="flex items-center gap-1.5">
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

      {/* Main Split Body: Left Workspace, Right SVG LangGraph State Machine */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        
        {/* LEFT COLUMN: Chat Workspace (Span 7) */}
        <div className="lg:col-span-7 p-4 sm:p-6 space-y-4 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#090D14]">
          
          {/* Session Meta Bar */}
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-3 border-b border-white/10">
            <span className="flex items-center gap-2 text-white font-semibold truncate">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
              Session: Core Auth Token Rotation
            </span>
            <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 shrink-0">
              {scenario.badge}
            </span>
          </div>

          {/* User Prompt Bubble with @Mentions */}
          <div className="flex justify-end">
            <div className="max-w-[90%] rounded-xl rounded-tr-sm bg-[#161E2E] border border-white/15 px-4 py-3 text-xs sm:text-sm text-white leading-relaxed shadow-sm">
              {scenario.userPrompt}
            </div>
          </div>

          {/* Live Tool Execution Stream */}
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

          {/* Agent Structured Response */}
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

            {/* Code Diff Card */}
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
                          ? "text-slate-300"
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

        {/* RIGHT COLUMN: SVG LangGraph State Machine with Dotted Wireframe Connectors (Span 5) */}
        <div className="lg:col-span-5 p-4 sm:p-6 bg-[#0D121D] flex flex-col justify-between gap-5 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:20px_20px]">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-slate-400" />
                LangGraph Orchestration Topology
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
                Live State
              </span>
            </div>

            {/* Custom SVG State Diagram with Dotted Wireframes */}
            <svg
              viewBox="0 0 380 280"
              className="w-full h-auto rounded-xl bg-[#090D14] border border-white/10 p-2 shadow-inner"
              role="img"
              aria-label="TraceIQ LangGraph state machine connecting Supervisor, Code Explorer, Verify Implementation, Pre-Review, HITL Gate, and PR Drafter"
            >
              <defs>
                <marker
                  id="lg-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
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
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748B" />
                </marker>
              </defs>

              {/* Dotted Wireframe Edges */}
              <path
                d="M 190 52 L 85 96"
                stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.2)"}
                strokeWidth={activeGraphNode === "code_explorer" ? "2" : "1.25"}
                strokeDasharray="4 4"
                fill="none"
                markerEnd={activeGraphNode === "code_explorer" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
              />
              <path
                d="M 190 52 L 190 96"
                stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.2)"}
                strokeWidth={activeGraphNode === "verify_implementation" ? "2" : "1.25"}
                strokeDasharray="4 4"
                fill="none"
                markerEnd={activeGraphNode === "verify_implementation" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
              />
              <path
                d="M 190 52 L 295 96"
                stroke={
                  activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                    ? "#FFFFFF"
                    : "rgba(255,255,255,0.2)"
                }
                strokeWidth={
                  activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                    ? "2"
                    : "1.25"
                }
                strokeDasharray="4 4"
                fill="none"
                markerEnd={
                  activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                    ? "url(#lg-arrow-active)"
                    : "url(#lg-arrow-muted)"
                }
              />
              <path
                d="M 295 138 L 235 178"
                stroke={
                  activeGraphNode === "hitl_pre_review" || activeGraphNode === "pr_drafter"
                    ? "#FFFFFF"
                    : "rgba(255,255,255,0.2)"
                }
                strokeWidth="1.5"
                strokeDasharray="4 4"
                fill="none"
                markerEnd="url(#lg-arrow-muted)"
              />
              <path
                d="M 85 138 L 145 178"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1.25"
                strokeDasharray="4 4"
                fill="none"
                markerEnd="url(#lg-arrow-muted)"
              />
              <path
                d="M 190 218 L 190 236"
                stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.2)"}
                strokeWidth={activeGraphNode === "pr_drafter" ? "2" : "1.25"}
                strokeDasharray="4 4"
                fill="none"
                markerEnd={activeGraphNode === "pr_drafter" ? "url(#lg-arrow-active)" : "url(#lg-arrow-muted)"}
              />

              {/* Supervisor Node */}
              <g transform="translate(115, 14)">
                <rect width="150" height="38" rx="8" fill="#111726" stroke="#FFFFFF" strokeWidth="1.25" />
                <text x="75" y="18" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                  Supervisor Router
                </text>
                <text x="75" y="31" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                  Intent + @Mention Resolve
                </text>
              </g>

              {/* Code Explorer Node */}
              <g transform="translate(20, 98)">
                <rect
                  width="115"
                  height="40"
                  rx="8"
                  fill={activeGraphNode === "code_explorer" ? "#161E2E" : "#0E1420"}
                  stroke={activeGraphNode === "code_explorer" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                  strokeWidth={activeGraphNode === "code_explorer" ? "1.75" : "1"}
                />
                <text x="57.5" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="monospace">
                  Code Explorer
                </text>
                <text x="57.5" y="32" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                  Hybrid RRF Search
                </text>
              </g>

              {/* Verify Implementation Node */}
              <g transform="translate(142, 98)">
                <rect
                  width="102"
                  height="40"
                  rx="8"
                  fill={activeGraphNode === "verify_implementation" ? "#161E2E" : "#0E1420"}
                  stroke={activeGraphNode === "verify_implementation" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                  strokeWidth={activeGraphNode === "verify_implementation" ? "1.75" : "1"}
                />
                <text x="51" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="monospace">
                  Verify Impl
                </text>
                <text x="51" y="32" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                  Live GitHub PR Diff
                </text>
              </g>

              {/* Pre-Review Node */}
              <g transform="translate(252, 98)">
                <rect
                  width="108"
                  height="40"
                  rx="8"
                  fill={activeGraphNode === "hitl_pre_review" ? "#161E2E" : "#0E1420"}
                  stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                  strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                />
                <text x="54" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="monospace">
                  Pre-Review
                </text>
                <text x="54" y="32" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                  Test Gap Audit
                </text>
              </g>

              {/* HITL Checkpoint Node */}
              <g transform="translate(115, 178)">
                <rect
                  width="150"
                  height="40"
                  rx="8"
                  fill={activeGraphNode === "hitl_pre_review" ? "#161E2E" : "#0E1420"}
                  stroke={activeGraphNode === "hitl_pre_review" ? "#FFFFFF" : "rgba(255,255,255,0.2)"}
                  strokeWidth={activeGraphNode === "hitl_pre_review" ? "1.75" : "1"}
                />
                <text x="75" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="monospace">
                  HITL Approval Gate
                </text>
                <text x="75" y="32" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                  Pause / Resume Checkpoint
                </text>
              </g>

              {/* PR Drafter Node */}
              <g transform="translate(115, 236)">
                <rect
                  width="150"
                  height="34"
                  rx="8"
                  fill={activeGraphNode === "pr_drafter" ? "#161E2E" : "#0E1420"}
                  stroke={activeGraphNode === "pr_drafter" ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                  strokeWidth={activeGraphNode === "pr_drafter" ? "1.75" : "1"}
                />
                <text x="75" y="21" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="monospace">
                  PR Drafter &amp; Export
                </text>
              </g>
            </svg>
          </div>

          {/* Multi-Provider Failover Pool Status */}
          <div className="rounded-xl bg-[#090D14] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <span className="font-bold text-white">Multi-Provider Failover Pool</span>
              <span className="text-slate-400">/api/v1/health/ai</span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10">
                <div className="text-white font-bold">Gemini</div>
                <div className="text-slate-400 mt-0.5">Primary Active</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10">
                <div className="text-white font-bold">Groq</div>
                <div className="text-slate-400 mt-0.5">Round-Robin</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0E1420] border border-white/10">
                <div className="text-white font-bold">OpenCode</div>
                <div className="text-slate-400 mt-0.5">Instant Failover</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
