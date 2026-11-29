"use client";

import React, { useState } from "react";
import {
  Binary,
  Search,
  Sparkles,
  FileCode2,
  CheckCircle2,
  Zap,
} from "lucide-react";

type SignalKey = "all" | "dense" | "bm25" | "symbols";

interface SearchCandidate {
  rank: number;
  symbol: string;
  file: string;
  denseRank: number;
  bm25Rank: number;
  symbolRank: number;
  rrfScore: number;
  type: string;
}

const CANDIDATES: SearchCandidate[] = [
  {
    rank: 1,
    symbol: "JWTDecoder.verify_token",
    file: "backend/app/ai/jwt.py:45",
    denseRank: 1,
    bm25Rank: 2,
    symbolRank: 1,
    rrfScore: 0.0482,
    type: "Method (Python)",
  },
  {
    rank: 2,
    symbol: "AuthMiddleware.dispatch",
    file: "backend/app/modules/auth/guard.py:88",
    denseRank: 2,
    bm25Rank: 1,
    symbolRank: 3,
    rrfScore: 0.0461,
    type: "Class Method",
  },
  {
    rank: 3,
    symbol: "SessionStore.revoke_token",
    file: "backend/app/db/session.py:112",
    denseRank: 4,
    bm25Rank: 3,
    symbolRank: 2,
    rrfScore: 0.0443,
    type: "Async Function",
  },
];

export function RRFVisual() {
  const [activeSignal, setActiveSignal] = useState<SignalKey>("all");
  const [selectedCandidate, setSelectedCandidate] = useState<SearchCandidate>(CANDIDATES[0]);

  return (
    <div className="my-6 rounded-2xl bg-[#090D14] text-slate-200 border border-white/10 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Top Header & Signal Filter Strip */}
      <div className="px-5 py-3.5 bg-[#0D121D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              TRI-SIGNAL RECIPROCAL RANK FUSION (RRF k=60)
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">
            FUSION v2.17
          </span>
        </div>

        {/* Signal Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          <button
            onClick={() => setActiveSignal("all")}
            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
              activeSignal === "all"
                ? "bg-white text-black font-bold"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            All 3 Signals (Fused)
          </button>
          <button
            onClick={() => setActiveSignal("dense")}
            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
              activeSignal === "dense"
                ? "bg-white text-black font-bold"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            Dense (w=1.0)
          </button>
          <button
            onClick={() => setActiveSignal("bm25")}
            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
              activeSignal === "bm25"
                ? "bg-white text-black font-bold"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            BM25 (w=0.8)
          </button>
          <button
            onClick={() => setActiveSignal("symbols")}
            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
              activeSignal === "symbols"
                ? "bg-white text-black font-bold"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            AST Symbols (w=1.2)
          </button>
        </div>
      </div>

      {/* Main Flow Canvas with Dotted Convergence Lines */}
      <div className="p-4 sm:p-6 relative bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] space-y-4">
        
        {/* Tier 1: The 3 Source Signals */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          
          {/* Signal 1: Dense Vectors */}
          <div
            onClick={() => setActiveSignal("dense")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "dense"
                ? "bg-[#0E1420] border-white/40 text-white shadow-sm ring-1 ring-white/20"
                : "opacity-40 bg-[#090D14] border-white/5 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Signal 1 // Dense
              </span>
              <Sparkles className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <h4 className="font-semibold text-xs text-white">
              Dense Vector Embeddings
            </h4>
            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
              Gemini 384d matryoshka vector cosine similarity with hierarchical context breadcrumbs.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-slate-400 flex items-center justify-between">
              <span>pgvector HNSW</span>
              <span className="text-white font-semibold">Weight: 1.0</span>
            </div>
          </div>

          {/* Signal 2: BM25 Lexical */}
          <div
            onClick={() => setActiveSignal("bm25")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "bm25"
                ? "bg-[#0E1420] border-white/40 text-white shadow-sm ring-1 ring-white/20"
                : "opacity-40 bg-[#090D14] border-white/5 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Signal 2 // BM25
              </span>
              <Search className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <h4 className="font-semibold text-xs text-white">
              Full-Text Pattern Matching
            </h4>
            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
              PostgreSQL English dictionary tsvector matching exact error strings and variable names.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-slate-400 flex items-center justify-between">
              <span>GIN ts_rank_cd</span>
              <span className="text-white font-semibold">Weight: 0.8</span>
            </div>
          </div>

          {/* Signal 3: AST Symbols */}
          <div
            onClick={() => setActiveSignal("symbols")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "symbols"
                ? "bg-[#0E1420] border-white/40 text-white shadow-sm ring-1 ring-white/20"
                : "opacity-40 bg-[#090D14] border-white/5 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Signal 3 // Symbols
              </span>
              <FileCode2 className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <h4 className="font-semibold text-xs text-white">
              Exact AST Symbol Match
            </h4>
            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
              Deterministic matching against classes, functions, and interfaces parsed by Tree-sitter.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-slate-400 flex items-center justify-between">
              <span>B-Tree ILIKE</span>
              <span className="text-white font-semibold">Weight: 1.2</span>
            </div>
          </div>
        </div>

        {/* Dotted Flow Connector Lines into Fusion Engine */}
        <div className="hidden md:block py-1">
          <svg viewBox="0 0 900 48" className="w-full h-12" fill="none">
            <defs>
              <marker id="rrf-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFFFFF" />
              </marker>
            </defs>
            {/* 3 curved dotted lines converging to center */}
            <path d="M 150 0 C 150 28, 430 16, 450 44" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#rrf-arrow)" />
            <path d="M 450 0 L 450 44" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#rrf-arrow)" />
            <path d="M 750 0 C 750 28, 470 16, 450 44" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#rrf-arrow)" />
          </svg>
        </div>

        {/* Tier 2: The RRF Convergence Engine Box */}
        <div className="p-4 rounded-xl bg-[#0E1420] border border-white/20 flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center font-bold text-sm shrink-0 border border-white/20">
              Σ
            </div>
            <div>
              <div className="font-semibold text-white text-xs sm:text-sm">
                Reciprocal Rank Fusion Convergence Formula (Constant k = 60)
              </div>
              <code className="text-[11px] text-slate-300 mt-0.5 block">
                RRF_Score(d) = (1.0 / (60 + r_dense)) + (0.8 / (60 + r_bm25)) + (1.2 / (60 + r_symbols))
              </code>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-white bg-white/5 px-3 py-1.5 rounded-lg border border-white/10 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-300" />
            <span className="font-semibold">Sub-15ms Single SQL Query</span>
          </div>
        </div>

        {/* Dotted Flow Connector Line to Output Candidates */}
        <div className="hidden md:block py-1">
          <svg viewBox="0 0 900 24" className="w-full h-6" fill="none">
            <line x1="450" y1="0" x2="450" y2="24" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#rrf-arrow)" />
          </svg>
        </div>

        {/* Tier 3: Output Candidates Grid */}
        <div className="space-y-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block px-1">
            Simulated Query Output // Ranked Code Candidates
          </span>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CANDIDATES.map((cand) => {
              const isSelected = selectedCandidate.rank === cand.rank;
              return (
                <button
                  key={cand.rank}
                  onClick={() => setSelectedCandidate(cand)}
                  className={`text-left p-3.5 rounded-xl border transition-all text-xs cursor-pointer ${
                    isSelected
                      ? "bg-[#161E2E] border-white text-white ring-1 ring-white/50 shadow-md"
                      : "bg-[#0E1420] border-white/10 hover:border-white/25 text-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-white text-[11px]">Rank #{cand.rank}</span>
                    <span className="font-mono text-[10px] text-slate-300 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded">
                      Score: {cand.rrfScore.toFixed(4)}
                    </span>
                  </div>
                  <div className="font-mono font-bold text-white truncate">{cand.symbol}</div>
                  <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5">{cand.file}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Candidate Inspector Panel */}
      <div className="p-4 sm:p-5 bg-[#0D121D] border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono">
        <div>
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Selected Candidate Breakdown</span>
          <span className="text-white font-bold">{selectedCandidate.symbol}</span>
          <span className="text-slate-400 block text-[11px] font-sans mt-0.5">
            Dense Rank: #{selectedCandidate.denseRank} • BM25 Rank: #{selectedCandidate.bm25Rank} • AST Symbol Rank: #{selectedCandidate.symbolRank}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-black/40 border border-white/10 text-[11px] text-slate-300 shrink-0">
          Source: <code className="text-white">backend/app/modules/retrieval/services/semantic.py:16</code>
        </div>
      </div>
    </div>
  );
}
