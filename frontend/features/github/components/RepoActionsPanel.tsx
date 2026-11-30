"use client";

import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { useRepoActions } from "../api/queries";
import { formatTimeAgo } from "@/lib/utils";
import type { ActionsBucket } from "@/lib/types/github";

const BUCKET_ICON: Record<ActionsBucket, typeof CheckCircle2> = {
  success: CheckCircle2,
  failure: XCircle,
  pending: Clock,
};

const BUCKET_COLOR: Record<ActionsBucket, string> = {
  success: "text-emerald-500",
  failure: "text-rose-500",
  pending: "text-amber-500",
};

function formatDuration(totalSeconds: number | null | undefined) {
  if (totalSeconds == null) return "—";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const m = Math.floor(totalSeconds / 60);
  if (m < 60) {
    const s = totalSeconds % 60;
    return s === 0 ? `${m}m` : `${m}m ${s}s`;
  }
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm === 0 ? `${h}h` : `${h}h ${rm}m`;
}

interface Props {
  repositoryId: string;
  repositoryName?: string;
}

export function RepoActionsPanel({ repositoryId, repositoryName }: Props) {
  const { data, isLoading, isError } = useRepoActions(repositoryId);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border/50 bg-white p-5 text-xs text-muted">
        Loading CI health…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-border/50 bg-white p-5 text-xs text-muted">
        Could not load GitHub Actions history for this repository.
      </div>
    );
  }

  if (data.total === 0) {
    return (
      <div className="rounded-2xl border border-border/50 bg-white px-5 py-8 text-center">
        <Activity className="mx-auto h-5 w-5 text-muted/50" />
        <p className="mt-2 text-sm font-semibold text-foreground">
          No workflow runs yet
        </p>
        <p className="mt-1 text-xs text-muted">
          Push a commit or open a PR on this repository to see Actions history
          here.
        </p>
      </div>
    );
  }

  const stats = [
    {
      label: "Success rate",
      value: data.success_rate != null ? `${data.success_rate}%` : "—",
      sub: `${data.success}/${data.completed} completed`,
    },
    {
      label: "Avg duration",
      value: formatDuration(data.avg_duration_s),
      sub: "per completed run",
    },
    {
      label: "Runs tracked",
      value: String(data.total),
      sub: `${data.pending} in progress`,
    },
    {
      label: "Failing",
      value: String(data.failure),
      sub: "needs attention",
      alert: data.failure > 0,
    },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-border/50 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Activity className="h-4 w-4 text-accent" />
            CI health
          </h2>
          <p className="mt-0.5 text-[11px] text-muted">
            GitHub Actions
            {repositoryName ? ` · ${repositoryName}` : ""}
          </p>
        </div>
        <span className="text-xs font-medium text-muted">
          Last {data.total} runs
        </span>
      </div>

      <div className="grid grid-cols-2 divide-y divide-border/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {stats.map(({ label, value, sub, alert }) => (
          <div key={label} className="px-5 py-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {label}
            </p>
            <p
              className={`mt-1 font-serif text-xl font-semibold ${
                alert ? "text-rose-600" : "text-foreground"
              }`}
            >
              {value}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{sub}</p>
          </div>
        ))}
      </div>

      <div className="border-t border-border/40 px-5 py-4">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted">
          Reliability
        </h3>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted">Mean time to recovery</p>
            <p className="mt-0.5 font-serif text-lg font-semibold text-foreground">
              {formatDuration(data.reliability.mttr_s)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {data.reliability.recovered_episodes === 0
                ? "No failure→recovery episodes yet"
                : `${data.reliability.recovered_episodes} recovered episode${
                    data.reliability.recovered_episodes === 1 ? "" : "s"
                  }`}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <FlaskConical className="h-3 w-3" />
              Flaky workflows
            </p>
            {data.reliability.flaky_workflows.length === 0 ? (
              <p className="mt-1 text-[11px] text-muted">None detected.</p>
            ) : (
              <ul className="mt-1 space-y-0.5">
                {data.reliability.flaky_workflows.map((f) => (
                  <li key={f.name} className="text-[11px] text-foreground">
                    <span className="font-medium">{f.name}</span>
                    <span className="text-muted"> · {f.recoveries}× recovered</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {Object.keys(data.by_workflow).length > 0 && (
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-border/40 pt-3 text-[11px]">
            {Object.entries(data.by_workflow).map(([name, w]) => (
              <span key={name} className="text-muted">
                <span className="font-medium text-foreground">{name}</span>
                {" · "}
                {w.streak || 0} {w.streak_type ?? "—"} in a row
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border/40 px-5 py-4">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted">
          Recent runs
        </h3>
        <ul className="mt-2 divide-y divide-border/40">
          {data.runs.slice(0, 10).map((run) => {
            const Icon = BUCKET_ICON[run.bucket];
            return (
              <li key={run.id ?? `${run.name}-${run.created_at}`} className="flex items-center gap-3 py-2.5">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${BUCKET_COLOR[run.bucket]}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">
                    {run.name}
                  </p>
                  <p className="truncate font-mono text-[10px] text-muted">
                    {run.branch ?? "—"}
                    {run.event ? ` · ${run.event}` : ""}
                    {run.actor ? ` · ${run.actor}` : ""}
                    {run.created_at ? ` · ${formatTimeAgo(run.created_at)}` : ""}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-muted">
                  {formatDuration(run.duration_s)}
                </span>
                {run.html_url && (
                  <a
                    href={run.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-slate-100 hover:text-foreground"
                    title="Open run on GitHub"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
