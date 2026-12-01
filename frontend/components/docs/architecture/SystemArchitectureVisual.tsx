"use client";

import React, { useState } from "react";
import {
  FileCode2,
  ShieldCheck,
  CheckCircle2,
  Layers,
  ArrowRight,
  Zap,
} from "lucide-react";

interface NodeDef {
  id: string;
  tier: number;
  label: string;
  sublabel: string;
  tag: string;
  x: number;
  y: number;
  width: number;
  height: number;
  source: { path: string; line: number; label: string };
  description: string;
  sla: string;
  inbound: string[];
  outbound: string[];
}

interface ConnectionDef {
  id: string;
  from: string;
  to: string;
  path: string;
  label?: string;
}

const NODES: Record<string, NodeDef> = {
  client: {
    id: "client",
    tier: 1,
    label: "Next.js Web UI",
    sublabel: "React 19 / Turbopack",
    tag: ":3000",
    x: 30,
    y: 70,
    width: 170,
    height: 72,
    source: { path: "frontend/app/layout.tsx", line: 1, label: "App Layout & ClerkProvider" },
    description: "App Router client with TanStack Query v5, Zustand workspace scoping, and real-time SSE subscriptions.",
    sla: "Client-Side Hydration • Workspace-Scoped Data",
    inbound: ["Browser Users"],
    outbound: ["clerk_auth", "api_gateway"],
  },
  clerk_auth: {
    id: "clerk_auth",
    tier: 1,
    label: "Clerk IAM",
    sublabel: "OAuth & JWKS Provider",
    tag: "RS256",
    x: 30,
    y: 200,
    width: 170,
    height: 72,
    source: { path: "backend/app/core/deps.py", line: 16, label: "JWKS Token Verifier" },
    description: "Multi-tenant identity provider issuing short-lived RS256 JWTs verified offline via public JWKS caching.",
    sla: "Cryptographic RS256 Verification • Zero DB Hit",
    inbound: ["client"],
    outbound: ["api_gateway"],
  },
  api_gateway: {
    id: "api_gateway",
    tier: 2,
    label: "FastAPI Gateway",
    sublabel: "ASGI Server & Routers",
    tag: ":8000",
    x: 260,
    y: 70,
    width: 180,
    height: 72,
    source: { path: "backend/app/main.py", line: 47, label: "FastAPI App & Lifespan" },
    description: "High-throughput async Python 3.11 gateway enforcing X-Workspace-Id isolation and RBAC permissions.",
    sla: "Async routing • Workspace-scoped access",
    inbound: ["client", "clerk_auth", "github_platform"],
    outbound: ["domain_services", "redis_queue", "postgres_db"],
  },
  mcp_server: {
    id: "mcp_server",
    tier: 2,
    label: "TraceIQ MCP Server",
    sublabel: "Stdio & Streamable HTTP",
    tag: "RFC 9728",
    x: 260,
    y: 190,
    width: 180,
    height: 72,
    source: { path: "backend/app/mcp/server.py", line: 1, label: "Model Context Protocol Server" },
    description: "Governed AI agent gateway with OAuth 2.1 PKCE, Two-Step Redis Approval Gate, and 28 domain tools.",
    sla: "300s Cryptographic Challenge • Tenant Scoping",
    inbound: ["Antigravity CLI (agy)", "Claude Desktop", "Cursor"],
    outbound: ["redis_queue", "domain_services", "postgres_db"],
  },
  redis_queue: {
    id: "redis_queue",
    tier: 2,
    label: "Redis Broker & Locks",
    sublabel: "Optional Queue, Cache & Locks",
    tag: "Redis",
    x: 260,
    y: 310,
    width: 180,
    height: 72,
    source: { path: "backend/app/workers/celery_app.py", line: 20, label: "Celery Broker Init" },
    description: "Optional Celery broker plus distributed locks and short-lived approval state. Render free runs background tasks in the API process without a worker queue.",
    sla: "Sub-1ms In-Memory Ops • Atomic GETDEL Challenges",
    inbound: ["api_gateway", "mcp_server"],
    outbound: ["celery_workers"],
  },
  domain_services: {
    id: "domain_services",
    tier: 3,
    label: "Domain Intelligence Core",
    sublabel: "AST Graph & Tri-Signal RRF",
    tag: "RRF k=60",
    x: 500,
    y: 90,
    width: 190,
    height: 76,
    source: { path: "backend/app/modules/retrieval/services/semantic.py", line: 16, label: "Tri-Signal Hybrid Search (RRF)" },
    description: "Core intelligence combining 2-hop blast radius call graphs, RRF hybrid retrieval, and CI correlation.",
    sla: "Hybrid RRF Search • 2-Hop Graph Traversal",
    inbound: ["api_gateway", "mcp_server"],
    outbound: ["postgres_db", "gemini_llm"],
  },
  celery_workers: {
    id: "celery_workers",
    tier: 3,
    label: "Background Job Runner",
    sublabel: "In-Process / Optional Celery",
    tag: "Jobs",
    x: 500,
    y: 250,
    width: 190,
    height: 76,
    source: { path: "backend/app/workers/runner.py", line: 1, label: "Background Task Runner" },
    description: "Runs repository indexing, impact analysis, and PR reviews in-process on the Render free deployment, or through Celery when a separate worker is configured.",
    sla: "Render Free: In-Process • Celery: Optional",
    inbound: ["api_gateway", "redis_queue"],
    outbound: ["postgres_db", "gemini_llm", "jira_cloud"],
  },
  postgres_db: {
    id: "postgres_db",
    tier: 4,
    label: "Neon PostgreSQL 16",
    sublabel: "pgvector HNSW + Relational",
    tag: ":5432",
    x: 750,
    y: 50,
    width: 180,
    height: 68,
    source: { path: "backend/app/db/session.py", line: 13, label: "Async Engine & Session Pool" },
    description: "Stores relational data, project document text and metadata, pgvector embeddings, full-text indexes, and OAuth grants.",
    sla: "ACID Compliance • Sub-10ms Cosine Distance",
    inbound: ["api_gateway", "domain_services", "celery_workers", "mcp_server"],
    outbound: [],
  },
  gemini_llm: {
    id: "gemini_llm",
    tier: 4,
    label: "Google Gemini AI",
    sublabel: "Configured Model & Embeddings",
    tag: "Multi-Provider",
    x: 750,
    y: 145,
    width: 180,
    height: 68,
    source: { path: "backend/app/ai/providers/openai_adapter.py", line: 1, label: "LiteLLM Gemini Adapter" },
    description: "Configured AI providers handle structured analysis and review requests. Provider order, models, and embeddings come from backend settings.",
    sla: "Sub-600ms Structured Output • 384d Vectors",
    inbound: ["domain_services", "celery_workers"],
    outbound: [],
  },
  github_platform: {
    id: "github_platform",
    tier: 4,
    label: "GitHub Platform",
    sublabel: "Checks API & Webhooks",
    tag: "Octokit",
    x: 750,
    y: 240,
    width: 180,
    height: 68,
    source: { path: "backend/app/modules/github/services/checks.py", line: 434, label: "PR Checks Ingestion" },
    description: "Ingests pull request webhooks, runs live CI correlation against blast radius, and posts automated line comments.",
    sla: "HMAC-SHA256 Webhook Verification",
    inbound: ["domain_services"],
    outbound: ["api_gateway"],
  },
  jira_cloud: {
    id: "jira_cloud",
    tier: 4,
    label: "Jira Cloud",
    sublabel: "REST API v3 & ADF",
    tag: "OAuth 3LO",
    x: 750,
    y: 335,
    width: 180,
    height: 68,
    source: { path: "backend/app/integrations/jira/client.py", line: 41, label: "Async Jira REST Client" },
    description: "Bidirectional synchronization: converts ADF specs to Markdown, auto-registers webhooks, and transitions tickets.",
    sla: "Fernet enc:v1 Token Security • Zero-Click 3LO",
    inbound: ["celery_workers"],
    outbound: ["api_gateway"],
  },
};

const CONNECTIONS: ConnectionDef[] = [
  // Client & Auth
  { id: "c1", from: "client", to: "clerk_auth", path: "M 115 142 L 115 200" },
  { id: "c2", from: "client", to: "api_gateway", path: "M 200 106 L 260 106" },
  { id: "c3", from: "clerk_auth", to: "api_gateway", path: "M 200 236 C 230 236, 230 120, 260 120" },

  // API Gateway
  { id: "c4", from: "api_gateway", to: "domain_services", path: "M 440 106 L 500 128" },
  { id: "c5", from: "api_gateway", to: "redis_queue", path: "M 350 142 L 350 310" },

  // MCP Server
  { id: "c6", from: "mcp_server", to: "domain_services", path: "M 440 216 C 470 216, 470 148, 500 148" },
  { id: "c7", from: "mcp_server", to: "redis_queue", path: "M 350 262 L 350 310" },

  // Redis to Celery
  { id: "c8", from: "redis_queue", to: "celery_workers", path: "M 440 346 C 470 346, 470 288, 500 288" },

  // Domain Services to Storage/AI
  { id: "c9", from: "domain_services", to: "postgres_db", path: "M 690 110 C 720 110, 720 84, 750 84" },
  { id: "c10", from: "domain_services", to: "gemini_llm", path: "M 690 135 C 720 135, 720 179, 750 179" },

  // Celery Workers to Storage/AI/Jira
  { id: "c11", from: "celery_workers", to: "postgres_db", path: "M 690 270 C 720 270, 720 95, 750 95" },
  { id: "c12", from: "celery_workers", to: "jira_cloud", path: "M 690 305 C 720 305, 720 369, 750 369" },

  // GitHub to Gateway
  { id: "c13", from: "github_platform", to: "api_gateway", path: "M 750 265 C 710 265, 460 30, 360 70" },
];

interface ArchView {
  id: string;
  label: string;
  badge: string;
  focus: string[];
  note: string;
}

const VIEWS: ArchView[] = [
  {
    id: "full-topology",
    label: "Full Topology",
    badge: "11 Services",
    focus: [
      "client",
      "clerk_auth",
      "api_gateway",
      "mcp_server",
      "domain_services",
      "redis_queue",
      "celery_workers",
      "postgres_db",
      "gemini_llm",
      "github_platform",
      "jira_cloud",
    ],
    note: "Complete system runtime showing client ingress, API gateway, MCP agent server, domain core, worker pool, database, and external SaaS platforms.",
  },
  {
    id: "sync-rest",
    label: "Sync REST & Search",
    badge: "RRF k=60",
    focus: ["client", "clerk_auth", "api_gateway", "domain_services", "postgres_db"],
    note: "Synchronous HTTP path: user initiates search or inspection, Clerk JWT is verified, FastAPI routes to domain services, and PostgreSQL executes fused RRF retrieval.",
  },
  {
    id: "async-workers",
    label: "Background Jobs & Redis",
    badge: "Queue Workers",
    focus: ["api_gateway", "redis_queue", "celery_workers", "postgres_db", "gemini_llm", "jira_cloud"],
    note: "Asynchronous processing path: long-running AST parsing, vector embedding, PR reviews, and Jira syncing are decoupled via Redis message broker.",
  },
  {
    id: "mcp-governance",
    label: "MCP Governance",
    badge: "RFC 9728",
    focus: ["mcp_server", "redis_queue", "domain_services", "postgres_db"],
    note: "Model Context Protocol gateway: external coding agents authenticate via OAuth 2.1 PKCE, request approvals via Redis 300s challenges, and execute 28 governed tools.",
  },
  {
    id: "cloud-saas",
    label: "Cloud SaaS & AI",
    badge: "Integrations",
    focus: ["clerk_auth", "api_gateway", "gemini_llm", "github_platform", "jira_cloud"],
    note: "External cloud boundary: Clerk authentication, Google Gemini AI inference, GitHub Actions checks correlation, and Jira Cloud bidirectional sync.",
  },
];

export function SystemArchitectureVisual() {
  const [activeViewId, setActiveViewId] = useState<string>("full-topology");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("api_gateway");

  const currentView = VIEWS.find((v) => v.id === activeViewId) || VIEWS[0];
  const selectedNode = NODES[selectedNodeId] || NODES.api_gateway;

  const isFocused = (id: string) => currentView.focus.includes(id);

  // Connection is active if both ends are in focus and either no selection or connects with selected node
  const isConnHighlighted = (c: ConnectionDef) => {
    const fromFocus = isFocused(c.from);
    const toFocus = isFocused(c.to);
    if (!fromFocus || !toFocus) return false;
    return c.from === selectedNodeId || c.to === selectedNodeId;
  };

  const isConnVisible = (c: ConnectionDef) => {
    return isFocused(c.from) && isFocused(c.to);
  };

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header & Chapter Switcher */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              SYSTEM TOPOLOGY &amp; SERVICE MESH
            </h3>
          </div>
          <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            BLUEPRINT v2.17
          </span>
        </div>

        {/* View Selection Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {VIEWS.map((view) => {
            const isActive = view.id === activeViewId;
            return (
              <button
                key={view.id}
                onClick={() => setActiveViewId(view.id)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? "bg-white text-black font-bold shadow-sm"
                    : "bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 border border-transparent"
                }`}
              >
                <span>{view.label}</span>
                <span className={`text-[10px] px-1 py-0.2 rounded ${isActive ? "bg-black/20 text-black" : "bg-white/10 text-slate-400"}`}>
                  {view.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* View Description Subtitle */}
      <div className="px-5 py-2.5 bg-white/[0.02] border-b border-white/5 flex items-center justify-between gap-4 text-xs font-mono text-slate-400">
        <p className="line-clamp-1">{currentView.note}</p>
        <span className="text-[11px] text-slate-400 shrink-0 hidden md:inline">
          Click node to trace wireframe paths
        </span>
      </div>

      {/* Main Interactive SVG Blueprint Canvas */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] overflow-x-auto">
        <div className="min-w-[880px] relative">
          
          {/* Tier Boundary Labels */}
          <div className="grid grid-cols-4 gap-4 mb-2 text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-500 px-2">
            <div>Tier 1 // Client &amp; Ingress</div>
            <div>Tier 2 // Gateway &amp; Broker</div>
            <div>Tier 3 // Intelligence Core</div>
            <div>Tier 4 // Storage &amp; Cloud SaaS</div>
          </div>

          <svg
            viewBox="0 0 960 420"
            className="w-full h-auto drop-shadow-sm select-none"
            role="img"
            aria-label="TraceIQ System Architecture and Service Mesh Topology"
          >
            <defs>
              {/* Neutral Dotted Line Markers */}
              <marker
                id="dot-arrow"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748B" />
              </marker>

              <marker
                id="dot-arrow-active"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFFFFF" />
              </marker>
            </defs>

            {/* Tier Column Dividing Lines (Dotted Vertical Grid) */}
            <line x1="230" y1="20" x2="230" y2="400" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
            <line x1="470" y1="20" x2="470" y2="400" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
            <line x1="720" y1="20" x2="720" y2="400" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />

            {/* Dotted Connecting Lines (Wireframes) */}
            {CONNECTIONS.map((conn) => {
              const highlighted = isConnHighlighted(conn);
              const visible = isConnVisible(conn);

              return (
                <path
                  key={conn.id}
                  d={conn.path}
                  fill="none"
                  stroke={highlighted ? "#FFFFFF" : visible ? "rgba(255, 255, 255, 0.2)" : "rgba(255, 255, 255, 0.05)"}
                  strokeWidth={highlighted ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  markerEnd={highlighted ? "url(#dot-arrow-active)" : visible ? "url(#dot-arrow)" : undefined}
                  className="transition-all duration-200"
                />
              );
            })}

            {/* Architecture Node Cards */}
            {Object.values(NODES).map((node) => {
              const isSelected = selectedNodeId === node.id;
              const focused = isFocused(node.id);

              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className="cursor-pointer group"
                >
                  {/* Card Background Container */}
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx="10"
                    fill={isSelected ? "#161E2E" : focused ? "#0E1420" : "#090D14"}
                    stroke={isSelected ? "#FFFFFF" : focused ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.06)"}
                    strokeWidth={isSelected ? "1.75" : "1"}
                    className="transition-all duration-200"
                  />

                  {/* Header Tag / Port Badge */}
                  <rect
                    x={node.x + node.width - 56}
                    y={node.y + 10}
                    width="46"
                    height="18"
                    rx="4"
                    fill={isSelected ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.05)"}
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="0.75"
                  />
                  <text
                    x={node.x + node.width - 33}
                    y={node.y + 22}
                    textAnchor="middle"
                    fill={isSelected ? "#FFFFFF" : "#94A3B8"}
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="600"
                  >
                    {node.tag}
                  </text>

                  {/* Node Label */}
                  <text
                    x={node.x + 14}
                    y={node.y + 27}
                    fill={isSelected ? "#FFFFFF" : focused ? "#F1F5F9" : "#64748B"}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="sans-serif"
                    className="group-hover:fill-white transition-colors"
                  >
                    {node.label}
                  </text>

                  {/* Node Sublabel */}
                  <text
                    x={node.x + 14}
                    y={node.y + 44}
                    fill={isSelected ? "#CBD5E1" : focused ? "#94A3B8" : "#475569"}
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {node.sublabel}
                  </text>

                  {/* Selection Indicator Pill */}
                  {isSelected && (
                    <circle
                      cx={node.x + 10}
                      cy={node.y + node.height - 12}
                      r="3"
                      fill="#FFFFFF"
                    />
                  )}
                  {isSelected && (
                    <text
                      x={node.x + 20}
                      y={node.y + node.height - 9}
                      fill="#FFFFFF"
                      fontSize="8.5"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      SELECTED
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Clean Monochrome Inspector Drawer */}
      <div className="p-5 sm:p-6 bg-[#0D121D] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6">
        <div className="space-y-3.5 max-w-3xl flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedNode.label}</span>
              <span className="text-xs font-mono font-normal text-slate-400">({selectedNode.sublabel})</span>
            </h4>
            <span className="text-[11px] font-mono bg-white/5 px-2 py-0.5 rounded text-white border border-white/10">
              {selectedNode.tag}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {selectedNode.description}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs font-mono">
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase text-slate-400 block font-semibold">Source Implementation</span>
              <div className="text-white flex items-center gap-1.5 truncate">
                <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{selectedNode.source.path}:{selectedNode.source.line}</span>
              </div>
              <span className="text-[11px] text-slate-400">{selectedNode.source.label}</span>
            </div>

            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase text-slate-400 block font-semibold">Performance &amp; Security SLA</span>
              <div className="text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>{selectedNode.sla}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Directed Flow Connections */}
        <div className="lg:w-72 shrink-0 space-y-3 bg-black/40 p-4 rounded-xl border border-white/10 text-xs font-mono">
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
            Node Wireframes ({selectedNode.id})
          </span>
          <div className="space-y-2.5">
            <div>
              <span className="text-[10px] text-slate-400 block mb-1">Inbound Callers:</span>
              <div className="flex flex-wrap gap-1">
                {selectedNode.inbound.length > 0 ? (
                  selectedNode.inbound.map((inb) => (
                    <span key={inb} className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px]">
                      {inb}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500 italic text-[11px]">None (Entry Point)</span>
                )}
              </div>
            </div>

            <div>
              <span className="text-[10px] text-slate-400 block mb-1">Outbound Targets:</span>
              <div className="flex flex-wrap gap-1">
                {selectedNode.outbound.length > 0 ? (
                  selectedNode.outbound.map((out) => (
                    <span key={out} className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px]">
                      {out}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500 italic text-[11px]">None (Sink / Terminal)</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
