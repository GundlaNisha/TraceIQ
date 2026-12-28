"use client";

import React from "react";
import { Info, Lightbulb, AlertTriangle, ShieldAlert, CheckCircle2 } from "lucide-react";

interface Props {
  type?: "note" | "tip" | "warning" | "important" | "danger" | "success";
  title?: string;
  children: React.ReactNode;
}

export function DocsCallout({ type = "note", title, children }: Props) {
  const styles = {
    note: {
      bg: "bg-[#eaf1fc]/90 border-[#2f6bff]/25 text-[#081226]",
      label: "text-[#2f6bff]",
      icon: <Info className="w-4 h-4 text-[#2f6bff] shrink-0 mt-0.5" />,
      defaultTitle: "Note",
    },
    tip: {
      bg: "bg-emerald-50/90 border-[#2be39b]/45 text-[#081226]",
      label: "text-emerald-700",
      icon: <Lightbulb className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
      defaultTitle: "Tip",
    },
    warning: {
      bg: "bg-amber-50/90 border-amber-300/75 text-[#081226]",
      label: "text-amber-700",
      icon: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />,
      defaultTitle: "Warning",
    },
    important: {
      bg: "bg-[#f0f7ff] border-[#57c8ff]/50 text-[#081226]",
      label: "text-[#0b6ea8]",
      icon: <ShieldAlert className="w-4 h-4 text-[#2f6bff] shrink-0 mt-0.5" />,
      defaultTitle: "Important",
    },
    danger: {
      bg: "bg-rose-50/90 border-rose-300/75 text-[#081226]",
      label: "text-rose-700",
      icon: <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />,
      defaultTitle: "Caution",
    },
    success: {
      bg: "bg-emerald-50/90 border-[#2be39b]/45 text-[#081226]",
      label: "text-emerald-700",
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
      defaultTitle: "Success",
    },
  }[type];

  return (
    <div className={`my-4 p-4 rounded-2xl border ${styles.bg} text-xs leading-relaxed flex gap-3 items-start`}>
      {styles.icon}
      <div className="flex-1 space-y-1">
        <div className={`font-semibold text-[11px] uppercase tracking-[0.12em] font-[family-name:var(--landing-mono)] ${styles.label}`}>
          {title || styles.defaultTitle}
        </div>
        <div className="text-[#24395c] font-[family-name:var(--landing-body)] text-xs leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
