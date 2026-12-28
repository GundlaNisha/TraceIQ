"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { HelpCircle, AlertTriangle, CheckCircle2 } from "lucide-react";

export function TroubleshootingDoc() {
  const faqs = [
    {
      q: "How does TraceIQ compare to generic AI code review bots?",
      a: "Generic bots review diffs in isolation without knowing your architecture. TraceIQ parses whole-repo AST graphs and traverses 2-hop downstream callers, catching transitive bugs and requirement regressions before merge.",
    },
    {
      q: "Does TraceIQ upload my entire proprietary codebase to third-party LLMs?",
      a: "TraceIQ sends relevant code chunks, pull request diffs, linked requirements, and shared project document text to the AI provider configured for analysis or review. It does not send a full repository archive as prompt context. Check your provider's data handling terms before connecting private repositories.",
    },
    {
      q: "Can I run TraceIQ completely self-hosted?",
      a: "Yes. TraceIQ is 100% open source under the MIT license. You can host the PostgreSQL database, Redis, FastAPI backend, and Next.js frontend on your own infrastructure or cloud VPC.",
    },
  ];

  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#081226]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // Troubleshooting
        </div>
        <h1 id="troubleshooting-guide" className="text-3xl sm:text-4xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          Troubleshooting &amp; FAQ
        </h1>
        <p className="mt-3 text-base text-[#56688a] leading-relaxed">
            Solutions to database, background job, Jira, and project document issues, plus answers about data flow and hosting.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Common Issues */}
      <section className="space-y-6">
        <h2 id="common-errors" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Common Issues &amp; Diagnostic Fixes
        </h2>

        {/* Issue 1 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>1. PostgreSQL Error: &quot;type vector does not exist&quot;</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            This error occurs when the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">pgvector</code> extension has not been enabled in your PostgreSQL database before running Alembic migrations.
          </p>
          <DocsCodeBlock
            code="psql -d traceiq -c 'CREATE EXTENSION IF NOT EXISTS vector;'"
            language="bash"
          />
        </div>

        {/* Issue 2 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>2. Jobs remain queued when Celery is enabled</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            If your deployment uses Celery, confirm Redis is reachable and a worker is running. For local development or the Render free configuration, set <code className="font-[family-name:var(--landing-mono)]">USE_CELERY=false</code> to run jobs in the API process instead:
          </p>
          <DocsCodeBlock
            code="USE_CELERY=false\nCELERY_ALWAYS_EAGER=true"
            language="env"
          />
        </div>

        {/* Issue 3 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>3. Jira OAuth shows &quot;Localhost detected — Auto-Webhook skipped&quot;</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            Atlassian Jira Cloud refuses private <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">http://localhost</code> webhook URLs. Run <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">ngrok http 8000</code>, set <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">PUBLIC_BACKEND_URL=https://&lt;your-id&gt;.ngrok-free.app</code> in <code className="font-[family-name:var(--landing-mono)]">backend/.env</code>, restart the backend, and register the webhook from the Jira settings.
          </p>
        </div>

        {/* Issue 4 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>4. Jira Manual Token Connection returns 401 Unauthorized</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            Ensure you are using your Atlassian account <strong>email address</strong> (not display name) or switch to <strong>Connect with Jira (OAuth 2.0)</strong>. In production deployments, verify <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">CREDENTIAL_ENCRYPTION_KEY</code> is configured so Fernet secrets decrypt consistently across restarts.
          </p>
        </div>

        {/* Issue 5 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>5. HTTP 429 Rate Limit Exceeded</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            API routes enforce per-minute limits across <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">api</code> (120/min), <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">ai</code> (30/min), and <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">webhook</code> (180/min) tiers. Honor the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">Retry-After</code> header, or tune <code className="font-[family-name:var(--landing-mono)]">RATE_LIMIT_*_PER_MINUTE</code> in backend environment settings. When deploying behind Nginx or Render, set <code className="font-[family-name:var(--landing-mono)]">TRUST_PROXY_HEADERS=true</code> so clients behind the proxy do not share a single bucket.
          </p>
        </div>

        {/* Issue 6 */}
        <div className="p-4 rounded-xl bg-white border border-[#d6e2f3] space-y-2">
          <h3 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>6. Readiness returns 503 not_ready or jobs appear stuck</span>
          </h3>
          <p className="text-xs text-[#56688a]">
            Check <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">GET /api/v1/health</code> with a Clerk bearer token to inspect coarse status across database, Redis, Celery, object storage, and integrations without leaking credentials. For stuck tasks when Celery Beat is running, <code className="font-[family-name:var(--landing-mono)]">reap_stale_jobs</code> automatically recovers stale jobs every 5 minutes; inspect fatal failures in the <code className="font-[family-name:var(--landing-mono)]">failed_tasks</code> DLQ table.
          </p>
          <DocsCodeBlock
            code={`# Apply pending migrations with retry/backoff (creates failed_tasks & webhook_deliveries)
cd backend && uv run python -m app.db.migrate

# Ensure Celery worker consumes all dedicated queues
uv run celery -A app.workers.celery_app worker --loglevel=info -Q indexing,ai_reviews,sync,impact,maintenance`}
            language="bash"
          />
        </div>
      </section>

      {/* FAQ Section */}
      <section className="space-y-4 pt-4">
        <h2 id="faq" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Frequently Asked Questions (FAQ)
        </h2>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-white border border-[#d6e2f3] shadow-[0_4px_16px_rgba(4,12,34,0.03)] space-y-1.5">
              <h4 className="font-[family-name:var(--landing-display)] font-bold text-sm text-[#081226]">{faq.q}</h4>
              <p className="text-xs text-[#56688a] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>

    </article>
  );
}
