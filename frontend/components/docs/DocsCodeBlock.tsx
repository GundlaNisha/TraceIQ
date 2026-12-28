"use client";

import React, { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

interface Props {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
}

export function DocsCodeBlock({ code, language = "bash", filename, showLineNumbers = false }: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code.trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lines = code.trim().split("\n");

  return (
    <div className="my-4 rounded-2xl bg-[#071530] text-[#e8f0ff] border border-[#96beff]/15 overflow-hidden shadow-[0_14px_34px_rgba(4,12,34,0.14)] text-xs font-[family-name:var(--landing-mono)]">
      {/* Code Header Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#040c22]/70 border-b border-[#96beff]/15 text-[11px] text-[#9bb3d9]">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-[#57c8ff]" />
          <span className="font-semibold text-white">{filename || language}</span>
        </div>
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/15 border border-[#96beff]/15 text-[#d6e2f3] hover:text-white transition-colors text-[10px] cursor-pointer"
          title="Copy code to clipboard"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[#2be39b]" />
              <span className="text-[#2be39b] font-semibold">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3 opacity-80" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Content */}
      <div className="p-4 overflow-x-auto leading-relaxed text-[#d6e2f3]">
        {showLineNumbers ? (
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-white/5">
                  <td className="pr-4 text-right select-none text-[#56688a] font-[family-name:var(--landing-mono)] text-[10px] w-6">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre font-[family-name:var(--landing-mono)]">{line}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <pre className="whitespace-pre font-[family-name:var(--landing-mono)]">{code.trim()}</pre>
        )}
      </div>
    </div>
  );
}
