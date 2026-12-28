"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { AgentChatbotVisual } from "@/components/landing/AgentChatbotVisual";
import { MultiProviderVisual } from "../architecture/MultiProviderVisual";

export function AiAgentDoc() {
  return (
    <article className="space-y-12 max-w-5xl text-[15px] leading-relaxed text-[#222222]">
      {/* Title & Introduction */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-3">
          Documentation // Autonomous AI Agent
        </div>
        <h1 id="agent-overview" className="text-3xl sm:text-5xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          Autonomous LangGraph AI Coding Agent
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#56688a] leading-relaxed">
          TraceIQ provides a codebase-aware agent built on LangGraph and Server-Sent Events (SSE). It resolves inline <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1.5 py-0.5 rounded text-xs">@mentions</code> against workspace entities, fetches GitHub pull request context, and routes requests to repository, requirement, analysis, or review tools. Choose whether the agent starts tasks directly or pauses for your approval.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      <section className="space-y-4">
        <h2 id="execution-modes" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Autonomous and Permission-Required Modes
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">Permission required</h3>
            <p className="text-xs text-[#56688a]">
              The agent presents the proposed task in an approval prompt and waits for you to approve or reject it before execution.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">Autonomous</h3>
            <p className="text-xs text-[#56688a]">
              The agent starts the requested task without a task-level approval prompt. Workspace authorization and tool safety checks still apply.
            </p>
          </div>
        </div>
        <p className="text-sm text-[#56688a]">
          Select the mode for the agent session. Add <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@repo</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@req</code>, or <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@pr</code> context when a request depends on a specific repository, requirement, or pull request.
        </p>
      </section>

      {/* Interactive Chatbot & Graph Visual */}
      <section className="space-y-4">
        <h2 id="interactive-agent-visual" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Interactive Agent Workspace &amp; Topology
        </h2>
        <p className="text-sm text-[#56688a]">
          Explore how inline <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@repo</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@req</code>, and <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 rounded text-xs">@pr</code> mentions route across TraceIQ&apos;s LangGraph nodes and checkpoint gates:
        </p>
        <AgentChatbotVisual />
      </section>

      {/* LangGraph State Machine */}
      <section className="space-y-4 pt-2">
        <h2 id="langgraph-workflow" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          LangGraph Nodes &amp; Human-in-the-Loop Gates
        </h2>
        <p>
          Defined in <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1.5 py-0.5 rounded text-xs">backend/app/modules/agent/graphs/workflow.py</code>, the agent graph starts every message at the <code className="font-[family-name:var(--landing-mono)] text-xs bg-slate-100 px-1">supervisor</code> router and selects an execution branch grounded strictly in real repository context:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">1. Code Explorer (code_explorer)</h3>
            <p className="text-xs text-[#56688a]">
              Runs hybrid RRF search and AST symbol lookup to pinpoint exact starting files and functions. Skips empty or missing indexes instead of inventing paths.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">2. Verify Implementation (verify_implementation)</h3>
            <p className="text-xs text-[#56688a]">
              Fetches live GitHub PR diffs via <code className="font-[family-name:var(--landing-mono)] text-[11px]">pr_fetch.py</code>, checks Jira acceptance criteria, and flags missing edge cases or untested callers.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">3. Pre-Review &amp; Test Audit (pre_review)</h3>
            <p className="text-xs text-[#56688a]">
              Audits missing unit tests across Python and TypeScript files while filtering non-code assets and comparing against existing PR review runs.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-1.5">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-[#081226]">4. HITL Gates &amp; PR Drafter</h3>
            <p className="text-xs text-[#56688a]">
              In permission-required mode, shows the proposed task and waits for the user&apos;s approval decision before continuing the workflow.
            </p>
          </div>
        </div>

        <DocsCallout type="note" title="Auto Repository Indexing & Dynamic Session Titles">
          When a newly bound repository lacks an AST index, the agent automatically dispatches repository indexing, generates a concise session title via <code className="font-[family-name:var(--landing-mono)]">title_generator.py</code>, and streams progress over Redis SSE.
        </DocsCallout>
      </section>

      <section className="space-y-4 pt-2">
        <h2 id="efficient-ai-processing" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Avoiding Repeated AI Work
        </h2>
        <ul className="space-y-2 text-sm text-[#333333]">
          <li>• Repository indexing hashes file contents and skips files that have not changed.</li>
          <li>• Structured AI results are cached briefly for identical, workspace-scoped requests. Cache entries include the selected provider settings and response schema.</li>
          <li>• Pull request reviews reuse available impact context instead of repeating the same analysis when possible.</li>
        </ul>
        <p className="text-xs text-[#56688a]">
          These optimizations reduce repeated work. They do not guarantee a fixed token count or provider cost for a request.
        </p>
      </section>

      {/* @Mentions & Live SSE Streaming */}
      <section className="space-y-4 pt-2">
        <h2 id="mentions-and-streaming" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Workspace Context Selectors, @Mentions &amp; Live SSE Streaming
        </h2>
        <p>
          The Agent workspace honors your active <strong>Personal</strong> or <strong>Team Workspace</strong> selection and provides top-bar <strong>Repo</strong>, <strong>Story</strong>, and <strong>PR</strong> selectors alongside inline <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">@</code> mentions (<code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">AgentMentionMenu</code>). Both live GitHub Pull Requests (<code className="font-[family-name:var(--landing-mono)] text-xs">GET /api/v1/github/pull-requests</code>) and TraceIQ PR reviews appear together for instant context tagging (<code className="font-[family-name:var(--landing-mono)] text-xs">@repo</code>, <code className="font-[family-name:var(--landing-mono)] text-xs">@req</code>, <code className="font-[family-name:var(--landing-mono)] text-xs">@pr</code>).
        </p>

        <DocsCodeBlock
          language="bash"
          filename="Stream Agent Events & Submit HITL Approval"
          code={`# 1. Subscribe to live status tokens & approval interrupts
curl -N -H "Authorization: Bearer $CLERK_TOKEN" \\
  "http://localhost:8000/api/v1/agent/sessions/$SESSION_ID/stream"

# 2. Resume a paused LangGraph HITL checkpoint
curl -X POST "http://localhost:8000/api/v1/agent/sessions/$SESSION_ID/approvals/$APPROVAL_ID" \\
  -H "Authorization: Bearer $CLERK_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"action": "approved", "user_feedback": "Proceed with PR draft"}'`}
        />
      </section>

      {/* Multi-Provider AI Router */}
      <section className="space-y-4 pt-2">
        <h2 id="multi-provider-router" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Multi-Provider AI Router &amp; Automatic Failover
        </h2>
        <p>
          Implemented in <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1.5 py-0.5 rounded text-xs">backend/app/ai/providers/multi_provider.py</code>, TraceIQ eliminates single-vendor API bottlenecks by rotating healthy providers round-robin across <strong>Google Gemini</strong>, <strong>NVIDIA Build (<code>z-ai/glm-5.3-flash</code>)</strong>, and <strong>Groq</strong> with automatic cooldown windows on rate limits or transient outages.
        </p>

        <MultiProviderVisual />

        <DocsCallout type="tip" title="Live Provider Telemetry Endpoint">
          Inspect live provider health, active model rotation, and cooldown counters anytime at <code className="font-[family-name:var(--landing-mono)]">GET /api/v1/health/ai</code> (requires Clerk bearer authentication).
        </DocsCallout>
      </section>
    </article>
  );
}
