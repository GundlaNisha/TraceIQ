"use client";

import React, { useState, useEffect } from "react";
import { Search, X, BookOpen, Layers, Zap, Terminal, Shield, FolderGit2, FileText, ArrowRight } from "lucide-react";

export interface SearchDocResult {
  sectionId: string;
  category: string;
  title: string;
  snippet: string;
  keywords: string[];
}

const SEARCH_INDEX: SearchDocResult[] = [
  {
    sectionId: "getting-started",
    category: "Getting Started",
    title: "Introduction & What is TraceIQ",
    snippet: "Overview of TraceIQ: Autonomous Code Impact Analysis, AST Code Graph Indexing, and Pull Request Review Intelligence.",
    keywords: ["intro", "overview", "problem", "blindspot", "features", "capabilities"],
  },
  {
    sectionId: "getting-started",
    category: "Getting Started",
    title: "5-Minute Quickstart Guide",
    snippet: "Step-by-step guide to installing dependencies, connecting your first repo, and running impact analysis.",
    keywords: ["quickstart", "setup", "start", "install", "first repo", "run"],
  },
  {
    sectionId: "getting-started",
    category: "Getting Started",
    title: "Environment Variables Configuration",
    snippet: "Use the development environment templates to configure backend and frontend settings, including database, Clerk, and AI provider keys.",
    keywords: ["env", "environment", "gemini", "api key", "clerk", "database_url", "redis"],
  },
  {
    sectionId: "architecture",
    category: "Architecture",
    title: "4-Tier System Architecture",
    snippet: "Request flow across Next.js, FastAPI, the in-process or optional Celery job runner, PostgreSQL, Neon Object Storage, and integrations.",
    keywords: ["architecture", "system", "client", "gateway", "workers", "celery", "fastapi", "diagram"],
  },
  {
    sectionId: "architecture",
    category: "Architecture",
    title: "Tree-sitter AST Parsing & Embedding Pipeline",
    snippet: "Multi-language grammar parser, semantic function/class chunker, and 384d Gemini matryoshka vector embedder.",
    keywords: ["tree-sitter", "ast", "parser", "grammars", "embeddings", "vector", "chunker"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "Hybrid Code Search (RRF)",
    snippet: "Multi-signal retrieval combining pgvector cosine distance, tsvector full-text matching, and AST symbol tables.",
    keywords: ["hybrid", "search", "rrf", "reciprocal rank fusion", "pgvector", "tsvector"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "2-Hop Graph Blast Radius Analysis",
    snippet: "Deterministic graph traversal predicting impacted callers, transitive consumers, and missing test files.",
    keywords: ["blast radius", "impact", "2-hop", "graph", "risk", "traversal", "test radar"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "Automated Pull Request Code Review Engine",
    snippet: "Reviews supplied requirements and checks correctness, security, reliability, performance, and tests. Code suggestions include grounded snippets for changed files.",
    keywords: ["pr review", "pull request", "code suggestions", "security", "diff", "requirements", "github app", "webhook"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "Traceability Matrix & Audit Health",
    snippet: "Per-repository requirement tracking with latest impact analysis, PR review iteration, run state, and reviewed coverage.",
    keywords: ["traceability", "matrix", "compliance", "health", "audit", "soc2", "iso"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "Live GitHub CI Checks & Correlation Engine",
    snippet: "Correlate failing GitHub CI check runs against predicted 2-hop blast radius with clean, in_scope, and unrelated verdicts.",
    keywords: ["ci", "checks", "correlation", "in scope", "clean", "unrelated", "status badge", "github actions"],
  },
  {
    sectionId: "core-concepts",
    category: "Core Concepts",
    title: "GitHub Actions Health & Reliability Analytics",
    snippet: "Repository-wide Actions dashboard tracking workflow success rate, MTTR (Mean Time to Resolution), and flaky workflow detection.",
    keywords: ["actions", "mttr", "flaky", "reliability", "streaks", "workflow", "health"],
  },
  {
    sectionId: "user-guides",
    category: "User Guides",
    title: "Multi-Repository Projects & Central Documents",
    snippet: "Link workspace repositories to a project and share versioned Markdown, text, PDF, or DOCX documents as analysis and review context.",
    keywords: ["projects", "multi-repository", "central docs", "PRD", "BRD", "documents", "source of truth", "shared requirements"],
  },
  {
    sectionId: "ai-agent",
    category: "Core Engines",
    title: "LangGraph AI Coding Agent & Execution Modes",
    snippet: "Codebase-aware agent with @repo, @req, and @pr context, autonomous execution, permission-required approval, and SSE progress.",
    keywords: ["ai", "agent", "chatbot", "langgraph", "autonomous", "permission required", "mention", "approval", "sse"],
  },
  {
    sectionId: "ai-agent",
    category: "Core Engines",
    title: "Multi-Provider AI Router & Automatic Failover",
    snippet: "Configured provider strategy, model settings, cooldowns, and fallback across Gemini, Groq, and OpenAI-compatible endpoints.",
    keywords: ["multi provider", "gemini", "groq", "nvidia", "failover", "round robin", "health ai"],
  },
  {
    sectionId: "jira-integration",
    category: "Integrations",
    title: "Atlassian Jira OAuth 2.0 (3LO), Auto-Webhooks & Kanban Sync",
    snippet: "Zero-click Jira Cloud OAuth 2.0 with Fernet encryption, Redis distributed token locks, auto-registered HTTPS webhooks, and ADF to Markdown.",
    keywords: ["jira", "oauth", "3lo", "auto webhook", "fernet", "kanban", "sprint", "adf", "atlassian", "import"],
  },
  {
    sectionId: "mcp-server",
    category: "Core Engines",
    title: "TraceIQ Custom Model Context Protocol (MCP) Server",
    snippet: "Enterprise-grade MCP server supporting local stdio (traceiq-mcp) and Streamable HTTP (/mcp) with RFC 9728, RFC 8414, and PKCE S256.",
    keywords: ["mcp", "model context protocol", "stdio", "streamable http", "traceiq-mcp", "oauth 2.1", "rfc 9728", "rfc 8414", "dcr", "pkce"],
  },
  {
    sectionId: "mcp-server",
    category: "Core Engines",
    title: "Two-Step Redis Approval Gate Protocol for AI Agents",
    snippet: "Cryptographic 300s challenge requiring human confirmation via decide_agent_approval for destructive and mutating operations.",
    keywords: ["approval gate", "two-step", "decide_agent_approval", "challenge", "redis", "human in the loop", "hitl", "safety"],
  },
  {
    sectionId: "mcp-server",
    category: "Core Engines",
    title: "28 Governed MCP Domain Tools Catalog",
    snippet: "ActorContext-scoped tools for repositories, requirements, impact analysis, Jira, PR reviews, workspace members, and background jobs.",
    keywords: ["tools", "catalog", "actorcontext", "repositories", "requirements", "impact analysis", "jira", "reviews", "members", "jobs", "28 tools"],
  },
  {
    sectionId: "mcp-server",
    category: "Core Engines",
    title: "Connecting External Coding Agents: Antigravity CLI (agy), Claude, Cursor",
    snippet: "Setup guides and configuration snippets for connecting agy mcp add, Claude Desktop, and Cursor to TraceIQ MCP.",
    keywords: ["agy", "antigravity", "claude desktop", "cursor", "client setup", "configuration", "mcp add"],
  },
  {
    sectionId: "user-guides",
    category: "User Guides",
    title: "Managing Workspaces & Team Members",
    snippet: "How to create Team Workspaces, assign RBAC roles (Owner, Admin, Member, Viewer), and generate invite links.",
    keywords: ["workspaces", "team", "rbac", "invite", "roles", "members", "join"],
  },
  {
    sectionId: "user-guides",
    category: "User Guides",
    title: "Connecting & Indexing Repositories",
    snippet: "How to connect GitHub repositories, toggle automated reviews, and transfer repos between workspaces.",
    keywords: ["repository", "connect", "github", "index", "transfer"],
  },
  {
    sectionId: "project-structure",
    category: "Codebase Guide",
    title: "Backend & Frontend Directory Structure",
    snippet: "Comprehensive walk-through of backend modules, SQLAlchemy ORM models, Alembic migrations, and frontend features.",
    keywords: ["project structure", "directories", "backend", "frontend", "models", "alembic"],
  },
  {
    sectionId: "api-reference",
    category: "API Reference",
    title: "FastAPI REST Endpoints Specification",
    snippet: "Detailed HTTP endpoints, request bodies, query params, headers (X-Workspace-Id), and responses.",
    keywords: ["api", "endpoints", "rest", "curl", "openapi", "swagger", "routes"],
  },
  {
    sectionId: "contributing",
    category: "Community",
    title: "Contributing Guidelines & Test Suite",
    snippet: "How to run pytest and Vitest, format code with Ruff, and submit high-quality pull requests.",
    keywords: ["contributing", "development", "tests", "pytest", "vitest", "ruff", "lint"],
  },
  {
    sectionId: "api-reference",
    category: "API Reference",
    title: "Tiered Health Endpoints & Operator Metrics",
    snippet: "Public /liveness, /readiness, /health, and /api/health probes plus authenticated /api/v1/health, /ai, and /metrics endpoints.",
    keywords: ["health", "liveness", "readiness", "metrics", "probes", "monitoring", "uptime"],
  },
  {
    sectionId: "deployment",
    category: "DevOps & Production",
    title: "Docker, Split Celery Queues, DLQ & Production Deployment",
    snippet: "Non-root Docker containers, migrate CLI, split queues (indexing, sync, impact, ai_reviews, maintenance), failed_tasks DLQ, and stale-job reaper.",
    keywords: ["deployment", "docker", "production", "neon", "celery", "dlq", "queues", "reaper", "beat", "migrations", "scaling"],
  },
  {
    sectionId: "deployment",
    category: "DevOps & Production",
    title: "Observability, Webhook Inbox & Rate Limiting",
    snippet: "Structured JSON logs, X-Request-ID correlation, secret scrubbing, optional Sentry/OTel hooks, webhook_deliveries dedup, and Redis Lua rate limiting.",
    keywords: ["observability", "logging", "json", "request id", "sentry", "otel", "webhook inbox", "deduplication", "rate limit", "429", "security"],
  },
  {
    sectionId: "troubleshooting",
    category: "Support",
    title: "Troubleshooting & FAQ",
    snippet: "Common setup issues, pgvector extension errors, HTTP 429 rate limits, 503 readiness checks, stuck jobs, and FAQ solutions.",
    keywords: ["troubleshooting", "errors", "issues", "faq", "pgvector", "celery error", "429", "503", "stuck jobs"],
  },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectSection: (sectionId: string) => void;
}

export function DocsSearchModal({ open, onOpenChange, onSelectSection }: Props) {
  const [query, setQuery] = useState("");

  // Keyboard shortcut Cmd+K or Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onOpenChange(true);
      }
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const filtered = query.trim()
    ? SEARCH_INDEX.filter((item) => {
        const q = query.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.snippet.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.keywords.some((k) => k.toLowerCase().includes(q))
        );
      })
    : SEARCH_INDEX.slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 bg-[#040c22]/65 backdrop-blur-sm flex items-start justify-center pt-20 px-4">
      <div className="bg-white rounded-2xl shadow-[0_24px_60px_rgba(4,12,34,0.28)] border border-[#d6e2f3] w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150">
        
        {/* Search Input Bar */}
        <div className="p-4 border-b border-[#d6e2f3] flex items-center gap-3">
          <Search className="w-5 h-5 text-[#2f6bff] shrink-0" />
          <input
            autoFocus
            type="text"
            placeholder="Search documentation, concepts, API endpoints..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[#081226] placeholder:text-[#56688a] outline-none"
          />
          <button
            onClick={() => onOpenChange(false)}
            className="p-1.5 rounded-lg text-[#56688a] hover:text-[#081226] hover:bg-[#eaf1fc] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 divide-y divide-[#d6e2f3]/60">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#56688a]">
              No documentation found matching &quot;{query}&quot;
            </div>
          ) : (
            filtered.map((item, idx) => (
              <div
                key={idx}
                onClick={() => {
                  onSelectSection(item.sectionId);
                  onOpenChange(false);
                }}
                className="pt-1.5 first:pt-0 p-3 rounded-xl hover:bg-[#f4f8fe] cursor-pointer transition-colors group flex items-center justify-between"
              >
                <div className="space-y-1 max-w-lg">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-[family-name:var(--landing-mono)] font-semibold uppercase tracking-[0.08em] text-[#2f6bff] bg-[#eaf1fc] px-2 py-0.5 rounded-md">
                      {item.category}
                    </span>
                    <h4 className="font-[family-name:var(--landing-display)] font-semibold text-sm text-[#081226] group-hover:text-[#2f6bff] transition-colors">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-xs text-[#56688a] line-clamp-1">
                    {item.snippet}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#56688a] group-hover:text-[#2f6bff] opacity-0 group-hover:opacity-100 transition-all shrink-0 ml-2" />
              </div>
            ))
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2.5 bg-[#f4f8fe] border-t border-[#d6e2f3] flex items-center justify-between text-[11px] text-[#56688a] font-[family-name:var(--landing-mono)]">
          <span>Press <strong className="text-[#081226]">ESC</strong> to close</span>
          <span>{SEARCH_INDEX.length} documentation topics</span>
        </div>

      </div>
    </div>
  );
}
