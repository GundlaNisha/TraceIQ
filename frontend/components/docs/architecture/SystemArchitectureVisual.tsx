"use client";

import React, { useState } from "react";
import {
  Monitor,
  Server,
  Database,
  Lock,
  Workflow,
  Sparkles,
  GitPullRequest,
  Kanban,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  Cpu,
  Layers,
  ShieldCheck,
  Zap,
  Radio,
  FileCode2,
} from "lucide-react";

type ComponentType = "frontend" | "backend" | "database" | "security" | "messagebus" | "external";

interface ArchNode {
  id: string;
  type: ComponentType;
  label: string;
  sublabel: string;
  tag: string;
  source: { path: string; line: number; label: string };
  description: string;
  sla: string;
  inbound: string[];
  outbound: string[];
}

const NODES: Record<string, ArchNode> = {
  client: {
    id: "client",
    type: "frontend",
    label: "Next.js 16 Web UI",
    sublabel: "React 19 / Turbopack",
    tag: "Port :3000",
    source: { path: "frontend/app/layout.tsx", line: 1, label: "App Layout & ClerkProvider" },
    description: "App Router client with TanStack Query v5, Zustand workspace scoping, and real-time SSE subscriptions.",
    sla: "Sub-24ms First Paint • Client-Side Hydration",
    inbound: ["User Browser", "GitHub OAuth Callback"],
    outbound: ["clerk_auth", "api_gateway"],
  },
  clerk_auth: {
    id: "clerk_auth",
    type: "security",
    label: "Clerk IAM",
    sublabel: "OAuth & JWKS Provider",
    tag: "RS256 JWT",
    source: { path: "backend/app/core/deps.py", line: 16, label: "JWKS Token Verifier" },
    description: "Multi-tenant identity provider issuing short-lived RS256 JWTs verified offline via public JWKS caching.",
    sla: "Cryptographic RS256 Verification • Zero DB Hit",
    inbound: ["client"],
    outbound: ["api_gateway"],
  },
  api_gateway: {
    id: "api_gateway",
    type: "backend",
    label: "FastAPI Gateway",
    sublabel: "ASGI Server & Routers",
    tag: "Port :8000",
    source: { path: "backend/app/main.py", line: 47, label: "FastAPI App & Lifespan" },
    description: "High-throughput async Python 3.11 gateway enforcing X-Workspace-Id isolation and RBAC permissions.",
    sla: "1,200 req/sec • Sub-5ms Gateway Routing",
    inbound: ["client", "clerk_auth", "github_platform", "jira_cloud"],
    outbound: ["domain_services", "redis_queue", "postgres_db"],
  },
  mcp_server: {
    id: "mcp_server",
    type: "security",
    label: "TraceIQ MCP Server",
    sublabel: "Stdio & Streamable HTTP",
    tag: "RFC 9728 /mcp",
    source: { path: "backend/app/mcp/server.py", line: 1, label: "Model Context Protocol Server" },
    description: "Governed AI agent gateway with OAuth 2.1 PKCE, Two-Step Redis Approval Gate, and 28 domain tools.",
    sla: "300s Cryptographic Challenge • Tenant Scoping",
    inbound: ["Antigravity CLI (agy)", "Claude Desktop", "Cursor"],
    outbound: ["redis_queue", "domain_services", "postgres_db"],
  },
  domain_services: {
    id: "domain_services",
    type: "backend",
    label: "Domain Services",
    sublabel: "AST Graph & RRF Search",
    tag: "Tri-Signal RRF",
    source: { path: "backend/app/modules/retrieval/services/semantic.py", line: 16, label: "Tri-Signal Hybrid Search (RRF)" },
    description: "Core intelligence combining 2-hop blast radius call graphs, RRF hybrid retrieval, and CI correlation.",
    sla: "Sub-15ms Code Search • 2-Hop Graph Traversal",
    inbound: ["api_gateway", "mcp_server"],
    outbound: ["postgres_db", "gemini_llm", "github_platform"],
  },
  redis_queue: {
    id: "redis_queue",
    type: "messagebus",
    label: "Redis Broker & Cache",
    sublabel: "Celery Queue & Distributed Locks",
    tag: "Port :6379 TLS",
    source: { path: "backend/app/workers/celery_app.py", line: 20, label: "Celery Broker Init" },
    description: "Message broker for async task distribution, rotating OAuth single-flight locks, and 300s approval challenge gate.",
    sla: "Sub-1ms In-Memory Ops • Atomic GETDEL Challenges",
    inbound: ["api_gateway", "mcp_server"],
    outbound: ["celery_workers"],
  },
  celery_workers: {
    id: "celery_workers",
    type: "backend",
    label: "Celery Workers",
    sublabel: "Async Indexing & Reviews",
    tag: "Background Jobs",
    source: { path: "backend/app/workers/repo_index.py", line: 90, label: "AST Repository Indexer" },
    description: "Distributed background workers running Tree-sitter CST parsing, vector embedding, and automated PR reviews.",
    sla: "Parallel AST Chunking • Non-Blocking HTTP",
    inbound: ["redis_queue"],
    outbound: ["postgres_db", "gemini_llm", "jira_cloud"],
  },
  postgres_db: {
    id: "postgres_db",
    type: "database",
    label: "Neon PostgreSQL 16",
    sublabel: "pgvector + HNSW Indexes",
    tag: "Port :5432 SSL",
    source: { path: "backend/app/db/session.py", line: 13, label: "Async Engine & Session Pool" },
    description: "Relational persistence with pgvector HNSW indexing, tsvector full-text search, and OAuth grant models.",
    sla: "ACID Compliance • Sub-10ms Cosine Distance",
    inbound: ["api_gateway", "domain_services", "celery_workers", "mcp_server"],
    outbound: [],
  },
  gemini_llm: {
    id: "gemini_llm",
    type: "external",
    label: "Google Gemini",
    sublabel: "gemini-3.5-flash-lite",
    tag: "LiteLLM Adapter",
    source: { path: "backend/app/ai/providers/openai_adapter.py", line: 1, label: "LiteLLM Gemini Adapter" },
    description: "Multi-provider AI cluster with Gemini 3.5 Flash Lite primary, round-robin failover to Groq, and 384d vector embeddings.",
    sla: "Sub-600ms Structured Output • 384d Vectors",
    inbound: ["domain_services", "celery_workers"],
    outbound: [],
  },
  github_platform: {
    id: "github_platform",
    type: "external",
    label: "GitHub Platform",
    sublabel: "Checks API & Webhooks",
    tag: "VCS & Octokit",
    source: { path: "backend/app/modules/github/services/checks.py", line: 434, label: "PR Checks Ingestion" },
    description: "Ingests pull request webhooks, runs live CI correlation against blast radius, and posts automated line comments.",
    sla: "HMAC-SHA256 Webhook Verification",
    inbound: ["domain_services"],
    outbound: ["api_gateway"],
  },
  jira_cloud: {
    id: "jira_cloud",
    type: "external",
    label: "Jira Cloud",
    sublabel: "REST API v3 & ADF",
    tag: "OAuth 3LO",
    source: { path: "backend/app/integrations/jira/client.py", line: 41, label: "Async Jira REST Client" },
    description: "Bidirectional synchronization: converts ADF specs to Markdown, auto-registers webhooks, and transitions tickets.",
    sla: "Fernet enc:v1 Token Security • Zero-Click 3LO",
    inbound: ["celery_workers"],
    outbound: ["api_gateway"],
  },
};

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
    label: "1. Full Topology",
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
    label: "2. Sync REST & Search",
    badge: "Sub-15ms Path",
    focus: ["client", "clerk_auth", "api_gateway", "domain_services", "postgres_db"],
    note: "Synchronous HTTP path: user initiates search or inspection, Clerk JWT is verified, FastAPI routes to domain services, and PostgreSQL executes fused RRF retrieval.",
  },
  {
    id: "async-workers",
    label: "3. Async Celery & Redis",
    badge: "Background Jobs",
    focus: ["api_gateway", "redis_queue", "celery_workers", "postgres_db", "gemini_llm", "jira_cloud"],
    note: "Asynchronous processing path: long-running AST parsing, vector embedding, PR reviews, and Jira syncing are decoupled via Redis message broker.",
  },
  {
    id: "mcp-governance",
    label: "4. MCP Agent Governance",
    badge: "RFC 9728 & OAuth 2.1",
    focus: ["mcp_server", "redis_queue", "domain_services", "postgres_db"],
    note: "Model Context Protocol gateway: external coding agents authenticate via OAuth 2.1 PKCE, request approvals via Redis 300s challenges, and execute 28 governed tools.",
  },
  {
    id: "external-saas",
    label: "5. External SaaS & AI",
    badge: "Cloud Integrations",
    focus: ["clerk_auth", "api_gateway", "gemini_llm", "github_platform", "jira_cloud"],
    note: "External cloud boundary: Clerk authentication, Google Gemini AI inference, GitHub Actions checks correlation, and Jira Cloud bidirectional sync.",
  },
];

const TYPE_STYLES: Record<ComponentType, { border: string; bg: string; text: string; glow: string; badge: string }> = {
  frontend: {
    border: "border-cyan-500/50 hover:border-cyan-400",
    bg: "bg-cyan-950/30",
    text: "text-cyan-400",
    glow: "shadow-cyan-500/20",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  },
  backend: {
    border: "border-emerald-500/50 hover:border-emerald-400",
    bg: "bg-emerald-950/30",
    text: "text-emerald-400",
    glow: "shadow-emerald-500/20",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  database: {
    border: "border-purple-500/50 hover:border-purple-400",
    bg: "bg-purple-950/30",
    text: "text-purple-400",
    glow: "shadow-purple-500/20",
    badge: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  security: {
    border: "border-rose-500/50 hover:border-rose-400",
    bg: "bg-rose-950/30",
    text: "text-rose-400",
    glow: "shadow-rose-500/20",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  messagebus: {
    border: "border-orange-500/50 hover:border-orange-400",
    bg: "bg-orange-950/30",
    text: "text-orange-400",
    glow: "shadow-orange-500/20",
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  external: {
    border: "border-amber-500/50 hover:border-amber-400",
    bg: "bg-amber-950/30",
    text: "text-amber-400",
    glow: "shadow-amber-500/20",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
};

export function SystemArchitectureVisual() {
  const [activeViewId, setActiveViewId] = useState<string>("full-topology");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("api_gateway");

  const currentView = VIEWS.find((v) => v.id === activeViewId) || VIEWS[0];
  const selectedNode = NODES[selectedNodeId] || NODES.api_gateway;

  const isFocused = (id: string) => currentView.focus.includes(id);

  return (
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              TRACEIQ SYSTEM ARCHITECTURE &amp; TOPOLOGY
            </h3>
          </div>
          <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            SHOWCASE v2.17
          </span>
        </div>

        {/* Legend Pills */}
        <div className="hidden lg:flex items-center gap-3 text-[10px] font-mono">
          <span className="flex items-center gap-1.5 text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400" /> Frontend
          </span>
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Backend
          </span>
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="w-2 h-2 rounded-full bg-rose-400" /> Security
          </span>
          <span className="flex items-center gap-1.5 text-purple-300">
            <span className="w-2 h-2 rounded-full bg-purple-400" /> Database
          </span>
          <span className="flex items-center gap-1.5 text-orange-300">
            <span className="w-2 h-2 rounded-full bg-orange-400" /> Message Bus
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> External
          </span>
        </div>
      </div>

      {/* Chapter / Views Selector Strip */}
      <div className="px-5 py-3 bg-[#0B132B]/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {VIEWS.map((view) => {
            const isActive = view.id === activeViewId;
            return (
              <button
                key={view.id}
                onClick={() => setActiveViewId(view.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all flex items-center gap-2 ${
                  isActive
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/50 shadow-sm shadow-sky-500/20"
                    : "bg-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/10 border border-transparent"
                }`}
              >
                <span>{view.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-sky-400/20 text-sky-200" : "bg-black/30 text-slate-500"}`}>
                  {view.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>Click any service to inspect</span>
        </div>
      </div>

      {/* Active Chapter Note Banner */}
      <div className="px-5 py-2.5 bg-sky-950/30 border-b border-sky-500/20 flex items-center gap-2.5 text-xs text-sky-200 font-sans">
        <span className="font-mono font-bold text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
          Active View
        </span>
        <p className="line-clamp-1">{currentView.note}</p>
      </div>

      {/* Main Architectural Canvas */}
      <div 
        className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] min-h-[480px]"
      >
        {/* Tier Group Headers */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 px-1">
          <div>Tier 1 // Client &amp; Ingress</div>
          <div>Tier 2 // Gateway &amp; Governance</div>
          <div>Tier 3 // Intelligence Core</div>
          <div>Tier 4 // Storage &amp; External SaaS</div>
        </div>

        {/* 4-Tier Interactive Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative z-10">
          
          {/* Column 1: Client & Ingress */}
          <div className="space-y-4">
            <NodeCard
              node={NODES.client}
              isFocused={isFocused("client")}
              isSelected={selectedNodeId === "client"}
              onSelect={() => setSelectedNodeId("client")}
            />
            <NodeCard
              node={NODES.clerk_auth}
              isFocused={isFocused("clerk_auth")}
              isSelected={selectedNodeId === "clerk_auth"}
              onSelect={() => setSelectedNodeId("clerk_auth")}
            />
          </div>

          {/* Column 2: Gateway & Governance */}
          <div className="space-y-4">
            <NodeCard
              node={NODES.api_gateway}
              isFocused={isFocused("api_gateway")}
              isSelected={selectedNodeId === "api_gateway"}
              onSelect={() => setSelectedNodeId("api_gateway")}
            />
            <NodeCard
              node={NODES.mcp_server}
              isFocused={isFocused("mcp_server")}
              isSelected={selectedNodeId === "mcp_server"}
              onSelect={() => setSelectedNodeId("mcp_server")}
            />
            <NodeCard
              node={NODES.redis_queue}
              isFocused={isFocused("redis_queue")}
              isSelected={selectedNodeId === "redis_queue"}
              onSelect={() => setSelectedNodeId("redis_queue")}
            />
          </div>

          {/* Column 3: Intelligence Core */}
          <div className="space-y-4">
            <NodeCard
              node={NODES.domain_services}
              isFocused={isFocused("domain_services")}
              isSelected={selectedNodeId === "domain_services"}
              onSelect={() => setSelectedNodeId("domain_services")}
            />
            <NodeCard
              node={NODES.celery_workers}
              isFocused={isFocused("celery_workers")}
              isSelected={selectedNodeId === "celery_workers"}
              onSelect={() => setSelectedNodeId("celery_workers")}
            />
          </div>

          {/* Column 4: Storage & External SaaS */}
          <div className="space-y-4">
            <NodeCard
              node={NODES.postgres_db}
              isFocused={isFocused("postgres_db")}
              isSelected={selectedNodeId === "postgres_db"}
              onSelect={() => setSelectedNodeId("postgres_db")}
            />
            <NodeCard
              node={NODES.gemini_llm}
              isFocused={isFocused("gemini_llm")}
              isSelected={selectedNodeId === "gemini_llm"}
              onSelect={() => setSelectedNodeId("gemini_llm")}
            />
            <NodeCard
              node={NODES.github_platform}
              isFocused={isFocused("github_platform")}
              isSelected={selectedNodeId === "github_platform"}
              onSelect={() => setSelectedNodeId("github_platform")}
            />
            <NodeCard
              node={NODES.jira_cloud}
              isFocused={isFocused("jira_cloud")}
              isSelected={selectedNodeId === "jira_cloud"}
              onSelect={() => setSelectedNodeId("jira_cloud")}
            />
          </div>
        </div>
      </div>

      {/* Archify Interactive Node Inspector Drawer */}
      <div className="p-6 bg-[#090F1E] border-t border-white/10 flex flex-col lg:flex-row items-start justify-between gap-6">
        <div className="space-y-3 max-w-3xl flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${TYPE_STYLES[selectedNode.type].badge}`}>
              {selectedNode.type}
            </span>
            <h4 className="text-base sm:text-lg font-serif font-bold text-white flex items-center gap-2">
              <span>{selectedNode.label}</span>
              <span className="text-xs font-mono font-normal text-slate-400">({selectedNode.sublabel})</span>
            </h4>
            <span className="text-[11px] font-mono bg-black/50 px-2 py-0.5 rounded text-amber-300 border border-white/10">
              {selectedNode.tag}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-sans">
            {selectedNode.description}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1">
              <span className="text-[10px] uppercase text-slate-400 block font-bold">Source Implementation</span>
              <div className="text-sky-300 flex items-center gap-1.5 truncate">
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedNode.source.path}:{selectedNode.source.line}</span>
              </div>
              <span className="text-[11px] text-slate-400">{selectedNode.source.label}</span>
            </div>

            <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1">
              <span className="text-[10px] uppercase text-slate-400 block font-bold">Performance &amp; Security SLA</span>
              <div className="text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{selectedNode.sla}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Directed Flow Connections */}
        <div className="lg:w-72 shrink-0 space-y-3 bg-black/40 p-4 rounded-xl border border-white/10 text-xs font-mono">
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
            Node Connections ({selectedNode.id})
          </span>
          <div className="space-y-2">
            <div>
              <span className="text-[10px] text-sky-400 block mb-1">Inbound Callers:</span>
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
              <span className="text-[10px] text-emerald-400 block mb-1">Outbound Targets:</span>
              <div className="flex flex-wrap gap-1">
                {selectedNode.outbound.length > 0 ? (
                  selectedNode.outbound.map((out) => (
                    <span key={out} className="px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 text-[10px]">
                      {out}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500 italic text-[11px]">None (Sink / External)</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function NodeCard({
  node,
  isFocused,
  isSelected,
  onSelect,
}: {
  node: ArchNode;
  isFocused: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const style = TYPE_STYLES[node.type];

  return (
    <button
      onClick={onSelect}
      className={`w-full text-left p-3.5 rounded-xl border transition-all relative group cursor-pointer ${
        isSelected
          ? `${style.bg} ${style.border} ring-2 ring-sky-400 shadow-lg ${style.glow} scale-[1.02] z-20`
          : isFocused
            ? `${style.bg} ${style.border} hover:scale-[1.01] opacity-100 shadow-sm z-10`
            : "bg-white/[0.02] border-white/10 opacity-35 hover:opacity-70 grayscale-[60%] hover:grayscale-0"
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1.5">
        <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.badge}`}>
          {node.type}
        </span>
        <span className="text-[10px] font-mono text-slate-400 font-semibold">{node.tag}</span>
      </div>

      <h5 className="font-serif font-bold text-sm text-white group-hover:text-sky-300 transition-colors">
        {node.label}
      </h5>
      <p className="text-[11px] text-slate-300 font-sans mt-0.5 line-clamp-1">{node.sublabel}</p>

      {isSelected && (
        <div className="mt-2 pt-1.5 border-t border-white/15 flex items-center justify-between text-[10px] font-mono text-sky-400">
          <span>Active Target</span>
          <CheckCircle2 className="w-3.5 h-3.5" />
        </div>
      )}
    </button>
  );
}
