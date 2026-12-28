"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { ArrowRight, CheckCircle2, Terminal, Sparkles, FolderGit2, AlertTriangle, ShieldCheck, Database, Server } from "lucide-react";

export function GettingStartedDoc() {
  return (
    <article className="space-y-12 max-w-5xl text-[15px] leading-relaxed text-[#222222]">
      
      {/* Title & Introduction */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-3">
          Documentation // Getting Started
        </div>
        <h1 id="introduction" className="text-3xl sm:text-5xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          Getting Started with TraceIQ
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#56688a] leading-relaxed">
          TraceIQ connects project requirements and shared source documents to the repositories that implement them. It analyzes code dependencies, predicts impact, and reviews pull requests for requirement coverage, correctness, and security.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* The Problem TraceIQ Solves */}
      <section className="space-y-6">
        <h2 id="why-traceiq" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Why TraceIQ?
        </h2>
        <p className="text-sm sm:text-base text-[#444444] leading-relaxed">
          In modern software engineering, pull request diffs isolate line changes in a vacuum. When a developer refactors an authorization helper, modifies a database schema, or updates a shared API contract, standard git diff tools fail to show the <strong>transitive 2-hop downstream callers</strong> across services.
        </p>

        {/* 3 Value Proposition Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-1">
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-2 hover:border-[#2f6bff]/45 hover:shadow-md transition-all">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h4 className="font-[family-name:var(--landing-display)] font-bold text-base text-[#081226]">The 2-Hop Blindspot</h4>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              73% of production regressions stem from unmapped transitive callers untouched in the immediate diff.
            </p>
          </div>

          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-2 hover:border-[#2f6bff]/45 hover:shadow-md transition-all">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <h4 className="font-[family-name:var(--landing-display)] font-bold text-base text-[#081226]">Requirement Drift</h4>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              Code silently diverges from Jira specs across multi-round reviews without automated AST compliance checks.
            </p>
          </div>

          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-[#d6e2f3] shadow-sm space-y-2 hover:border-[#2f6bff]/45 hover:shadow-md transition-all">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h4 className="font-[family-name:var(--landing-display)] font-bold text-base text-[#081226]">Manual Audit Tables</h4>
            <p className="text-xs sm:text-sm text-[#56688a] leading-relaxed">
              Static spreadsheets rot the moment code is refactored, exposing teams to compliance violations.
            </p>
          </div>
        </div>
      </section>

      {/* 5-Minute Quickstart */}
      <section className="space-y-6 pt-2">
        <h2 id="quickstart" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          5-Minute Quickstart
        </h2>
        <p className="text-sm sm:text-base text-[#444444]">
          Follow these steps to clone, configure, and launch TraceIQ locally on your development machine:
        </p>

        <div className="space-y-8">
          {/* Step 1 */}
          <div className="space-y-3">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-base sm:text-lg text-[#081226] flex items-center gap-3">
              <span className="w-6 h-6 rounded-full bg-[#071530] text-white flex items-center justify-center text-xs font-[family-name:var(--landing-mono)] font-bold">1</span>
              <span>Clone the Repository</span>
            </h3>
            <DocsCodeBlock
              code="git clone https://github.com/GundlaNisha/TraceIQ.git&#10;cd TraceIQ"
              language="bash"
              filename="Terminal"
            />
          </div>

          {/* Step 2 */}
          <div className="space-y-3">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-base sm:text-lg text-[#081226] flex items-center gap-3">
              <span className="w-6 h-6 rounded-full bg-[#071530] text-white flex items-center justify-center text-xs font-[family-name:var(--landing-mono)] font-bold">2</span>
              <span>Backend Setup with Python &amp; uv</span>
            </h3>
            <p className="text-sm text-[#56688a]">
              The backend uses <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-[family-name:var(--landing-mono)] font-semibold">uv</code> for rapid Python virtual environment and dependency management.
            </p>
            <DocsCodeBlock
              code={`cd backend
uv sync
cp .env.development.example .env
# Add your database, Clerk, and AI provider settings to .env
uv run python -m app.db.migrate   # Idempotent migration runner with retry/backoff
uv run uvicorn app.main:app --reload --port 8000`}
              language="bash"
              filename="Terminal 1 (Backend API)"
            />
          </div>

          {/* Step 3 */}
          <div className="space-y-3">
            <h3 className="font-[family-name:var(--landing-display)] font-bold text-base sm:text-lg text-[#081226] flex items-center gap-3">
              <span className="w-6 h-6 rounded-full bg-[#071530] text-white flex items-center justify-center text-xs font-[family-name:var(--landing-mono)] font-bold">3</span>
              <span>Frontend Setup with Next.js 16</span>
            </h3>
            <p className="text-sm text-[#56688a]">
              Launch the Next.js 16 App Router interface connected to your local backend:
            </p>
            <DocsCodeBlock
              code={`cd ../frontend
npm install
cp .env.development.example .env.local
# Add your Clerk keys and local API URL to .env.local
npm run dev`}
              language="bash"
              filename="Terminal 2 (Frontend UI)"
            />
          </div>
        </div>

        <DocsCallout type="note" title="Choose an AI provider">
          Configure at least one supported AI provider key in <code>backend/.env</code>. The environment template lists the current provider and embedding settings. See the AI Agent guide for provider routing and failover details.
        </DocsCallout>
      </section>

      {/* System Prerequisites */}
      <section className="space-y-4 pt-2">
        <h2 id="prerequisites" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          System Prerequisites
        </h2>
        <div className="overflow-x-auto border border-[#d6e2f3] rounded-2xl bg-white shadow-sm">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#f4f8fe] border-b border-[#d6e2f3] text-[#56688a] uppercase font-[family-name:var(--landing-mono)] text-[10px] tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Component</th>
                <th className="px-5 py-3.5">Required Version</th>
                <th className="px-5 py-3.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d6e2f3] font-[family-name:var(--landing-mono)] text-xs">
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Python</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">3.11+</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Managed via Astral uv</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Node.js</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">20+ / 22 LTS</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Next.js 16 App Router, React 19 &amp; Vitest 4</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">PostgreSQL</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">15+ with pgvector</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Supports Neon, Supabase, or local Docker</td>
              </tr>
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-[#081226]">Redis</td>
                <td className="px-5 py-3.5 text-[#2f6bff] font-bold">6.0+ (For Celery)</td>
                <td className="px-5 py-3.5 font-sans text-[#56688a]">Not needed when USE_CELERY=false</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Environment Configuration */}
      <section className="space-y-4 pt-2">
        <h2 id="environment-variables" className="text-2xl sm:text-3xl font-[family-name:var(--landing-display)] font-bold text-[#081226] pb-2 border-b border-[#d6e2f3]">
          Environment Configuration Reference
        </h2>
        <p className="text-sm text-[#56688a]">
          Copy <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">backend/.env.development.example</code> to <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">backend/.env</code>, and copy <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">frontend/.env.development.example</code> to <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1 py-0.5 rounded text-xs">frontend/.env.local</code>. Set the database URL, Clerk keys, and at least one AI provider key. GitHub, Jira, and object storage credentials are needed only when you use those integrations.
        </p>

        <div className="space-y-4">
          <DocsCodeBlock
            code={`# Backend settings live in backend/.env.
# Use backend/.env.development.example as the complete reference.
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/traceiq
CLERK_SECRET_KEY=sk_test_...
CLERK_PUBLISHABLE_KEY=pk_test_...
GEMINI_API_KEY=...`}
            language="bash"
            filename="backend/.env"
          />

          <DocsCodeBlock
            code={`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`}
            language="bash"
            filename="frontend/.env.local"
          />
        </div>
      </section>

    </article>
  );
}
