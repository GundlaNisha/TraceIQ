"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { WorkingWorkflowVisual } from "../architecture/WorkingWorkflowVisual";
import { 
  Globe, 
  Layers, 
  Workflow, 
  FileCode2, 
  Sparkles, 
  Network, 
  ShieldCheck, 
  GitPullRequest, 
  Kanban, 
  Database, 
  Zap, 
  CheckCircle2, 
  ArrowRight,
  Cpu,
  Clock,
  Radio,
  FileCheck,
  Activity
} from "lucide-react";

export function WorkingDoc() {
  return (
    <article className="space-y-12 w-full max-w-none text-[15px] leading-relaxed text-[#222222]">
      
      {/* Title & Introduction */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-3">
          Documentation // Application Working &amp; Lifecycle
        </div>
        <h1 id="working-overview" className="text-3xl sm:text-5xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          How TraceIQ Works
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#56688a] leading-relaxed">
          TraceIQ connects projects, shared source documents, Jira requirements, repository code graphs, and GitHub pull requests. It predicts code impact and checks pull requests against supplied requirements and general engineering risks.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Interactive Lifecycle Workflow */}
      <section className="space-y-4">
        <div>
          <h2 id="lifecycle-pipeline" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            End-to-End Execution Pipeline
          </h2>
          <p className="text-sm text-[#56688a] mt-1 font-sans">
            TraceIQ operates as a 5-stage asynchronous pipeline. Click through each stage below to inspect the trigger payload, internal engine processing, and deterministic output.
          </p>
        </div>

        {/* Interactive Step-by-Step Visual Component */}
        <WorkingWorkflowVisual />
      </section>

      {/* Stage 1: Ingestion & Asynchronous Decoupling */}
      <section className="space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 font-[family-name:var(--landing-mono)] font-bold text-xs">
            01
          </div>
          <h2 id="step-1-ingestion" className="text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            1. Ingestion &amp; Asynchronous Decoupling
          </h2>
        </div>

        <p>
          Whenever a developer opens or updates a pull request on GitHub, or a product manager creates or transitions an issue in Jira Cloud, an inbound webhook event hits TraceIQ&apos;s REST gateway.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-[family-name:var(--landing-mono)] font-bold text-blue-600 uppercase">
              <Globe className="w-4 h-4" />
              <span>Inbound Verification</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              TraceIQ validates the webhook authenticity using cryptographic <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-[11px]">HMAC-SHA256</code> signatures against your workspace secret. Invalid signatures are rejected with an immediate 401 Unauthorized.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-[family-name:var(--landing-mono)] font-bold text-emerald-600 uppercase">
              <Clock className="w-4 h-4" />
              <span>Sub-30ms Instant ACK</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
            TraceIQ acknowledges webhook requests and dispatches longer work through its configured job runner. The hosted Render free deployment runs jobs in the API process. Deployments with a separate worker can use Celery and Redis.
            </p>
          </div>
        </div>

        <DocsCodeBlock
          language="json"
          filename="Inbound Webhook and Job Lifecycle"
          code={`// 1. A GitHub webhook reaches the FastAPI gateway
POST /api/v1/github/webhook
Header: X-Hub-Signature-256: sha256=d57b44a...

// 2. The gateway verifies the signature and dispatches review work
{"status": "ok"}

// 3. The configured in-process runner or Celery worker processes the job`}
        />
      </section>

      {/* Stage 2: Whole-Repo AST Code Graphing */}
      <section className="space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700 font-[family-name:var(--landing-mono)] font-bold text-xs">
            02
          </div>
          <h2 id="step-2-ast-graph" className="text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            2. Whole-Repo AST Code Graphing
          </h2>
        </div>

        <p>
          Standard code search tools treat source code as plain text and split files using arbitrary line counts (e.g. 50 lines per chunk). This truncates functions in the middle and loses semantic context. TraceIQ uses native <strong>Tree-sitter grammars</strong> to parse code into an Abstract Syntax Tree (AST).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="text-xs font-[family-name:var(--landing-mono)] font-bold text-purple-700 mb-1">Semantic Code Units</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Functions, methods, and classes remain 100% intact with docstrings, parameters, type annotations, and return types preserved.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="text-xs font-[family-name:var(--landing-mono)] font-bold text-purple-700 mb-1">Hierarchical Breadcrumbs</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every chunk is tagged with its parent context: <code className="font-[family-name:var(--landing-mono)] text-[11px] bg-slate-100 px-1">Repo &gt; Module &gt; Class &gt; Method</code> for deterministic search accuracy.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)]">
            <div className="text-xs font-[family-name:var(--landing-mono)] font-bold text-purple-700 mb-1">Directed Call Graph</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Identifies function invocation sites and populates directed caller-callee edges in the persistent <code className="font-[family-name:var(--landing-mono)] text-[11px] bg-slate-100 px-1">code_dependencies</code> table.
            </p>
          </div>
        </div>

        <DocsCallout type="tip" title="Multi-Language Support">
          TraceIQ includes native Tree-sitter parsers for Python, TypeScript, JavaScript, Go, Rust, Java, and C/C++. The engine processes up to 100,000 AST nodes per minute with zero CPU lockup.
        </DocsCallout>
      </section>

      {/* Stage 3: Tri-Signal Hybrid Search */}
      <section className="space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 font-[family-name:var(--landing-mono)] font-bold text-xs">
            03
          </div>
          <h2 id="step-3-hybrid-rrf" className="text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            3. Tri-Signal Hybrid Search (RRF k=60)
          </h2>
        </div>

        <p>
          When a Jira requirement needs to be verified against the codebase, or when a PR diff is analyzed, TraceIQ must identify the relevant files and functions. Pure vector search misses exact symbol names, while pure keyword search misses conceptual matches.
        </p>

        <p>
          TraceIQ queries <strong>three independent signals</strong> and merges candidate rankings using Reciprocal Rank Fusion (RRF):
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-[family-name:var(--landing-mono)] font-bold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Signal 1: Dense Vectors
            </div>
            <p className="text-xs text-slate-600">
              The configured embedding provider generates dense vectors that TraceIQ matches with pgvector cosine search.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-[family-name:var(--landing-mono)] font-bold text-sky-700">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Signal 2: Keyword BM25
            </div>
            <p className="text-xs text-slate-600">
              PostgreSQL <code className="font-[family-name:var(--landing-mono)] text-[11px] bg-slate-100 px-1">tsvector</code> executes linguistic stemming and exact identifier keyword matching.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-[family-name:var(--landing-mono)] font-bold text-purple-700">
              <span className="w-2 h-2 rounded-full bg-purple-500" />
              Signal 3: AST Symbols
            </div>
            <p className="text-xs text-slate-600">
              Direct symbol matching against the <code className="font-[family-name:var(--landing-mono)] text-[11px] bg-slate-100 px-1">code_dependencies</code> graph to ensure exact call sites are prioritized.
            </p>
          </div>
        </div>

        <DocsCodeBlock
          language="sql"
          filename="Reciprocal Rank Fusion (k=60) Formula in PostgreSQL"
          code={`-- Fuse three search signals into a unified reciprocal score
SELECT chunk_id,
       COALESCE(1.0 / (60 + vector_rank), 0.0) +
       COALESCE(1.0 / (60 + keyword_rank), 0.0) +
       COALESCE(1.0 / (60 + symbol_rank), 0.0) AS rrf_score
FROM candidate_ranks
ORDER BY rrf_score DESC
LIMIT 10;`}
        />
      </section>

      {/* Stage 4: 2-Hop Blast Radius Calculation */}
      <section className="space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 font-[family-name:var(--landing-mono)] font-bold text-xs">
            04
          </div>
          <h2 id="step-4-blast-radius" className="text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            4. 2-Hop Blast Radius Calculation
          </h2>
        </div>

        <p>
          The core differentiator of TraceIQ is understanding <strong>what breaks downstream before code is merged</strong>. When a PR modifies a function signature or logic:
        </p>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs font-[family-name:var(--landing-mono)]">
            <span className="font-bold text-slate-800 uppercase tracking-wider">
              Blast Radius Traversal Mechanics
            </span>
            <span className="text-emerald-700 font-bold">
              Sub-25ms Recursive Graph Walk
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200">
              <div className="font-bold text-amber-900 mb-1">0. Changed Function</div>
              <p className="text-slate-600 font-sans leading-relaxed">
                Developer modifies <code className="font-[family-name:var(--landing-mono)] bg-white px-1 rounded">calculate_billing()</code> in PR patch.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200">
              <div className="font-bold text-purple-900 mb-1">1. Direct Callers (Hop 1)</div>
              <p className="text-slate-600 font-sans leading-relaxed">
                Graph query finds <code className="font-[family-name:var(--landing-mono)] bg-white px-1 rounded">checkout_api.py</code> and <code className="font-[family-name:var(--landing-mono)] bg-white px-1 rounded">invoice_gen.py</code> directly invoke this function.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200">
              <div className="font-bold text-rose-900 mb-1">2. Transitive Callers (Hop 2)</div>
              <p className="text-slate-600 font-sans leading-relaxed">
                Graph traversal continues to find <code className="font-[family-name:var(--landing-mono)] bg-white px-1 rounded">stripe_webhook.py</code> and <code className="font-[family-name:var(--landing-mono)] bg-white px-1 rounded">billing_cron.py</code> are indirectly impacted.
              </p>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between text-xs font-[family-name:var(--landing-mono)] text-slate-500 border-t border-slate-100">
            <span>Risk Calculation: Severity weighted by caller count &amp; test coverage</span>
            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">HIGH RISK: 4 Callers Impacted</span>
          </div>
        </div>
      </section>

      {/* Stage 5: Autonomous Review & Multi-Channel Delivery */}
      <section className="space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center text-rose-700 font-[family-name:var(--landing-mono)] font-bold text-xs">
            05
          </div>
          <h2 id="step-5-ai-delivery" className="text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
            5. Autonomous Review &amp; Multi-Channel Delivery
          </h2>
        </div>

        <p>
          The review combines the pull request diff with available Jira criteria, central project documents, impact analysis, and GitHub CI checks. The configured AI provider returns structured findings across requirement coverage, correctness, security, reliability, performance, and tests. When the evidence supports it, the review also includes concrete code suggestions.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-[family-name:var(--landing-mono)] font-bold text-slate-900 uppercase">
              <GitPullRequest className="w-4 h-4 text-emerald-600" />
              <span>Automated PR Comment</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-sans">
              Posts formatted inline diff comments pinpointing the exact lines where breaking changes or requirement drift occur. Updates GitHub Check-Run status (Pass / Fail) automatically.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-[family-name:var(--landing-mono)] font-bold text-slate-900 uppercase">
              <Activity className="w-4 h-4 text-rose-600" />
              <span>CI Failure Correlation</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-sans">
              Fetches live GitHub Actions check-runs and matches failed step error logs against the 2-hop blast radius to assign <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">clean</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">in_scope</code>, or <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">unrelated</code> verdicts.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-[family-name:var(--landing-mono)] font-bold text-slate-900 uppercase">
              <Kanban className="w-4 h-4 text-sky-600" />
              <span>Bidirectional Jira Sync</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-sans">
              Converts complex Atlassian Document Format (ADF) trees, auto-posts impact summaries to Jira tickets, and executes 1-click status transitions (e.g. <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">In Review</code> &rarr; <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">Done</code>).
            </p>
          </div>
        </div>

        <DocsCodeBlock
          language="json"
          filename="Deterministic Pydantic JSON Review Schema with CI Correlation"
          code={`{
  "summary": "PR #42 modifies billing calculation parameters, introducing potential type mismatches.",
  "risk_score": 85,
  "risk_level": "HIGH",
  "requirement_compliance": {
    "jira_key": "PAY-104",
    "status": "DRIFT_DETECTED",
    "uncovered_criteria": ["Must support legacy EUR currency conversion fallback"]
  },
  "blast_radius": {
    "direct_callers": ["api/v1/checkout.py:process_payment"],
    "transitive_callers": ["workers/cron.py:reconcile_daily_charges"]
  },
  "ci_correlation": {
    "overall_verdict": "in_scope",
    "failed_checks": [
      {
        "name": "Integration Tests / test_checkout_flow",
        "verdict": "in_scope",
        "matched_files": ["api/v1/checkout.py"],
        "reason": "Test failed with TypeError in calculate_billing signature matching blast-radius caller"
      }
    ]
  },
  "actionable_recommendation": "Add default parameter fallback in calculate_billing to preserve backwards compatibility."
}`}
        />
      </section>

    </article>
  );
}
