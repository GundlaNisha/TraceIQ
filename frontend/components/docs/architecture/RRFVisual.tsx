"use client";

import React, { useState } from "react";
import {
  Binary,
  Search,
  Database,
  FileCode2,
  Sparkles,
  ArrowRight,
  Zap,
  CheckCircle2,
  Filter,
  Layers,
  Code2,
  Cpu,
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
    <div className="my-6 rounded-2xl bg-[#030712] text-slate-200 border border-white/15 overflow-hidden shadow-2xl relative font-sans">
      
      {/* Archify Top Control Bar */}
      <div className="px-5 py-3.5 bg-[#090F1E] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Binary className="w-4 h-4 text-purple-400" />
            <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
              TRI-SIGNAL RECIPROCAL RANK FUSION (RRF k=60)
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
            DATAFLOW v2.17
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Sub-15ms Fusion
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
            Zero LLM Re-rank
          </span>
        </div>
      </div>

      {/* Signal Mode Tabs */}
      <div className="px-5 py-3 bg-[#0B132B]/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          <button
            onClick={() => setActiveSignal("all")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              activeSignal === "all"
                ? "bg-purple-500/20 text-purple-300 border border-purple-400/50 shadow-sm"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <span>All 3 Signals (Fused)</span>
          </button>
          <button
            onClick={() => setActiveSignal("dense")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              activeSignal === "dense"
                ? "bg-blue-500/20 text-blue-300 border border-blue-400/50 shadow-sm"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <span>Dense Vectors (w=1.0)</span>
          </button>
          <button
            onClick={() => setActiveSignal("bm25")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              activeSignal === "bm25"
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/50 shadow-sm"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <span>BM25 Full-Text (w=0.8)</span>
          </button>
          <button
            onClick={() => setActiveSignal("symbols")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              activeSignal === "symbols"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 shadow-sm"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <span>AST Symbols (w=1.2)</span>
          </button>
        </div>

        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>Click candidate to view rank math</span>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="p-6 relative bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] space-y-6">
        
        {/* 3 Input Signal Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Signal 1: Dense Vectors */}
          <div
            onClick={() => setActiveSignal("dense")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "dense"
                ? "bg-blue-950/30 border-blue-500/50 text-white shadow-sm ring-1 ring-blue-500/30"
                : "opacity-35 bg-white/[0.02] border-white/10 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-blue-300 bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 rounded-full">
                Signal 1 // w=1.0
              </span>
              <Sparkles className="w-4 h-4 text-blue-400" />
            </div>
            <h4 className="font-serif font-bold text-sm text-white group-hover:text-blue-300 transition-colors">
              Dense Vector Embeddings
            </h4>
            <p className="text-xs text-slate-300 mt-1 line-clamp-2">
              Google Gemini 2.0 384d matryoshka embeddings with hierarchical context breadcrumbs.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-blue-300 flex items-center justify-between">
              <span>pgvector Cosine Distance (&lt;=&gt;)</span>
              <span className="text-slate-400">HNSW Index</span>
            </div>
          </div>

          {/* Signal 2: BM25 Lexical */}
          <div
            onClick={() => setActiveSignal("bm25")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "bm25"
                ? "bg-indigo-950/30 border-indigo-500/50 text-white shadow-sm ring-1 ring-indigo-500/30"
                : "opacity-35 bg-white/[0.02] border-white/10 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-indigo-300 bg-indigo-500/20 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                Signal 2 // w=0.8
              </span>
              <Search className="w-4 h-4 text-indigo-400" />
            </div>
            <h4 className="font-serif font-bold text-sm text-white group-hover:text-indigo-300 transition-colors">
              Full-Text Pattern Matching
            </h4>
            <p className="text-xs text-slate-300 mt-1 line-clamp-2">
              PostgreSQL English dictionary tsvector matching exact error strings and variable names.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-indigo-300 flex items-center justify-between">
              <span>ts_rank_cd(chunk_tsvector)</span>
              <span className="text-slate-400">GIN Index</span>
            </div>
          </div>

          {/* Signal 3: AST Symbols */}
          <div
            onClick={() => setActiveSignal("symbols")}
            className={`p-4 rounded-xl border transition-all cursor-pointer relative group ${
              activeSignal === "all" || activeSignal === "symbols"
                ? "bg-emerald-950/30 border-emerald-500/50 text-white shadow-sm ring-1 ring-emerald-500/30"
                : "opacity-35 bg-white/[0.02] border-white/10 hover:opacity-70"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                Signal 3 // w=1.2
              </span>
              <FileCode2 className="w-4 h-4 text-emerald-400" />
            </div>
            <h4 className="font-serif font-bold text-sm text-white group-hover:text-emerald-300 transition-colors">
              Exact AST Symbol Match
            </h4>
            <p className="text-xs text-slate-300 mt-1 line-clamp-2">
              Deterministic matching against classes, functions, and interfaces parsed by Tree-sitter.
            </p>
            <div className="mt-3 pt-2 border-t border-white/10 font-mono text-[10px] text-emerald-300 flex items-center justify-between">
              <span>code_symbols WHERE name ILIKE</span>
              <span className="text-slate-400">B-Tree Index</span>
            </div>
          </div>
        </div>

        {/* Fusion Formula Convergence Card */}
        <div className="p-4 rounded-xl bg-[#090F1E] border border-white/15 flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center font-bold text-base shrink-0 border border-purple-500/30">
              Σ
            </div>
            <div>
              <div className="font-bold text-white font-serif text-sm">
                Reciprocal Rank Fusion Convergence Function (k = 60)
              </div>
              <code className="text-[11px] text-amber-300 mt-0.5 block">
                RRF_Score(d) = (1.0 / (60 + r_dense)) + (0.8 / (60 + r_bm25)) + (1.2 / (60 + r_ast))
              </code>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span className="font-bold">Sub-15ms Single SQL Query</span>
          </div>
        </div>

        {/* Live Ranked Candidates Preview */}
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
                      ? "bg-purple-950/40 border-purple-500/60 ring-2 ring-purple-400 shadow-md text-white"
                      : "bg-white/5 border-white/10 hover:bg-white/10 text-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-purple-400 text-[11px]">Rank #{cand.rank}</span>
                    <span className="font-mono text-[10px] text-amber-300 bg-black/40 px-1.5 py-0.5 rounded">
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

      {/* Inspector Panel */}
      <div className="p-5 bg-[#090F1E] border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono">
        <div>
          <span className="text-[10px] uppercase text-slate-400 block font-bold">Selected Candidate Breakdown</span>
          <span className="text-white font-bold">{selectedCandidate.symbol}</span>
          <span className="text-slate-400 block text-[11px] font-sans mt-0.5">
            Dense Rank: #{selectedCandidate.denseRank} • BM25 Rank: #{selectedCandidate.bm25Rank} • AST Symbol Rank: #{selectedCandidate.symbolRank}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-black/40 border border-white/10 text-[11px] text-sky-300 shrink-0">
          Source: <code className="text-amber-300">backend/app/modules/retrieval/services/semantic.py:16</code>
        </div>
      </div>
    </div>
  );
}
