"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, GitBranch, Zap, ShieldCheck, Network } from "lucide-react";
import { HeroGraphVisual } from "./HeroGraphVisual";

const metrics = [
  { value: "< 15 ms", label: "Hybrid RRF search latency" },
  { value: "2-Hop", label: "AST graph traversal depth" },
  { value: "384-dim", label: "Gemini semantic embeddings" },
  { value: "100%", label: "Native GitHub & Jira webhooks" },
];

const trustBadges = [
  { icon: GitBranch, text: "GitHub App" },
  { icon: Zap, text: "Jira OAuth 2.0" },
  { icon: Network, text: "AST Graph" },
  { icon: ShieldCheck, text: "RBAC Workspaces" },
];

export function HeroSection() {
  return (
    <section className="relative pt-28 pb-0 md:pt-36 overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-6xl h-[640px] pointer-events-none -z-10 overflow-hidden">
        <div className="absolute -top-32 left-1/3 w-[500px] h-[500px] bg-[#1B2A4A]/6 rounded-full blur-3xl" />
        <div className="absolute top-20 right-1/4 w-[600px] h-[600px] bg-[#1B2A4A]/4 rounded-full blur-3xl" />
        <div className="absolute top-48 left-1/2 -translate-x-1/2 w-[300px] h-[300px] bg-emerald-500/4 rounded-full blur-3xl" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Live status badge */}
        <div className="flex justify-center mb-8">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white border border-[#1B2A4A]/12 shadow-sm text-xs font-medium backdrop-blur-sm">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="font-semibold text-[#1B2A4A]">TraceIQ 2.0</span>
            <span className="text-slate-200">|</span>
            <span className="text-slate-500">LangGraph AI Agent · AST Blast Radius · Jira OAuth 2.0</span>
          </div>
        </div>

        {/* Main headline */}
        <div className="max-w-4xl mx-auto text-center mb-6">
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-semibold font-serif text-[#111111] tracking-tight leading-[1.06] mb-6 text-balance">
            Know the blast radius{" "}
            <span className="text-[#1B2A4A] italic">before</span>{" "}
            you merge.
          </h1>
          <p className="max-w-2xl mx-auto text-lg sm:text-xl text-[#555E6D] leading-relaxed font-sans">
            TraceIQ traverses your whole-repo AST code graph, runs sub-15ms hybrid search, reviews PRs against real requirements, and syncs Jira — automatically.
          </p>
        </div>

        {/* CTA row */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-10">
          <Link
            href="/sign-up"
            className="group inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-[#1B2A4A] text-[#F8F6F2] font-semibold text-sm shadow-lg hover:bg-[#16213E] transition-all hover:shadow-xl hover:-translate-y-px active:translate-y-0"
          >
            Get Started Free
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <a
            href="#problem"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-[#1B2A4A] border border-[#1B2A4A]/20 font-medium text-sm transition-all hover:border-[#1B2A4A]/40 shadow-sm"
          >
            See the Problem We Solve
          </a>
        </div>

        {/* Trust badges row */}
        <div className="flex items-center justify-center gap-6 mb-14 flex-wrap">
          {trustBadges.map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-center gap-1.5 text-xs text-[#6B7280] font-medium">
              <Icon className="w-3.5 h-3.5 text-[#1B2A4A]/60" />
              <span>{text}</span>
            </div>
          ))}
        </div>

        {/* Hero graph visual — full-width, flush to bottom */}
        <div className="max-w-6xl mx-auto rounded-t-2xl overflow-hidden border border-b-0 border-[#1B2A4A]/12 shadow-2xl bg-white/50">
          <div className="bg-[#1B2A4A]/5 border-b border-[#1B2A4A]/10 px-4 py-2.5 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-400/70" />
            <span className="w-3 h-3 rounded-full bg-yellow-400/70" />
            <span className="w-3 h-3 rounded-full bg-emerald-400/70" />
            <span className="ml-3 font-mono text-[11px] text-[#6B7280]">TraceIQ — AST Code Graph Explorer</span>
          </div>
          <HeroGraphVisual />
        </div>
      </div>

      {/* Metrics strip — attached below hero visual */}
      <div className="bg-white border-t border-[#1B2A4A]/10 shadow-sm mt-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 sm:grid-cols-4 gap-y-4 divide-y sm:divide-y-0 sm:divide-x divide-[#1B2A4A]/10">
          {metrics.map((m) => (
            <div key={m.label} className="flex flex-col items-center px-4 py-1">
              <span className="font-serif font-bold text-2xl text-[#1B2A4A] tracking-tight">{m.value}</span>
              <span className="text-xs text-[#6B7280] mt-0.5 text-center">{m.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
