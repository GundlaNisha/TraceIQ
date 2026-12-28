"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, ArrowRight, Menu, X } from "lucide-react";
import { DOCS_NAV_GROUPS } from "./DocsSidebar";

function GithubIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

interface Props {
  onOpenSearch: () => void;
  activeSection: string;
  onSelectSection: (id: string) => void;
}

export function DocsNav({ onOpenSearch, activeSection, onSelectSection }: Props) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#040c22]/95 backdrop-blur-md border-b border-[#96beff]/15 h-16 flex items-center text-white">
      <div className="w-full max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        
        {/* Brand & Docs Badge */}
        <div className="flex items-center gap-3.5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <Image
                src="/logo.png"
                alt="TraceIQ Logo"
                width={32}
                height={32}
                className="w-8 h-8 object-contain transition-transform group-hover:scale-105"
              />
            </div>
            <span className="font-[family-name:var(--landing-display)] font-bold text-lg tracking-tight text-white">
              Trace<span className="text-[#57c8ff]">IQ</span>
            </span>
          </Link>

          <span className="text-[#96beff]/30">/</span>
          
          <div className="flex items-center gap-2">
            <span className="font-[family-name:var(--landing-display)] font-semibold text-sm text-[#e8f0ff]">Docs</span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-[family-name:var(--landing-mono)] font-medium bg-[#071530] border border-[#96beff]/20 text-[#96beff]">
              v0.1.0-beta
            </span>
          </div>
        </div>

        {/* Middle Search Bar (Tablet & Desktop) */}
        <button
          onClick={onOpenSearch}
          className="hidden sm:flex items-center justify-between w-64 lg:w-80 px-3.5 py-1.5 rounded-full bg-[#071530] border border-[#96beff]/20 text-xs text-[#9bb3d9] hover:text-white hover:border-[#57c8ff]/45 transition-all group cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#57c8ff]/80 group-hover:text-[#57c8ff]" />
            <span>Search docs (Ctrl+K)...</span>
          </span>
          <kbd className="font-[family-name:var(--landing-mono)] text-[10px] px-1.5 py-0.5 rounded bg-[#040c22] border border-[#96beff]/25 text-[#57c8ff] font-medium">
            ⌘K
          </kbd>
        </button>

        {/* Right Action Links */}
        <div className="flex items-center gap-2.5">
          <a
            href="https://github.com/GundlaNisha/TraceIQ"
            target="_blank"
            rel="noreferrer"
            className="p-2 rounded-lg text-[#9bb3d9] hover:text-white hover:bg-white/5 transition-colors hidden sm:inline-flex"
            title="GitHub Repository"
          >
            <GithubIcon className="w-4 h-4" />
          </a>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2f6bff] text-white font-semibold text-xs hover:bg-[#1f56e8] transition-all shadow-[0_6px_18px_rgba(47,107,255,0.3)]"
          >
            <span>Open App</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
            className="p-2 rounded-lg text-[#9bb3d9] hover:text-white hover:bg-white/5 lg:hidden"
          >
            {mobileDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-x-0 top-16 bg-[#071530] border-b border-[#96beff]/20 shadow-2xl max-h-[80vh] overflow-y-auto p-4 space-y-4 text-white">
          <button
            onClick={() => {
              setMobileDrawerOpen(false);
              onOpenSearch();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#040c22] border border-[#96beff]/20 text-xs text-[#9bb3d9]"
          >
            <span className="flex items-center gap-2">
              <Search className="w-4 h-4 text-[#57c8ff]" />
              <span>Search docs...</span>
            </span>
            <kbd className="font-[family-name:var(--landing-mono)] text-[10px] px-1.5 py-0.5 rounded bg-[#071530] border border-[#96beff]/25 text-[#57c8ff]">⌘K</kbd>
          </button>

          <div className="space-y-4">
            {DOCS_NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <h5 className="font-[family-name:var(--landing-mono)] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#96beff]/70 px-2">
                  {group.title}
                </h5>
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <Link
                      key={item.id}
                      href={item.id === "getting-started" ? "/docs" : `/docs?section=${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectSection(item.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-left cursor-pointer transition-colors ${
                        activeSection === item.id
                          ? "bg-[#2f6bff] text-white font-semibold"
                          : "text-[#d6e2f3] hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className={`shrink-0 ml-2 text-[9px] font-[family-name:var(--landing-mono)] font-semibold px-1.5 py-0.5 rounded ${
                          activeSection === item.id ? "bg-white/20 text-white" : "bg-[#040c22] text-[#57c8ff] border border-[#96beff]/20"
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
