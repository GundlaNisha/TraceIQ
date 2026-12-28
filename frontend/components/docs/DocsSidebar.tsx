"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  Layers,
  Zap,
  Kanban,
  FileCode2,
  Terminal,
  Shield,
  HelpCircle,
  Sparkles,
  Search,
  Server,
  Code2,
  Workflow,
  Cpu
} from "lucide-react";

export interface NavGroup {
  title: string;
  items: {
    id: string;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[];
}

export const DOCS_NAV_GROUPS: NavGroup[] = [
  {
    title: "Getting Started",
    items: [
      {
        id: "getting-started",
        label: "Introduction & Setup",
        icon: <BookOpen className="w-4 h-4" />,
      },
      {
        id: "architecture",
        label: "System Architecture",
        icon: <Layers className="w-4 h-4" />,
      },
      {
        id: "working",
        label: "How TraceIQ Works",
        icon: <Workflow className="w-4 h-4" />,
        badge: "Workflow",
      },
    ],
  },
  {
    title: "Core Engines",
    items: [
      {
        id: "core-concepts",
        label: "Core Concepts & Search",
        icon: <Zap className="w-4 h-4" />,
        badge: "RRF k=60",
      },
      {
        id: "ai-agent",
        label: "AI Agent & Execution Modes",
        icon: <Sparkles className="w-4 h-4" />,
        badge: "LangGraph",
      },
      {
        id: "jira-integration",
        label: "Jira OAuth & Sync",
        icon: <Kanban className="w-4 h-4" />,
        badge: "OAuth 3LO",
      },
      {
        id: "mcp-server",
        label: "Model Context Protocol",
        icon: <Cpu className="w-4 h-4" />,
        badge: "RFC 9728",
      },
    ],
  },
  {
    title: "Guides & Reference",
    items: [
      {
        id: "user-guides",
        label: "User Guides & Workflows",
        icon: <Workflow className="w-4 h-4" />,
      },
      {
        id: "project-structure",
        label: "Project Structure",
        icon: <FileCode2 className="w-4 h-4" />,
      },
      {
        id: "api-reference",
        label: "REST API Reference",
        icon: <Terminal className="w-4 h-4" />,
        badge: "OpenAPI",
      },
    ],
  },
  {
    title: "DevOps & Community",
    items: [
      {
        id: "contributing",
        label: "Contributing & Testing",
        icon: <Code2 className="w-4 h-4" />,
      },
      {
        id: "deployment",
        label: "Deployment & Docker",
        icon: <Server className="w-4 h-4" />,
      },
      {
        id: "troubleshooting",
        label: "Troubleshooting & FAQ",
        icon: <HelpCircle className="w-4 h-4" />,
      },
    ],
  },
];

interface Props {
  activeSection: string;
  onSelectSection: (id: string) => void;
  onOpenSearch: () => void;
}

export function DocsSidebar({ activeSection, onSelectSection, onOpenSearch }: Props) {
  return (
    <aside className="w-72 lg:w-80 xl:w-[300px] shrink-0 border-r border-[#d6e2f3] bg-white/80 backdrop-blur-md px-4 py-6 hidden lg:flex flex-col gap-6 sticky top-16 h-[calc(100vh-64px)] overflow-y-auto">
      
      {/* Quick Search Button */}
      <button
        onClick={onOpenSearch}
        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#f4f8fe] hover:bg-[#eaf1fc] border border-[#d6e2f3] text-xs text-[#56688a] hover:text-[#081226] transition-all group cursor-pointer"
      >
        <span className="flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#2f6bff]/80 group-hover:text-[#2f6bff]" />
          <span className="font-medium">Quick search docs...</span>
        </span>
        <kbd className="font-[family-name:var(--landing-mono)] text-[10px] px-2 py-0.5 rounded bg-white border border-[#d6e2f3] text-[#2f6bff] font-semibold">
          ⌘K
        </kbd>
      </button>

      {/* Navigation Groups */}
      <div className="space-y-6">
        {DOCS_NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <h4 className="font-[family-name:var(--landing-mono)] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#56688a] px-2.5">
              {group.title}
            </h4>
            <div className="space-y-1">
              {group.items.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.id === "getting-started" ? "/docs" : `/docs?section=${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectSection(item.id);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all text-left cursor-pointer ${
                      isActive
                        ? "bg-[#2f6bff] text-white font-semibold shadow-[0_6px_16px_rgba(47,107,255,0.22)]"
                        : "text-[#24395c] hover:bg-[#eaf1fc]/80 hover:text-[#081226]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? "text-white" : "text-[#56688a]"}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>

                    {item.badge && (
                      <span
                        className={`shrink-0 ml-2 text-[9px] font-[family-name:var(--landing-mono)] font-semibold px-1.5 py-0.5 rounded ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-[#eaf1fc] text-[#2f6bff] border border-[#d6e2f3]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

    </aside>
  );
}
