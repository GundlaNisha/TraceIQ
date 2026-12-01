import type { Metadata } from "next";

export const DOC_SECTIONS = [
  "getting-started",
  "architecture",
  "working",
  "core-concepts",
  "ai-agent",
  "jira-integration",
  "mcp-server",
  "user-guides",
  "project-structure",
  "api-reference",
  "contributing",
  "deployment",
  "troubleshooting",
] as const;

export type DocSectionKey = (typeof DOC_SECTIONS)[number];

export interface DocSectionMeta {
  title: string;
  description: string;
  keywords: string[];
}

export const DOCS_SECTION_METADATA: Record<string, DocSectionMeta> = {
  "getting-started": {
    title: "Developer Documentation & Quickstart Setup",
    description:
      "5-minute quickstart, system prerequisites, environment configuration, and local setup guide for TraceIQ.",
    keywords: [
      "TraceIQ documentation",
      "getting started",
      "quickstart guide",
      "AST code graph setup",
      "hybrid RRF installation",
    ],
  },
  architecture: {
    title: "System Architecture & Data Flow",
    description:
      "TraceIQ request flow across the Next.js app, FastAPI, in-process or Celery jobs, PostgreSQL, private Neon Object Storage, GitHub, and Jira.",
    keywords: [
      "TraceIQ architecture",
      "4-tier model",
      "FastAPI orchestrator",
      "in-process background jobs",
      "private Neon Object Storage",
      "PostgreSQL pgvector",
      "system topology",
    ],
  },
  working: {
    title: "How TraceIQ Works: 5-Stage Code Impact Pipeline",
    description:
      "Step-by-step breakdown of repository indexing, Tree-sitter AST graphs, hybrid RRF search, 2-hop impact analysis, and requirement-aware PR reviews.",
    keywords: [
      "how TraceIQ works",
      "execution pipeline",
      "AST syntax graphing",
      "Tree-sitter parser",
      "2-hop blast radius engine",
      "code impact analysis",
    ],
  },
  "core-concepts": {
    title: "Core Concepts: Hybrid RRF Search & 2-Hop Blast Radius",
    description:
      "Technical deep-dive on AST breadcrumbs, reciprocal rank fusion (RRF), caller/callee graph traversal, automated PR reviews, and CI correlation.",
    keywords: [
      "hybrid search RRF",
      "reciprocal rank fusion",
      "blast radius analysis",
      "AST caller callee graph",
      "GitHub Actions CI correlation",
      "code traceability matrix",
    ],
  },
  "ai-agent": {
    title: "LangGraph AI Coding Agent",
    description:
      "Workspace-aware LangGraph agent with repository, requirement, and PR tools, autonomous or permission-required execution, and Human-in-the-Loop approval.",
    keywords: [
      "LangGraph AI agent",
      "autonomous coding agent",
      "Human-in-the-Loop gates",
      "HITL approval",
      "code explorer",
      "multi-provider AI failover",
      "inline mentions",
      "autonomous execution mode",
      "permission-required execution mode",
      "AI request caching",
    ],
  },
  "jira-integration": {
    title: "Zero-Click Jira Cloud OAuth 2.0 & Webhook Integration",
    description:
      "Connect Jira Cloud in one click with Fernet enc:v1 token encryption, Redis single-flight locks, auto-registered webhooks, and ADF parsing.",
    keywords: [
      "Jira OAuth 2.0",
      "Atlassian 3LO",
      "Fernet token encryption",
      "auto-registered webhooks",
      "Atlassian Document Format ADF",
      "Jira sync pipeline",
    ],
  },
  "mcp-server": {
    title: "Model Context Protocol (MCP) Server & Governed Tools",
    description:
      "Dual-transport (stdio & SSE) MCP server with 28 governed tools, OAuth 2.1 RFC standards, and two-step human approval gates.",
    keywords: [
      "Model Context Protocol",
      "MCP server",
      "stdio transport",
      "streamable HTTP SSE",
      "OAuth 2.1 RFC 9728",
      "governed tool catalog",
      "Claude Desktop MCP",
    ],
  },
  "user-guides": {
    title: "User Guides: Projects, Shared Documents & PR Reviews",
    description:
      "How to group repositories into projects, upload shared source documents, run impact analysis, review pull requests, and read traceability status.",
    keywords: [
      "TraceIQ user guides",
      "team workspaces",
      "multi-repository projects",
      "central project documents",
      "connecting repositories",
      "PR code reviews",
      "traceability audit",
      "monitoring CI actions",
    ],
  },
  "project-structure": {
    title: "Repository Project Structure & Database Schema",
    description:
      "Complete directory tree reference for TraceIQ monorepo and PostgreSQL database models including ORM relationships.",
    keywords: [
      "TraceIQ project structure",
      "monorepo directory tree",
      "PostgreSQL schema",
      "SQLAlchemy ORM models",
      "database architecture",
    ],
  },
  "api-reference": {
    title: "REST API Reference & OpenAPI Endpoints",
    description:
      "OpenAPI endpoint documentation covering Authentication headers, Agent SSE streaming, Jira OAuth, GitHub checks, and Traceability.",
    keywords: [
      "TraceIQ API reference",
      "REST API documentation",
      "OpenAPI schema",
      "Agent SSE stream API",
      "Jira webhook API",
      "traceability endpoints",
    ],
  },
  contributing: {
    title: "Contributing Guide, Dev Workflow & Testing",
    description:
      "Developer guidelines for contributing to TraceIQ: local dev workflow, running pytest and vitest suites, and code quality standards.",
    keywords: [
      "contributing to TraceIQ",
      "local dev workflow",
      "pytest test suite",
      "vitest testing",
      "code formatting",
      "open source contribution",
    ],
  },
  deployment: {
    title: "Deployment, Background Jobs & Storage",
    description:
      "Configure PostgreSQL with pgvector, Render in-process background jobs, optional Celery workers, private Neon Object Storage, and production security settings.",
    keywords: [
      "Docker deployment",
      "Docker Compose production",
      "Render deployment",
      "Neon Object Storage",
      "PostgreSQL pgvector setup",
      "security hardening",
      "reverse proxy nginx",
    ],
  },
  troubleshooting: {
    title: "Troubleshooting Guide & Diagnostic FAQ",
    description:
      "Common error diagnostics, Celery queue debugging, Tree-sitter parser fixes, Jira webhook recovery, and FAQ.",
    keywords: [
      "troubleshooting TraceIQ",
      "diagnostic FAQ",
      "Celery worker debug",
      "Tree-sitter parser error",
      "Jira webhook troubleshooting",
      "common fixes",
    ],
  },
};

export function getDocsMetadata(section?: string): Metadata {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://traceiqoffi.vercel.app").replace(/\/+$/, "");
  const normalizedKey = section && DOCS_SECTION_METADATA[section] ? section : "getting-started";
  const meta = DOCS_SECTION_METADATA[normalizedKey];

  // Self-referencing canonical URL ensures no canonical mismatches in GSC
  const canonicalPath = normalizedKey === "getting-started"
    ? "/docs"
    : `/docs?section=${normalizedKey}`;
  const canonicalUrl = `${baseUrl}${canonicalPath}`;

  return {
    title: meta.title,
    description: meta.description,
    keywords: meta.keywords,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "article",
      locale: "en_US",
      url: canonicalUrl,
      title: `${meta.title} | TraceIQ Docs`,
      description: meta.description,
      siteName: "TraceIQ",
      images: [
        {
          url: "/logo.png",
          width: 1254,
          height: 1254,
          alt: `${meta.title} — TraceIQ`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${meta.title} | TraceIQ Docs`,
      description: meta.description,
      images: ["/logo.png"],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}
