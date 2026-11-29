"use client";

import React, { useState } from "react";
import { Cpu, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, Activity } from "lucide-react";

type ProviderName = "gemini" | "groq" | "opencode";

export function MultiProviderVisual() {
  const [degradedProvider, setDegradedProvider] = useState<ProviderName | null>(null);

  const providers: {
    id: ProviderName;
    name: string;
    model: string;
    role: string;
    latency: string;
    badge: string;
  }[] = [
    {
      id: "gemini",
      name: "Google Gemini",
      model: "gemini/gemini-3.5-flash-lite",
      role: "Primary + 384d Vectors",
      latency: "420ms",
      badge: "Primary Tier",
    },
    {
      id: "groq",
      name: "Groq Cloud",
      model: "groq/llama-3.3-70b-versatile",
      role: "Sub-Second LPU Pool",
      latency: "310ms",
      badge: "Round-Robin",
    },
    {
      id: "opencode",
      name: "OpenCode Zen",
      model: "opencode/qwen-coder",
      role: "Dedicated Coding Fallback",
      latency: "480ms",
      badge: "Failover Pool",
    },
  ];

  const activeFallback =
    degradedProvider === "gemini"
      ? "Groq Cloud (Round-Robin Fallback)"
      : degradedProvider === "groq"
        ? "OpenCode Zen (Failover Pool)"
        : degradedProvider === "opencode"
          ? "Google Gemini (Primary Restored)"
          : "Round-Robin Balanced (All 3 Providers Active)";

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              MULTIPROVIDER AI CLUSTER &amp; FAILOVER SIMULATOR
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            INFRASTRUCTURE v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-slate-400" />
            Circuit Breaker Armed
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10">
            GET /api/v1/health/ai
          </span>
        </div>
      </div>

      {/* Main Canvas with Dotted Wireframe SVG */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* SVG Routing Topology */}
        <svg
          viewBox="0 0 680 130"
          className="w-full h-auto rounded-xl bg-[#0B101A] border border-white/10 p-2 shadow-inner"
          role="img"
          aria-label="MultiProviderRouter round-robin dispatch and automatic cooldown failover diagram"
        >
          <defs>
            <marker id="ai-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFFFFF" />
            </marker>
            <marker id="ai-arrow-dim" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748B" />
            </marker>
          </defs>

          {/* Router Box */}
          <rect x="16" y="36" width="165" height="56" rx="8" fill="#111726" stroke="#FFFFFF" strokeWidth="1.25" />
          <text x="98.5" y="58" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
            MultiProviderRouter
          </text>
          <text x="98.5" y="75" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            chat_complete()
          </text>

          {/* Provider Boxes & Connecting Dotted Lines */}
          {providers.map((p, idx) => {
            const xPos = 240 + idx * 145;
            const isCooling = degradedProvider === p.id;
            const isTarget = (!degradedProvider && idx === 0) || (degradedProvider === "gemini" && idx === 1) || (degradedProvider === "groq" && idx === 2) || (degradedProvider === "opencode" && idx === 0);

            return (
              <g key={p.id}>
                {/* Dotted Wireframe Connection */}
                <path
                  d={`M 181 64 C 205 64, 215 ${idx === 0 ? 32 : idx === 1 ? 64 : 96}, ${xPos} 64`}
                  stroke={isCooling ? "rgba(255,255,255,0.15)" : isTarget ? "#FFFFFF" : "rgba(255,255,255,0.3)"}
                  strokeWidth={isTarget ? "2" : "1.25"}
                  strokeDasharray="4 4"
                  fill="none"
                  markerEnd={isTarget ? "url(#ai-arrow)" : "url(#ai-arrow-dim)"}
                />

                {/* Provider Card */}
                <rect
                  x={xPos}
                  y="26"
                  width="132"
                  height="76"
                  rx="8"
                  fill={isCooling ? "#13161F" : isTarget ? "#161E2E" : "#0E1420"}
                  stroke={isCooling ? "rgba(255,255,255,0.2)" : isTarget ? "#FFFFFF" : "rgba(255,255,255,0.15)"}
                  strokeWidth={isTarget ? "1.5" : "1"}
                />

                <text x={xPos + 66} y="48" textAnchor="middle" fill={isCooling ? "#94A3B8" : "#FFFFFF"} fontSize="11" fontWeight="700" fontFamily="monospace">
                  {p.name}
                </text>
                <text x={xPos + 66} y="66" textAnchor="middle" fill={isCooling ? "#EF4444" : "#94A3B8"} fontSize="9" fontWeight="bold" fontFamily="monospace">
                  {isCooling ? "COOLDOWN (60s)" : `ACTIVE (${p.latency})`}
                </text>
                <text x={xPos + 66} y="84" textAnchor="middle" fill="#64748B" fontSize="8.5" fontFamily="monospace">
                  {p.role}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Interactive Simulator Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {providers.map((p) => {
            const isCooling = degradedProvider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setDegradedProvider(isCooling ? null : p.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                  isCooling
                    ? "bg-[#161217] border-white/40 ring-1 ring-white/50 text-white"
                    : "bg-[#0E1420] border-white/10 hover:border-white/25 text-slate-300"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                  <span className="font-bold text-white">{p.name}</span>
                  {isCooling ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-slate-300" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  )}
                </div>

                <div className="text-[11px] font-mono text-slate-400 truncate">{p.model}</div>

                <div className="mt-2.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono">
                  <span className={isCooling ? "text-white font-bold" : "text-slate-400"}>
                    {isCooling ? "Click to restore healthy" : "Simulate 429 quota"}
                  </span>
                  <span className="text-slate-500">{p.latency}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Telemetry Inspector Bar */}
      <div className="p-4 sm:p-5 bg-[#0D121D] border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-slate-400">Next Inference Routed To:</span>
          <span className="font-bold text-white bg-white/10 px-2 py-0.5 rounded border border-white/20">
            {activeFallback}
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 text-[11px]">
          <Activity className="w-3.5 h-3.5 text-slate-400" />
          <span>Implementation: <code className="text-white">backend/app/ai/providers/multi_provider.py</code></span>
        </div>
      </div>
    </div>
  );
}
