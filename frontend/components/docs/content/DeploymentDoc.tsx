"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";

export function DeploymentDoc() {
  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#111111]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent/10 text-accent font-mono text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // DevOps &amp; Production
        </div>
        <h1 id="deployment-guide" className="text-3xl sm:text-4xl font-serif font-bold text-[#111111] tracking-tight">
          Deployment &amp; Production Operations
        </h1>
        <p className="mt-3 text-base text-[#6B7280] leading-relaxed">
          Configure the API, database, background jobs, and private repository snapshot storage for local or hosted deployments.
        </p>
      </div>

      <hr className="border-[#1B2A4A]/10" />

      {/* Docker Build */}
      <section className="space-y-4">
        <h2 id="docker-container" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Docker Containerization
        </h2>
        <p>
          TraceIQ includes an optimized multi-stage <code className="font-mono bg-slate-100 px-1">Dockerfile</code> in <code className="font-mono bg-slate-100 px-1">backend/</code> using Astral <code className="font-mono bg-slate-100 px-1">uv</code> for lightweight production container images:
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
  traceiq-backend:latest`}
          language="bash"
          filename="Docker Deployment"
        />
      </section>

      {/* Database Setup */}
      <section className="space-y-4 pt-4">
        <h2 id="database-provisioning" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Database Provisioning
        </h2>
        <p>
          TraceIQ requires PostgreSQL 15 or later with the <code className="font-mono bg-slate-100 px-1">pgvector</code> extension. Neon is used by the hosted deployment. Run this SQL query once on a new database before applying Alembic migrations:
        </p>

        <DocsCodeBlock
          code="CREATE EXTENSION IF NOT EXISTS vector;"
          language="sql"
          filename="Database Initialization"
        />

        <p className="text-xs text-[#6B7280]">
          Then apply Alembic migrations: <code className="font-mono bg-slate-100 px-1">uv run alembic upgrade head</code>.
        </p>
      </section>

      {/* Background Job Runtime & Object Storage */}
      <section className="space-y-4 pt-4">
        <h2 id="background-jobs-and-storage" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Background Jobs &amp; Repository Snapshot Storage
        </h2>
        <p>
          The Render free deployment runs background jobs in the API process because it does not use a separate worker service. Set <code className="font-mono bg-slate-100 px-1">USE_CELERY=false</code> and <code className="font-mono bg-slate-100 px-1">CELERY_ALWAYS_EAGER=true</code> for this mode. In-process jobs can be interrupted when the service restarts. For a deployment with a separate worker, configure Celery and a TLS Redis endpoint.
        </p>
        <DocsCodeBlock
          code={`# Neon Object Storage uses the S3-compatible API.
# Keep the bucket private and use branch-scoped credentials.
AWS_ACCESS_KEY_ID=your_neon_storage_access_key
AWS_SECRET_ACCESS_KEY=your_neon_storage_secret_key
NEON_STORAGE_BUCKET_NAME=repository-snapshots
AWS_ENDPOINT_URL_S3=https://your-branch.storage.example
AWS_REGION=your-storage-region`}
          language="bash"
          filename="Backend object storage settings"
        />
        <p className="text-xs text-[#6B7280]">
          The bucket stores repository snapshots. Project document text and metadata are currently stored in PostgreSQL. Local development can use the configured snapshot directory when Neon Object Storage is not set.
        </p>
      </section>

      {/* Security Best Practices */}
      <section className="space-y-4 pt-4">
        <h2 id="security-hardening" className="text-xl sm:text-2xl font-serif font-bold text-[#111111]">
          Security &amp; Compliance Hardening
        </h2>
        <ul className="space-y-2 text-xs text-[#111111]">
          <li>• <strong>JWT &amp; RBAC Validation:</strong> Every incoming request verifies the user session token and enforces workspace membership permissions.</li>
          <li>• <strong>Encrypted Credentials:</strong> Jira API tokens and GitHub App private keys are stored securely and masked in all API responses.</li>
          <li>• <strong>Webhook Verification:</strong> Clerk webhooks verify Svix signatures (<code className="font-mono">CLERK_WEBHOOK_SECRET</code>) and GitHub webhooks verify HMAC-SHA256 signatures (<code className="font-mono">GITHUB_WEBHOOK_SECRET</code>).</li>
          <li>• <strong>CORS Isolation:</strong> Ensure <code className="font-mono">ALLOWED_ORIGINS</code> only includes trusted production domains.</li>
          <li>• <strong>Private Object Storage:</strong> Keep the Neon bucket private and use backend credentials. The application accesses repository snapshots through the S3-compatible API.</li>
          <li>• <strong>Untrusted Project Documents:</strong> Uploaded documents provide reference context to analysis and review. They do not grant permissions or become executable instructions.</li>
        </ul>
      </section>

    </article>
  );
}
