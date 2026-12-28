"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { DocsNav } from "./DocsNav";
import { DocsSidebar, DOCS_NAV_GROUPS } from "./DocsSidebar";
import { DocsSearchModal } from "./DocsSearchModal";
import { DocsTOC, TOCItem } from "./DocsTOC";

// Content Modules
import { GettingStartedDoc } from "./content/GettingStartedDoc";
import { ArchitectureDoc } from "./content/ArchitectureDoc";
import { WorkingDoc } from "./content/WorkingDoc";
import { CoreConceptsDoc } from "./content/CoreConceptsDoc";
import { AiAgentDoc } from "./content/AiAgentDoc";
import { JiraIntegrationDoc } from "./content/JiraIntegrationDoc";
import { McpServerDoc } from "./content/McpServerDoc";
import { UserGuidesDoc } from "./content/UserGuidesDoc";
import { ProjectStructureDoc } from "./content/ProjectStructureDoc";
import { ApiReferenceDoc } from "./content/ApiReferenceDoc";
import { ContributingDoc } from "./content/ContributingDoc";
import { DeploymentDoc } from "./content/DeploymentDoc";
import { TroubleshootingDoc } from "./content/TroubleshootingDoc";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { landingFontClassName } from "@/components/landing/landing-fonts";

// Table of Contents definitions per section
const TOC_MAP: Record<string, TOCItem[]> = {
  "getting-started": [
    { id: "introduction", label: "Introduction", level: 2 },
    { id: "why-traceiq", label: "Why TraceIQ?", level: 2 },
    { id: "quickstart", label: "5-Minute Quickstart", level: 2 },
    { id: "prerequisites", label: "System Prerequisites", level: 2 },
    { id: "environment-variables", label: "Environment Configuration", level: 2 },
  ],
  architecture: [
    { id: "architecture-overview", label: "Architecture Overview", level: 2 },
    { id: "architecture-diagram", label: "System Topology & Pipeline", level: 2 },
    { id: "four-tier-model", label: "The 4-Tier Model", level: 2 },
    { id: "technology-stack", label: "Technology Stack", level: 2 },
  ],
  working: [
    { id: "working-overview", label: "Overview", level: 2 },
    { id: "lifecycle-pipeline", label: "Execution Pipeline", level: 2 },
    { id: "step-1-ingestion", label: "1. Ingestion & Decoupling", level: 2 },
    { id: "step-2-ast-graph", label: "2. AST Syntax Graphing", level: 2 },
    { id: "step-3-hybrid-rrf", label: "3. Hybrid Search", level: 2 },
    { id: "step-4-blast-radius", label: "4. 2-Hop Blast Radius", level: 2 },
    { id: "step-5-ai-delivery", label: "5. Autonomous Delivery", level: 2 },
  ],
  "core-concepts": [
    { id: "ast-parsing", label: "1. AST Parsing & Breadcrumbs", level: 2 },
    { id: "hybrid-rrf-search", label: "2. Hybrid Search (RRF)", level: 2 },
    { id: "blast-radius-analysis", label: "3. 2-Hop Blast Radius Engine", level: 2 },
    { id: "automated-pr-reviews", label: "4. Automated PR Review Engine", level: 2 },
    { id: "ci-correlation-engine", label: "5. Live CI & Correlation", level: 2 },
    { id: "actions-health-analytics", label: "6. Actions Health & MTTR", level: 2 },
    { id: "workspaces-and-rbac", label: "7. Multi-Tenant RBAC Matrix", level: 2 },
  ],
  "ai-agent": [
    { id: "agent-overview", label: "AI Agent Overview", level: 2 },
    { id: "execution-modes", label: "Execution Modes & Approval", level: 2 },
    { id: "interactive-agent-visual", label: "Interactive Workspace", level: 2 },
    { id: "langgraph-workflow", label: "LangGraph & HITL Gates", level: 2 },
    { id: "efficient-ai-processing", label: "Avoiding Repeated AI Work", level: 2 },
    { id: "mentions-and-streaming", label: "@Mentions & SSE Stream", level: 2 },
    { id: "multi-provider-router", label: "Multi-Provider Failover", level: 2 },
  ],
  "jira-integration": [
    { id: "jira-integration-guide", label: "Overview", level: 2 },
    { id: "jira-sync-pipeline", label: "Sync Architecture", level: 2 },
    { id: "jira-connection-setup", label: "OAuth 2.0 & API Tokens", level: 2 },
    { id: "adf-to-markdown", label: "ADF Document Parser", level: 2 },
    { id: "status-transitions", label: "Workflow Transitions", level: 2 },
    { id: "jira-webhooks", label: "Auto-Webhooks & Testing", level: 2 },
  ],
  "mcp-server": [
    { id: "mcp-overview", label: "MCP Server Overview", level: 2 },
    { id: "mcp-architecture", label: "Dual Transport Architecture", level: 2 },
    { id: "mcp-oauth", label: "OAuth 2.1 & RFC Standards", level: 2 },
    { id: "mcp-approval-gate", label: "Two-Step Approval Gate", level: 2 },
    { id: "mcp-tools-catalog", label: "28 Governed Tools Catalog", level: 2 },
    { id: "mcp-client-setup", label: "Client Setup (agy, Claude)", level: 2 },
    { id: "mcp-env-config", label: "Environment & Deployment", level: 2 },
    { id: "mcp-verification", label: "Automated Verification", level: 2 },
  ],
  "user-guides": [
    { id: "managing-workspaces", label: "1. Team Workspaces & Invites", level: 2 },
    { id: "projects-and-central-documents", label: "2. Projects & Central Documents", level: 2 },
    { id: "connecting-repositories", label: "3. Connecting Repositories", level: 2 },
    { id: "requirements-and-analysis", label: "4. Requirements & Blast Radius", level: 2 },
    { id: "pull-request-reviews", label: "5. Reviewing Pull Requests", level: 2 },
    { id: "traceability-matrix", label: "6. Traceability Matrix", level: 2 },
    { id: "monitoring-ci-actions", label: "7. Monitoring CI & Actions", level: 2 },
    { id: "using-ai-agent", label: "8. Using the AI Coding Agent", level: 2 },
  ],
  "project-structure": [
    { id: "repository-tree", label: "Repository Directory Tree", level: 2 },
    { id: "database-models", label: "Database Schema & ORM Models", level: 2 },
  ],
  "api-reference": [
    { id: "authentication-headers", label: "Auth & Workspace Headers", level: 2 },
    { id: "endpoints-table", label: "API Endpoints Directory", level: 2 },
    { id: "example-requests", label: "Example cURL Requests", level: 2 },
  ],
  contributing: [
    { id: "dev-workflow", label: "Local Dev Workflow", level: 2 },
    { id: "running-tests", label: "Running Test Suites", level: 2 },
    { id: "code-style", label: "Code Formatting & Quality", level: 2 },
  ],
  deployment: [
    { id: "docker-container", label: "Docker Containerization", level: 2 },
    { id: "database-provisioning", label: "Database Provisioning", level: 2 },
    { id: "background-jobs-and-storage", label: "Background Jobs & Storage", level: 2 },
    { id: "security-hardening", label: "Security & Hardening", level: 2 },
  ],
  troubleshooting: [
    { id: "common-errors", label: "Common Diagnostic Fixes", level: 2 },
    { id: "faq", label: "Frequently Asked Questions", level: 2 },
  ],
};

// Flat list of all sections for pagination
const ALL_SECTIONS = DOCS_NAV_GROUPS.flatMap((g) => g.items);

interface DocsLayoutProps {
  initialSection?: string;
}

export function DocsLayout({ initialSection = "getting-started" }: DocsLayoutProps) {
  const [activeSection, setActiveSection] = useState<string>(
    initialSection && TOC_MAP[initialSection] ? initialSection : "getting-started"
  );
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Sync hash/query on load and popstate
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const sec = params.get("section");
      if (sec && TOC_MAP[sec]) {
        setActiveSection(sec);
      } else if (!sec) {
        setActiveSection("getting-started");
      }
    };

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const handleSelectSection = (id: string) => {
    setActiveSection(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const url = new URL(window.location.href);
    if (id === "getting-started") {
      url.searchParams.delete("section");
    } else {
      url.searchParams.set("section", id);
    }
    window.history.pushState({}, "", url.toString());
  };

  const currentIndex = ALL_SECTIONS.findIndex((s) => s.id === activeSection);
  const prevSection = currentIndex > 0 ? ALL_SECTIONS[currentIndex - 1] : null;
  const nextSection = currentIndex < ALL_SECTIONS.length - 1 ? ALL_SECTIONS[currentIndex + 1] : null;
  const isArchitecture = activeSection === "architecture" || activeSection === "working";

  return (
    <div className={`${landingFontClassName} min-h-screen bg-[#f4f8fe] text-[#081226] font-[family-name:var(--landing-body)] flex flex-col selection:bg-[#2f6bff] selection:text-white`}>
      {/* Top Header Nav */}
      <DocsNav
        onOpenSearch={() => setSearchModalOpen(true)}
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
      />

      {/* Main 3-Column Shell */}
      <div className="flex-1 w-full max-w-[1536px] mx-auto flex px-4 sm:px-6 lg:px-8">
        {/* Left Sidebar */}
        <DocsSidebar
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          onOpenSearch={() => setSearchModalOpen(true)}
        />

        {/* Center Main Content */}
        <main
          className={
            isArchitecture
              ? "flex-1 min-w-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-8 w-full max-w-none"
              : "flex-1 min-w-0 px-6 sm:px-10 lg:px-14 py-10 max-w-5xl"
          }
        >
          {activeSection === "getting-started" && <GettingStartedDoc />}
          {activeSection === "architecture" && <ArchitectureDoc />}
          {activeSection === "working" && <WorkingDoc />}
          {activeSection === "core-concepts" && <CoreConceptsDoc />}
          {activeSection === "ai-agent" && <AiAgentDoc />}
          {activeSection === "jira-integration" && <JiraIntegrationDoc />}
          {activeSection === "mcp-server" && <McpServerDoc />}
          {activeSection === "user-guides" && <UserGuidesDoc />}
          {activeSection === "project-structure" && <ProjectStructureDoc />}
          {activeSection === "api-reference" && <ApiReferenceDoc />}
          {activeSection === "contributing" && <ContributingDoc />}
          {activeSection === "deployment" && <DeploymentDoc />}
          {activeSection === "troubleshooting" && <TroubleshootingDoc />}

          {/* Chapter Pagination Footer */}
          <div className="mt-16 pt-8 border-t border-[#d6e2f3] flex items-center justify-between gap-4">
            {prevSection ? (
              <Link
                href={prevSection.id === "getting-started" ? "/docs" : `/docs?section=${prevSection.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectSection(prevSection.id);
                }}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white border border-[#d6e2f3] hover:border-[#2f6bff]/50 hover:shadow-[0_10px_28px_rgba(47,107,255,0.08)] text-left transition-all group"
              >
                <ChevronLeft className="w-4 h-4 text-[#56688a] group-hover:text-[#2f6bff] transition-colors" />
                <div>
                  <span className="text-[10px] font-[family-name:var(--landing-mono)] uppercase tracking-[0.12em] text-[#56688a] block">Previous</span>
                  <span className="font-[family-name:var(--landing-display)] font-semibold text-sm text-[#081226] group-hover:text-[#2f6bff] transition-colors">{prevSection.label}</span>
                </div>
              </Link>
            ) : <div />}

            {nextSection && (
              <Link
                href={`/docs?section=${nextSection.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectSection(nextSection.id);
                }}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white border border-[#d6e2f3] hover:border-[#2f6bff]/50 hover:shadow-[0_10px_28px_rgba(47,107,255,0.08)] text-right transition-all group"
              >
                <div>
                  <span className="text-[10px] font-[family-name:var(--landing-mono)] uppercase tracking-[0.12em] text-[#56688a] block">Next</span>
                  <span className="font-[family-name:var(--landing-display)] font-semibold text-sm text-[#081226] group-hover:text-[#2f6bff] transition-colors">{nextSection.label}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#56688a] group-hover:text-[#2f6bff] transition-colors" />
              </Link>
            )}
          </div>
        </main>

        {/* Right Floating TOC — hidden on architecture to give diagram full width */}
        {!isArchitecture && <DocsTOC items={TOC_MAP[activeSection] || []} />}
      </div>

      {/* Global Search Modal */}
      <DocsSearchModal
        open={searchModalOpen}
        onOpenChange={setSearchModalOpen}
        onSelectSection={handleSelectSection}
      />
    </div>
  );
}
