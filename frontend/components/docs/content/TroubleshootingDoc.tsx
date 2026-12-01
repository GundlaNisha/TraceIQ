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
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#111111]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent/10 text-accent font-mono text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // Troubleshooting
        </div>
        <h1 id="troubleshooting-guide" className="text-3xl sm:text-4xl font-serif font-bold text-[#111111] tracking-tight">
          Troubleshooting &amp; FAQ
        </h1>
        <p className="mt-3 text-base text-[#6B7280] leading-relaxed">
            Solutions to database, background job, Jira, and project document issues, plus answers about data flow and hosting.
        </p>
      </div>

      <hr className="border-[#1B2A4A]/10" />

      {/* Common Issues */}
      <section className="space-y-6">
        <h2 id="common-errors" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Common Issues &amp; Diagnostic Fixes
        </h2>

        {/* Issue 1 */}
        <div className="p-4 rounded-xl bg-white border border-[#1B2A4A]/15 space-y-2">
          <h3 className="font-serif font-bold text-sm text-[#111111] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>1. PostgreSQL Error: &quot;type vector does not exist&quot;</span>
          </h3>
          <p className="text-xs text-[#6B7280]">
            This error occurs when the <code className="font-mono bg-slate-100 px-1">pgvector</code> extension has not been enabled in your PostgreSQL database before running Alembic migrations.
          </p>
          <DocsCodeBlock
            code="psql -d traceiq -c 'CREATE EXTENSION IF NOT EXISTS vector;'"
            language="bash"
          />
        </div>

        {/* Issue 2 */}
        <div className="p-4 rounded-xl bg-white border border-[#1B2A4A]/15 space-y-2">
          <h3 className="font-serif font-bold text-sm text-[#111111] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>2. Jobs remain queued when Celery is enabled</span>
          </h3>
          <p className="text-xs text-[#6B7280]">
            If your deployment uses Celery, confirm Redis is reachable and a worker is running. For local development or the Render free configuration, set <code className="font-mono">USE_CELERY=false</code> to run jobs in the API process instead:
          </p>
          <DocsCodeBlock
            code="USE_CELERY=false\nCELERY_ALWAYS_EAGER=true"
            language="env"
          />
        </div>

        {/* Issue 3 */}
        <div className="p-4 rounded-xl bg-white border border-[#1B2A4A]/15 space-y-2">
          <h3 className="font-serif font-bold text-sm text-[#111111] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>3. Jira OAuth shows &quot;Localhost detected — Auto-Webhook skipped&quot;</span>
          </h3>
          <p className="text-xs text-[#6B7280]">
            Atlassian Jira Cloud refuses private <code className="font-mono bg-slate-100 px-1">http://localhost</code> webhook URLs. Run <code className="font-mono bg-slate-100 px-1">ngrok http 8000</code>, set <code className="font-mono bg-slate-100 px-1">PUBLIC_BACKEND_URL=https://&lt;your-id&gt;.ngrok-free.app</code> in <code className="font-mono">backend/.env</code>, restart the backend, and register the webhook from the Jira settings.
          </p>
        </div>

        {/* Issue 4 */}
        <div className="p-4 rounded-xl bg-white border border-[#1B2A4A]/15 space-y-2">
          <h3 className="font-serif font-bold text-sm text-[#111111] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>4. Jira Manual Token Connection returns 401 Unauthorized</span>
          </h3>
          <p className="text-xs text-[#6B7280]">
            Ensure you are using your Atlassian account <strong>email address</strong> (not display name) or switch to <strong>Connect with Jira (OAuth 2.0)</strong>. In production deployments, verify <code className="font-mono bg-slate-100 px-1">CREDENTIAL_ENCRYPTION_KEY</code> is configured so Fernet secrets decrypt consistently across restarts.
          </p>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="space-y-4 pt-4">
        <h2 id="faq" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Frequently Asked Questions (FAQ)
        </h2>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-white border border-[#1B2A4A]/10 shadow-2xs space-y-1.5">
              <h4 className="font-serif font-bold text-sm text-[#111111]">{faq.q}</h4>
              <p className="text-xs text-[#6B7280] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>

    </article>
  );
}
