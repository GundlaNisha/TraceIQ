"use client";

import React from "react";
import { DocsCodeBlock } from "../DocsCodeBlock";
import { DocsCallout } from "../DocsCallout";
import { Users, FolderGit2, FileText, Zap, GitPullRequest, ShieldCheck, Activity, Bot } from "lucide-react";

export function UserGuidesDoc() {
  return (
    <article className="space-y-8 max-w-4xl text-sm leading-relaxed text-[#081226]">
      
      {/* Title */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3] font-[family-name:var(--landing-mono)] text-[11px] font-bold uppercase tracking-wider mb-2">
          Documentation // User Guides
        </div>
        <h1 id="user-guides" className="text-3xl sm:text-4xl font-[family-name:var(--landing-display)] font-bold text-[#081226] tracking-tight">
          User Guides &amp; Practical Workflows
        </h1>
        <p className="mt-3 text-base text-[#56688a] leading-relaxed">
          Guides for grouping repositories into projects, sharing source documents, managing requirements, and reviewing pull requests.
        </p>
      </div>

      <hr className="border-[#d6e2f3]" />

      {/* Guide 1: Workspaces & Teams */}
      <section className="space-y-4">
        <h2 id="managing-workspaces" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <Users className="w-5 h-5 text-[#2f6bff]" />
          <span>1. Creating &amp; Managing Team Workspaces</span>
        </h2>
        <p>
          TraceIQ provides every user with a private Personal Workspace and allows team leads to create shared Team Workspaces:
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#081226]">
          <li>Click the Workspace Switcher in the top-left sidebar and select <strong>&quot;Create Workspace&quot;</strong>.</li>
          <li>Enter your team name (e.g. <code>Core Infrastructure</code>).</li>
          <li>In <strong>Workspace Settings &rarr; Members</strong>, click <strong>&quot;Generate Invite Link&quot;</strong>.</li>
          <li>Choose an expiration window (24h, 7d, or 30d) and copy the secure token link (e.g. <code>/join/inv_8f7a2...</code>).</li>
          <li>Teammates visiting the link will be automatically onboarded into the workspace.</li>
        </ol>
      </section>

      {/* Guide 2: Multi-repository Projects & Central Documents */}
      <section className="space-y-4 pt-4">
        <h2 id="projects-and-central-documents" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#2f6bff]" />
          <span>2. Group Repositories and Share Project Documents</span>
        </h2>
        <p>
          Use a project to group the repositories that make up one product or service. Project documents act as shared source material for impact analysis and pull request reviews across every linked repository.
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#081226]">
          <li>Open <strong>Projects</strong> from the navigation and choose a workspace project.</li>
          <li>Link the repositories that belong to the project. A repository can be linked to a project from the workspace project page.</li>
          <li>Upload one or more central documents: Markdown (<code>.md</code>), text (<code>.txt</code>), PDF (<code>.pdf</code>), or Word (<code>.docx</code>). Each file can be up to 1 MiB, and you can upload up to 10 files at once.</li>
          <li>Preview the extracted text and upload a new version when the source changes. Remove obsolete versions from the document list.</li>
          <li>Create or import Jira requirements separately. TraceIQ does not turn document text into requirements without a person reviewing and creating them.</li>
        </ol>
        <p className="text-xs text-[#56688a]">
          Project documents apply to all linked repositories. Jira requirements remain ticket-specific and can be mapped to the repositories they affect.
        </p>
      </section>

      {/* Guide 2: Connecting Repositories */}
      <section className="space-y-4 pt-4">
        <h2 id="connecting-repositories" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <FolderGit2 className="w-5 h-5 text-[#2f6bff]" />
          <span>3. Connecting &amp; Indexing Repositories</span>
        </h2>
        <p>
          Repositories can be connected through GitHub or direct clone URLs:
        </p>
        <ul className="space-y-1.5 text-xs text-[#081226]">
          <li>• Navigate to <strong>Repositories</strong> &rarr; <strong>Connect Repository</strong>.</li>
          <li>• Select your repository from GitHub or provide a custom Git clone URL.</li>
          <li>• Once connected, TraceIQ&apos;s background workers immediately clone and parse the repository AST, indexing functions and symbols in seconds.</li>
          <li>• Toggle <strong>Automated PR Reviews</strong> on or off in Repository Settings.</li>
        </ul>
      </section>

      {/* Guide 3: Requirements & Blast Radius */}
      <section className="space-y-4 pt-4">
        <h2 id="requirements-and-analysis" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <Zap className="w-5 h-5 text-[#2f6bff]" />
          <span>4. Drafting Requirements &amp; Running Blast Radius</span>
        </h2>
        <p>
          Before writing code, analyze your product requirement:
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#081226]">
          <li>Navigate to <strong>Requirements</strong> &rarr; <strong>New Requirement</strong> (or connect Jira to auto-open <strong>Import from Jira</strong>).</li>
          <li>When Jira is connected, TraceIQ auto-fetches available issues and pre-selects all unimported items by default—uncheck any issue you want to skip before clicking <strong>Fetch &amp; Import Selected</strong>.</li>
          <li>Linked requirements stay updated automatically via Jira webhooks (or on tab return / <strong>Sync Jira</strong> locally), preserving version history (<code className="font-[family-name:var(--landing-mono)]">v1</code>, <code className="font-[family-name:var(--landing-mono)]">v2</code>, ...).</li>
          <li>Click <strong>&quot;Analyze Blast Radius&quot;</strong> in the requirements table to review predicted risk, impacted files (seed, 1-hop, 2-hop), and missing test checklists.</li>
        </ol>
      </section>

      {/* Guide 4: PR Reviews */}
      <section className="space-y-4 pt-4">
        <h2 id="pull-request-reviews" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <GitPullRequest className="w-5 h-5 text-[#2f6bff]" />
          <span>5. Pull Request Review &amp; Diff Inspection</span>
        </h2>
        <p>
          When a pull request is opened or updated, TraceIQ reviews the code for correctness, security, reliability, performance, and test gaps. If Jira criteria or project documents are available, it also checks those requirements. If no requirement is linked, it still runs a general code review and does not invent requirement gaps.
        </p>
        <ul className="space-y-1.5 text-xs text-[#081226]">
          <li>• TraceIQ resolves linked Jira requirements and includes the project&apos;s central documents when the repository belongs to a project.</li>
          <li>• Open <strong>PR Reviews</strong> or a review detail page to inspect findings, severity, CI status, requirement gaps, and code suggestions with concrete snippets tied to changed files.</li>
          <li>• Click <strong>&quot;Rerun Review&quot;</strong> on demand to re-evaluate after pushing new commits.</li>
        </ul>
      </section>

      {/* Guide 5: Traceability */}
      <section className="space-y-4 pt-4">
        <h2 id="traceability-matrix" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#2f6bff]" />
          <span>6. Traceability Matrix &amp; Compliance Audit</span>
        </h2>
        <p>
          Navigate to <strong>Traceability</strong> to track each requirement-to-repository mapping. Rows show the latest impact analysis, the latest review iteration for each linked pull request, and one of these states: verified, gaps flagged, in progress, failed, or pending. Scores appear only after a completed review. Filter by repository or status, search the matrix, expand a row for its detail, or export the filtered results.
        </p>
      </section>

      {/* Guide 6: GitHub Actions & CI Correlation */}
      <section className="space-y-4 pt-4">
        <h2 id="monitoring-ci-actions" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#2f6bff]" />
          <span>7. Monitoring GitHub Actions CI &amp; Blast-Radius Correlation</span>
        </h2>
        <p>
          TraceIQ provides unified visibility into GitHub CI checks, correlating build failures against predicted blast radius and tracking pipeline reliability:
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#081226]">
          <li>Navigate to <strong>Pull Requests</strong> or <strong>PR Reviews</strong> to see live <strong>CI Badges</strong> (e.g. <code>CI passing (4/4)</code> or <code>CI failing (1 failed)</code>).</li>
          <li>Hover or click any CI badge to inspect the popover detailing every individual check run, duration, and direct links to GitHub Actions logs.</li>
          <li>Open any PR Review Detail page to inspect the <strong>CI Correlation Panel</strong>:
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li><strong>Clean:</strong> All checks passing. Safe to proceed with verification.</li>
              <li><strong>In Scope:</strong> A failing test directly overlaps files in the 2-hop blast radius, indicating a regression introduced by this PR.</li>
              <li><strong>Unrelated:</strong> A test failure exists outside the blast radius, isolating pipeline noise from developer changes.</li>
            </ul>
          </li>
          <li>In <strong>Repositories</strong> &rarr; select a repository &rarr; click the <strong>Actions</strong> tab to inspect overall workflow success rates, Mean Time to Resolution (MTTR), active streaks, and flaky test detection.</li>
        </ol>
      </section>

      {/* Guide 7: Autonomous AI Coding Agent */}
      <section className="space-y-4 pt-4">
        <h2 id="using-ai-agent" className="text-xl sm:text-2xl font-[family-name:var(--landing-display)] font-bold text-[#081226] flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#2f6bff]" />
          <span>8. Using the AI Coding Agent</span>
        </h2>
        <p>
          Open the <strong>AI Agent</strong> view to ask questions or request actions against repositories, requirements, and pull requests in the active workspace:
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#081226]">
          <li>Use the top-bar <strong>Repo</strong>, <strong>Story</strong>, and <strong>PR</strong> selectors—or type <code className="font-[family-name:var(--landing-mono)]">@</code> in the prompt composer—to bind repositories, requirements, live GitHub PRs, or TraceIQ PR reviews within your active workspace.</li>
          <li>Ask TraceIQ to trace callers, audit missing unit tests, or verify acceptance criteria against a live GitHub PR diff.</li>
          <li>Choose <strong>Permission required</strong> to review and approve a task before it runs, or choose <strong>Autonomous</strong> to let the agent start it immediately. Permission-required mode shows the task details in an approval prompt.</li>
          <li>Bind the relevant repository, requirement, or pull request with the selectors or <code className="font-[family-name:var(--landing-mono)]">@mentions</code>. The agent uses the bound context to select its tools and specialized workflow.</li>
          <li>Follow real-time tool logs, GFM tables, and syntax-highlighted diffs streamed over SSE as sessions auto-title and index.</li>
        </ol>
      </section>

    </article>
  );
}
