"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";

export function DeploymentDoc() {
  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#081226]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // DevOps &amp; Production
        </div>
        <h1 id="deployment-guide" className="text-3xl sm:text-4xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          Deployment &amp; Production Operations
        </h1>
        <p className="mt-3 text-base text-[#56688a] leading-relaxed">
          Configure the API, database, background jobs, and private repository snapshot storage for local or hosted deployments.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Docker Build */}
      <section className="space-y-4">
        <h2 id="docker-container" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Docker Containerization
        </h2>
        <p>
          TraceIQ includes a hardened <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">Dockerfile</code> in <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">backend/</code> running as a non-root <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">appuser</code> and invoking <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">/app/.venv/bin/uvicorn</code> directly for fast cold starts. In <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">docker-compose.yml</code>, a one-shot <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">migrate</code> service runs before the API, worker, and <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">celery_beat</code> start, and the frontend healthcheck probes <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">/api/health</code>.
        </p>

        <DocsCodeBlock
          code={`# Build Backend Docker Image
cd backend
docker build -t traceiq-backend:latest .

# Run Backend Container
docker run -p 8000:8000 \\
  -e DATABASE_URL="postgresql+asyncpg://user:pass@host:5432/traceiq" \\
  -e GEMINI_API_KEY="your-gemini-key" \\
  -e CLERK_SECRET_KEY="sk_live_..." \\
  -e LOG_FORMAT="json" \\
  -e TRUST_PROXY_HEADERS="true" \\
  traceiq-backend:latest

# Or start the full production Compose stack (migrate -> backend + worker + beat + redis + nginx)
docker compose up -d --build`}
          language="bash"
          filename="Docker Deployment"
        />
      </section>

      {/* Database Setup */}
      <section className="space-y-4 pt-4">
        <h2 id="database-provisioning" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Database Provisioning &amp; Migration Discipline
        </h2>
        <p>
          TraceIQ requires PostgreSQL 15 or later with the <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">pgvector</code> extension. Neon is used by the hosted deployment. Run this SQL query once on a new database before applying migrations:
        </p>

        <DocsCodeBlock
          code="CREATE EXTENSION IF NOT EXISTS vector;"
          language="sql"
          filename="Database Initialization"
        />

        <p className="text-xs text-[#56688a]">
          For production releases, run the standalone migration CLI (<code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">python -m app.db.migrate</code>, which includes retry/backoff for database wakeups and a PostgreSQL advisory lock) and set <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">RUN_MIGRATIONS_ON_STARTUP=false</code> on API containers. SQLAlchemy API engines use bounded pooling (<code className="font-[family-name:var(--landing-mono)]">DB_POOL_SIZE</code>, <code className="font-[family-name:var(--landing-mono)]">DB_MAX_OVERFLOW</code>, <code className="font-[family-name:var(--landing-mono)]">DB_POOL_TIMEOUT</code>) and PgBouncer-safe transaction-local <code className="font-[family-name:var(--landing-mono)]">SET LOCAL statement_timeout</code> (<code className="font-[family-name:var(--landing-mono)]">30s</code> API / <code className="font-[family-name:var(--landing-mono)]">120s</code> workers).
        </p>
        <p className="text-xs text-[#56688a]">
          Current migration head: <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">o1p2q3r4s5t6</code> (includes <code className="font-[family-name:var(--landing-mono)]">failed_tasks</code> DLQ and <code className="font-[family-name:var(--landing-mono)]">webhook_deliveries</code> inbox tables).
        </p>
      </section>

      {/* Background Job Runtime & Object Storage */}
      <section className="space-y-4 pt-4">
        <h2 id="background-jobs-and-storage" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Background Jobs, Queues &amp; Snapshot Storage
        </h2>
        <p>
          With Celery and Redis enabled (<code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">USE_CELERY=true</code>, TLS <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">rediss://</code> in cloud production), workloads are isolated across dedicated queues: <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">indexing</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">sync</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">impact</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">ai_reviews</code>, and <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">maintenance</code>. Workers run with <code className="font-[family-name:var(--landing-mono)]">task_acks_late=True</code>, <code className="font-[family-name:var(--landing-mono)]">task_reject_on_worker_lost=True</code>, <code className="font-[family-name:var(--landing-mono)]">worker_prefetch_multiplier=1</code>, exponential backoff + jitter retries, secret-scrubbed dead-letter persistence (<code className="font-[family-name:var(--landing-mono)]">failed_tasks</code>), and a periodic Celery Beat stale-job reaper (<code className="font-[family-name:var(--landing-mono)]">reap_stale_jobs</code>, every 5 minutes).
        </p>
        <p className="text-xs text-[#56688a]">
          The Render free blueprint runs background jobs in-process (<code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">USE_CELERY=false</code>, <code className="font-[family-name:var(--landing-mono)] bg-slate-100 px-1">CELERY_ALWAYS_EAGER=true</code>) with exception-logging callbacks, though in-process tasks can be interrupted on service restart or spin-down.
        </p>
        <DocsCodeBlock
          code={`# Worker & Scheduler (Docker / Dedicated Worker)
/app/.venv/bin/celery -A app.workers.celery_app.celery_app worker --loglevel=info --concurrency=1 -Q indexing,ai_reviews,sync,impact,maintenance
/app/.venv/bin/celery -A app.workers.celery_app.celery_app beat --loglevel=info

# Neon Object Storage uses the S3-compatible API.
# Keep the bucket private and use branch-scoped credentials.
AWS_ACCESS_KEY_ID=your_neon_storage_access_key
AWS_SECRET_ACCESS_KEY=your_neon_storage_secret_key
NEON_STORAGE_BUCKET_NAME=repository-snapshots
AWS_ENDPOINT_URL_S3=https://your-branch.storage.example
AWS_REGION=your-storage-region`}
          language="bash"
          filename="Workers & Object Storage Settings"
        />
        <p className="text-xs text-[#56688a]">
          The bucket stores repository snapshots. Project document text and metadata are currently stored in PostgreSQL. Local development can use the configured snapshot directory when Neon Object Storage is not set.
        </p>
      </section>

      {/* Observability & Security Best Practices */}
      <section className="space-y-4 pt-4">
        <h2 id="security-hardening" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226]">
          Observability, Health &amp; Security Hardening
        </h2>
        <ul className="space-y-2 text-xs text-[#081226]">
          <li>• <strong>Tiered Health Endpoints:</strong> Public probes (<code className="font-[family-name:var(--landing-mono)]">/api/v1/health/liveness</code>, <code className="font-[family-name:var(--landing-mono)]">/api/v1/health/readiness</code>, <code className="font-[family-name:var(--landing-mono)]">/health</code>, and frontend <code className="font-[family-name:var(--landing-mono)]">/api/health</code>) return minimal status only with <code className="font-[family-name:var(--landing-mono)]">Cache-Control: no-store</code>. Detailed service status (<code className="font-[family-name:var(--landing-mono)]">/api/v1/health</code>), provider telemetry (<code className="font-[family-name:var(--landing-mono)]">/api/v1/health/ai</code>), and bounded metrics (<code className="font-[family-name:var(--landing-mono)]">/api/v1/health/metrics</code>) require Clerk bearer authentication.</li>
          <li>• <strong>Structured Logging &amp; Correlation:</strong> Set <code className="font-[family-name:var(--landing-mono)]">LOG_FORMAT=json</code> in production. Safe <code className="font-[family-name:var(--landing-mono)]">X-Request-ID</code> headers propagate from FastAPI into Celery headers and worker logs. A redaction filter scrubs bearer tokens, API keys, AWS keys, and URL userinfo credentials. Optional <code className="font-[family-name:var(--landing-mono)]">SENTRY_DSN</code> and <code className="font-[family-name:var(--landing-mono)]">OTEL_EXPORTER_OTLP_ENDPOINT</code> hooks activate when configured and installed.</li>
          <li>• <strong>Webhook Verification &amp; Idempotency:</strong> Clerk verifies Svix signatures, GitHub verifies HMAC-SHA256 signatures, and Jira verifies HMAC/secret headers. All three deduplicate via the <code className="font-[family-name:var(--landing-mono)]">webhook_deliveries</code> table and re-claim failed deliveries on retry.</li>
          <li>• <strong>Rate Limiting:</strong> Redis Lua fixed-window limiter enforces <code className="font-[family-name:var(--landing-mono)]">api</code> (120/min), <code className="font-[family-name:var(--landing-mono)]">ai</code> (30/min), and <code className="font-[family-name:var(--landing-mono)]">webhook</code> (180/min) tiers with <code className="font-[family-name:var(--landing-mono)]">429</code> + CORS + <code className="font-[family-name:var(--landing-mono)]">Retry-After</code> headers and bounded in-memory fallback. Set <code className="font-[family-name:var(--landing-mono)]">TRUST_PROXY_HEADERS=true</code> only behind a trusted reverse proxy (uses rightmost <code className="font-[family-name:var(--landing-mono)]">X-Forwarded-For</code> entry).</li>
          <li>• <strong>JWT &amp; RBAC Validation:</strong> Every incoming request verifies the user session token and enforces workspace membership permissions.</li>
          <li>• <strong>Encrypted Credentials &amp; CORS:</strong> Jira tokens and GitHub App private keys are encrypted at rest and masked in API responses; <code className="font-[family-name:var(--landing-mono)]">ALLOWED_ORIGINS</code> restricts cross-origin access to trusted HTTPS domains.</li>
          <li>• <strong>Private Object Storage:</strong> Keep the Neon bucket private and use backend credentials through the S3-compatible API.</li>
          <li>• <strong>Untrusted Project Documents:</strong> Uploaded documents provide reference context to analysis and review; they never grant permissions or become executable instructions.</li>
        </ul>
      </section>

    </article>
  );
}
