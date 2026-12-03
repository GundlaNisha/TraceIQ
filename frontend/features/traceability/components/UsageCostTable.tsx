"use client";

import { useMemo, useState } from "react";
import { useUsageSummary } from "../api/queries";
import type {
  UsageGroup,
  UsageModelBreakdown,
  UsageRequirementBreakdown,
} from "@/lib/types/api";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Coins,
  FileText,
  Layers,
  RefreshCw,
  Server,
} from "lucide-react";

type ViewMode = "service" | "requirement";

function compactNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(value);
}

function exactNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString() : "0";
}

function formatCost(value: string | number): string {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount === 0) return "$0.0000";
  if (amount < 0.000001) return "<$0.000001";
  if (amount < 0.0001) return `$${amount.toFixed(6)}`;
  return `$${amount.toFixed(4)}`;
}

function CostCell({ value }: { value: string | number }) {
  const amount = typeof value === "number" ? value : Number(value);
  return (
    <span
      className="font-mono tabular-nums text-foreground"
      title={Number.isFinite(amount) ? `$${amount.toFixed(8)}` : undefined}
    >
      {formatCost(value)}
    </span>
  );
}

function TokenCell({ value }: { value: number }) {
  return (
    <span className="font-mono tabular-nums text-muted-foreground" title={exactNumber(value)}>
      {compactNumber(value)}
    </span>
  );
}

function CallsCell({
  calls,
  failed,
  cacheHits,
}: {
  calls: number;
  failed?: number;
  cacheHits?: number;
}) {
  const details = [
    failed && failed > 0 ? `${failed} failed` : null,
    cacheHits && cacheHits > 0 ? `${cacheHits} cache hit${cacheHits === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return (
    <span
      className="font-mono tabular-nums text-foreground"
      title={details.length ? details.join(" · ") : undefined}
    >
      {exactNumber(calls)}
    </span>
  );
}

function ModelRow({
  model,
  totalCost,
}: {
  model: UsageModelBreakdown;
  totalCost: number;
}) {
  const share = totalCost > 0 ? (Number(model.cost) / totalCost) * 100 : 0;
  return (
    <tr className="border-b border-border/20 last:border-0 bg-slate-50/40">
      <td className="px-3 py-2.5 pl-10">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] text-muted-foreground">└</span>
          <span className="text-[11px] font-medium text-foreground truncate" title={`${model.provider} · ${model.model}`}>
            {model.model}
          </span>
          <span className="text-[10px] text-muted-foreground/70 shrink-0">{model.provider}</span>
          {model.unpriced_calls > 0 && (
            <AlertTriangle
              className="w-3 h-3 text-amber-500 shrink-0"
              aria-label={`${model.unpriced_calls} unpriced call${model.unpriced_calls === 1 ? "" : "s"}`}
            />
          )}
        </div>
      </td>
      <td className="px-3 py-2.5 text-right text-[11px]">
        <CallsCell
          calls={model.calls}
          failed={model.failed_calls}
          cacheHits={model.cache_hits}
        />
      </td>
      <td className="px-3 py-2.5 text-right text-[11px]">
        <TokenCell value={model.input_tokens} />
      </td>
      <td className="px-3 py-2.5 text-right text-[11px]">
        <TokenCell value={model.output_tokens} />
      </td>
      <td className="px-3 py-2.5 text-right text-[11px]">
        <TokenCell value={model.total_tokens} />
      </td>
      <td className="px-3 py-2.5 text-right text-[11px]">
        <CostCell value={model.cost} />
      </td>
      <td className="px-3 py-2.5 text-right text-[11px] text-muted-foreground">
        {share.toFixed(1)}%
      </td>
    </tr>
  );
}

function ServiceRow({
  group,
  totalCost,
  expanded,
  onToggle,
}: {
  group: UsageGroup;
  totalCost: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const share = totalCost > 0 ? (Number(group.cost) / totalCost) * 100 : 0;
  const modelSummary = Array.from(
    new Set(group.models.map((model) => `${model.provider} · ${model.model}`))
  ).join(", ");
  return (
    <>
      <tr className="border-b border-border/40 hover:bg-slate-50/60 transition-colors">
        <td className="px-3 py-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex items-start gap-1.5 text-left group"
          >
            <span className="mt-0.5 text-muted-foreground group-hover:text-foreground transition-colors">
              {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-foreground">{group.label}</span>
                {group.unpriced_calls > 0 && (
                  <AlertTriangle
                    className="w-3 h-3 text-amber-500"
                    aria-label={`${group.unpriced_calls} unpriced call${group.unpriced_calls === 1 ? "" : "s"}`}
                  />
                )}
              </span>
              <span className="block text-[10px] text-muted-foreground/80 truncate" title={modelSummary}>
                {modelSummary || "unknown provider"}
              </span>
            </span>
          </button>
        </td>
        <td className="px-3 py-3 text-right text-xs">
          <CallsCell
            calls={group.calls}
            failed={group.failed_calls}
            cacheHits={group.cache_hits}
          />
        </td>
        <td className="px-3 py-3 text-right text-xs">
          <TokenCell value={group.input_tokens} />
        </td>
        <td className="px-3 py-3 text-right text-xs">
          <TokenCell value={group.output_tokens} />
        </td>
        <td className="px-3 py-3 text-right text-xs">
          <TokenCell value={group.total_tokens} />
        </td>
        <td className="px-3 py-3 text-right text-xs">
          <CostCell value={group.cost} />
        </td>
        <td className="px-3 py-3">
          <div className="flex items-center justify-end gap-2">
            <span className="text-[11px] text-muted-foreground tabular-nums">{share.toFixed(1)}%</span>
            <div className="w-14 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
              />
            </div>
          </div>
        </td>
      </tr>
      {expanded &&
        group.models.map((model) => (
          <ModelRow key={`${group.service}:${model.provider}:${model.model}`} model={model} totalCost={totalCost} />
        ))}
    </>
  );
}

function ServiceView({ groups, totalCost }: { groups: UsageGroup[]; totalCost: number }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm border-collapse">
        <caption className="sr-only">AI usage and cost by service and model</caption>
        <thead>
          <tr className="border-b border-border/40 bg-slate-50/70">
            <th scope="col" className="text-left px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Service
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Calls
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Input
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Output
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Total tokens
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Est. cost
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <ServiceRow
              key={group.service}
              group={group}
              totalCost={totalCost}
              expanded={Boolean(expanded[group.service])}
              onToggle={() =>
                setExpanded((prev) => ({ ...prev, [group.service]: !prev[group.service] }))
              }
            />
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border/60 bg-slate-50/70">
            <td className="px-3 py-3 text-xs font-bold text-foreground">Total</td>
            <td className="px-3 py-3 text-right text-xs">
              <CallsCell calls={groups.reduce((sum, group) => sum + group.calls, 0)} />
            </td>
            <td className="px-3 py-3 text-right text-xs">
              <TokenCell value={groups.reduce((sum, group) => sum + group.input_tokens, 0)} />
            </td>
            <td className="px-3 py-3 text-right text-xs">
              <TokenCell value={groups.reduce((sum, group) => sum + group.output_tokens, 0)} />
            </td>
            <td className="px-3 py-3 text-right text-xs">
              <TokenCell value={groups.reduce((sum, group) => sum + group.total_tokens, 0)} />
            </td>
            <td className="px-3 py-3 text-right text-xs font-semibold">
              <CostCell value={totalCost} />
            </td>
            <td className="px-3 py-3 text-right text-[11px] text-muted-foreground">100%</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RequirementView({ rows }: { rows: UsageRequirementBreakdown[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm border-collapse">
        <caption className="sr-only">AI usage and cost by requirement</caption>
        <thead>
          <tr className="border-b border-border/40 bg-slate-50/70">
            <th scope="col" className="text-left px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Requirement
            </th>
            <th scope="col" className="text-left px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Repository
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Calls
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Total tokens
            </th>
            <th scope="col" className="text-right px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Est. cost
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.requirement_id}:${row.repository_id ?? ""}`} className="border-b border-border/40 last:border-0 hover:bg-slate-50/60 transition-colors">
              <td className="px-3 py-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-foreground line-clamp-1" title={row.title}>
                    {row.title}
                  </span>
                  {row.unpriced_calls > 0 && (
                    <AlertTriangle
                      className="w-3 h-3 text-amber-500 shrink-0"
                      aria-label={`${row.unpriced_calls} unpriced call${row.unpriced_calls === 1 ? "" : "s"}`}
                    />
                  )}
                </div>
              </td>
              <td className="px-3 py-3 text-[11px] text-muted-foreground">
                {row.repository_name ?? "—"}
              </td>
              <td className="px-3 py-3 text-right text-xs">
                <CallsCell calls={row.calls} />
              </td>
              <td className="px-3 py-3 text-right text-xs">
                <TokenCell value={row.total_tokens} />
              </td>
              <td className="px-3 py-3 text-right text-xs">
                <CostCell value={row.cost} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UsageCostTable({ repositoryId }: { repositoryId?: string | null }) {
  const [view, setView] = useState<ViewMode>("service");
  const { data, isLoading, isError, refetch } = useUsageSummary(repositoryId);

  const totalCost = useMemo(() => Number(data?.totals.cost ?? 0), [data]);

  return (
    <section
      aria-labelledby="usage-cost-heading"
      className="bg-white/80 backdrop-blur-md rounded-2xl border border-border/50 shadow-sm overflow-hidden"
    >
      <div className="p-5 md:p-6 border-b border-border/40 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
              <Coins className="w-3.5 h-3.5" />
              AI Usage &amp; Cost
            </div>
            <h2 id="usage-cost-heading" className="text-xl font-serif font-bold text-foreground mt-1">
              Token spend across TraceIQ services
            </h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-2xl leading-relaxed">
              Every AI call is metered per provider attempt. Costs are estimated from LiteLLM pricing and
              are shown in USD.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="rounded-xl bg-slate-50 border border-border/40 px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total spend</div>
              <div className="text-2xl font-serif font-bold text-foreground tabular-nums">
                {isLoading ? "…" : formatCost(data?.totals.cost ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-border/40 px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total tokens</div>
              <div
                className="text-2xl font-serif font-bold text-foreground tabular-nums"
                title={exactNumber(data?.totals.total_tokens ?? 0)}
              >
                {isLoading ? "…" : compactNumber(data?.totals.total_tokens ?? 0)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setView("service")}
              aria-pressed={view === "service"}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                view === "service"
                  ? "bg-foreground text-background shadow-sm"
                  : "bg-slate-100/80 text-muted-foreground hover:text-foreground hover:bg-slate-100"
              }`}
            >
              <Server className="w-3.5 h-3.5" /> By service
            </button>
            <button
              type="button"
              onClick={() => setView("requirement")}
              aria-pressed={view === "requirement"}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                view === "requirement"
                  ? "bg-foreground text-background shadow-sm"
                  : "bg-slate-100/80 text-muted-foreground hover:text-foreground hover:bg-slate-100"
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> By requirement
            </button>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {data?.tracking_since ? (
              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Layers className="w-3 h-3" />
                Tracking since {formatDateTime(data.tracking_since)}
              </span>
            ) : !isLoading ? (
              <span className="text-[11px] text-muted-foreground">
                Tracking starts when the next AI job runs
              </span>
            ) : null}
          </div>
        </div>

        {!isLoading && (data?.totals.unpriced_calls ?? 0) > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3 py-2.5 text-[11px] text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>
              {exactNumber(data?.totals.unpriced_calls ?? 0)} call
              {(data?.totals.unpriced_calls ?? 0) === 1 ? "" : "s"} used a model without a known price and
              {data?.totals.unpriced_calls === 1 ? " is" : " are"} excluded from the dollar total. Add an
              entry to <code className="font-mono">AI_PRICE_OVERRIDES</code> to price them.
            </span>
          </div>
        )}
      </div>

      {isError ? (
        <div className="py-14 text-center flex flex-col items-center gap-2">
          <AlertTriangle className="w-7 h-7 text-rose-500" />
          <p className="text-sm font-semibold text-foreground">Failed to load AI usage</p>
          <p className="text-xs text-muted-foreground">Please check API connectivity and try again.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="mt-1 gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div className="p-5 space-y-2.5" aria-busy="true" aria-label="Loading AI usage">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-10 rounded-lg bg-slate-100/80 animate-pulse" />
          ))}
        </div>
      ) : !data || data.groups.length === 0 ? (
        <div className="py-14 text-center flex flex-col items-center gap-2">
          <Coins className="w-8 h-8 text-muted-foreground/50" />
          <p className="text-sm font-semibold text-foreground">No AI usage recorded yet</p>
          <p className="text-xs text-muted-foreground">Tracking starts when the next AI job runs.</p>
        </div>
      ) : view === "service" ? (
        <ServiceView groups={data.groups} totalCost={totalCost} />
      ) : data.by_requirement.length === 0 ? (
        <div className="py-14 text-center flex flex-col items-center gap-2">
          <FileText className="w-8 h-8 text-muted-foreground/50" />
          <p className="text-sm font-semibold text-foreground">No requirement-scoped usage yet</p>
          <p className="text-xs text-muted-foreground">
            Requirement costs appear after impact analysis, PR review, or agent runs.
          </p>
        </div>
      ) : (
        <RequirementView rows={data.by_requirement} />
      )}
    </section>
  );
}
