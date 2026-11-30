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
    title: "System Architecture & 4-Tier Topology",
    description:
      "Deep-dive into TraceIQ's 4-tier model: Web UI, FastAPI orchestrator, Celery workers with Redis, and PostgreSQL with pgvector.",
    keywords: [
      "TraceIQ architecture",
      "4-tier model",
      "FastAPI orchestrator",
      "Celery Redis pipeline",
      "PostgreSQL pgvector",
      "system topology",
    ],
  },
  working: {
    title: "How TraceIQ Works: 5-Stage Code Impact Pipeline",
    description:
      "Step-by-step breakdown of repo ingestion, Tree-sitter AST syntax graphing, sub-15ms hybrid RRF search, 2-hop blast radius, and PR review.",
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
    title: "Autonomous LangGraph AI Coding Agent",
    description:
      "Persistent codebase-aware coding agent with LangGraph state machine, inline @mentions, AST traversal, and Human-in-the-Loop approval gates.",
    keywords: [
      "LangGraph AI agent",
      "autonomous coding agent",
      "Human-in-the-Loop gates",
      "HITL approval",
      "code explorer",
      "multi-provider AI failover",
      "inline mentions",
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
    title: "User Guides: Workspaces, Repositories & PR Audits",
    description:
      "Practical workflows for team workspaces, connecting GitHub repositories, analyzing requirements blast radius, and reviewing PRs.",
    keywords: [
      "TraceIQ user guides",
      "team workspaces",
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
    title: "Docker Containerization & Production Deployment",
    description:
      "Production deployment guide: Docker Compose, Celery worker scaling, PostgreSQL pgvector provisioning, and security hardening.",
    keywords: [
      "Docker deployment",
      "Docker Compose production",
      "Celery scaling",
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
