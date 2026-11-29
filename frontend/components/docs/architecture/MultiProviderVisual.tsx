"use client";

import React, { useState } from "react";
import { Cpu, Zap, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, Activity } from "lucide-react";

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
    badgeColor: string;
  }[] = [
    {
      id: "gemini",
      name: "Google Gemini",
      model: "gemini/gemini-3.5-flash-lite",
      role: "Primary + 384d Vectors",
      latency: "420ms",
      badge: "Primary Tier",
      badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    },
    {
      id: "groq",
      name: "Groq Cloud",
      model: "groq/llama-3.3-70b-versatile",
      role: "Sub-Second LPU Pool",
      latency: "310ms",
      badge: "Round-Robin",
      badgeColor: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    },
    {
      id: "opencode",
      name: "OpenCode Zen",
      model: "opencode/qwen-coder",
      role: "Dedicated Coding Fallback",
      latency: "480ms",
      badge: "Failover Pool",
      badgeColor: "bg-purple-500/15 text-purple-300 border-purple-500/30",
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
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              MULTIPROVIDER AI CLUSTER &amp; FAILOVER SIMULATOR
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            INFRASTRUCTURE v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            Circuit Breaker Armed
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
            GET /api/v1/health/ai
          </span>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] space-y-6">
        
        {/* SVG Routing Topology */}
        <svg
          viewBox="0 0 680 120"
          className="w-full h-auto rounded-xl bg-[#080E21] border border-white/10 p-2 shadow-inner"
          role="img"
          aria-label="MultiProviderRouter round-robin dispatch and automatic cooldown failover diagram"
        >
          {/* Dispatcher Box */}
          <rect x="16" y="32" width="165" height="56" rx="10" fill="#0B132B" stroke="#38BDF8" strokeWidth="1.5" />
          <text x="98.5" y="55" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
            MultiProviderRouter
          </text>
          <text x="98.5" y="72" textAnchor="middle" fill="#7DD3FC" fontSize="9" fontFamily="monospace">
            chat_complete()
          </text>

          {/* Provider Boxes */}
          {providers.map((p, idx) => {
            const xPos = 240 + idx * 145;
            const isCooling = degradedProvider === p.id;
            return (
              <g key={p.id}>
                <path
                  d={`M 181 60 C 205 60, 215 ${idx === 0 ? 30 : idx === 1 ? 60 : 90}, ${xPos} 60`}
                  stroke={isCooling ? "#F43F5E" : "#34D399"}
                  strokeWidth="2"
                  strokeDasharray={isCooling ? "4 4" : undefined}
                  fill="none"
                />
                <rect
                  x={xPos}
                  y="24"
                  width="132"
                  height="72"
                  rx="10"
                  fill={isCooling ? "#2A0F18" : "#06281E"}
                  stroke={isCooling ? "#FB7185" : "#34D399"}
                  strokeWidth="1.5"
                />
                <text x={xPos + 66} y="46" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                  {p.name}
                </text>
                <text x={xPos + 66} y="63" textAnchor="middle" fill={isCooling ? "#FDA4AF" : "#6EE7B7"} fontSize="9" fontWeight="bold" fontFamily="monospace">
                  {isCooling ? "COOLDOWN (60s)" : `HEALTHY (${p.latency})`}
                </text>
                <text x={xPos + 66} y="80" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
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
                    ? "bg-rose-950/40 border-rose-500/60 ring-2 ring-rose-400 shadow-lg"
                    : "bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                  <span className="font-bold text-white">{p.name}</span>
                  {isCooling ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </div>

                <div className="text-[11px] font-mono text-slate-400 truncate">{p.model}</div>

                <div className="mt-2.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono">
                  <span className={isCooling ? "text-rose-300 font-bold" : "text-sky-300"}>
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
      <div className="p-4 bg-[#090F1E] border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-slate-400">Next Inference Routed To:</span>
          <span className="font-bold text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
            {activeFallback}
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 text-[11px]">
          <Activity className="w-3.5 h-3.5 text-sky-400" />
          <span>Implementation: <code className="text-amber-300">backend/app/ai/providers/multi_provider.py</code></span>
        </div>
      </div>
    </div>
  );
}
