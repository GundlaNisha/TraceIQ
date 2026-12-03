"use client";

import { useState } from "react";
import {
  useRepositories,
  useDeleteRepository,
  useResyncRepository,
  useCancelRepositorySync,
} from "../api/queries";
import { useWorkspaceStore } from "@/stores/workspace";
import { type Repository } from "@/lib/types/api";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ExternalLink,
  FolderGit2,
  RefreshCw,
  Settings,
  Square,
  Trash2,
  Zap,
} from "lucide-react";
import { RepoSettingsModal } from "./RepoSettingsModal";
import { RepoActionsPanel } from "@/features/github/components/RepoActionsPanel";
import { useWorkspaceSummary } from "@/features/workspace/api/queries";

const STATUS_META: Record<
  string,
  { label: string; dot: string; text: string }
> = {
  pending: {
    label: "Pending",
    dot: "bg-slate-400",
    text: "text-slate-600",
  },
  syncing: {
    label: "Syncing",
    dot: "bg-blue-500",
    text: "text-blue-700",
  },
  completed: {
    label: "Ready",
    dot: "bg-emerald-500",
    text: "text-emerald-700",
  },
  failed: {
    label: "Failed",
    dot: "bg-rose-500",
    text: "text-rose-700",
  },
};

function stripProtocol(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\.git$/, "");
}

function automationLabel(repo: Repository) {
  const review = repo.auto_review_prs !== false;
  const comments = repo.auto_post_comments !== false;
  if (review && comments) return "Automation on";
  if (review) return "Auto-review on";
  if (comments) return "Auto-comments on";
  return "Manual mode";
}

function StatusText({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}>
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot} ${
          status === "syncing" ? "animate-pulse" : ""
        }`}
      />
      {meta.label}
    </span>
  );
}

interface RepoActionsProps {
  repo: Repository;
  isViewer: boolean;
  canDelete: boolean;
  isResyncPending: boolean;
  isCancelPending: boolean;
  deletingRepoId: string | null;
  onResync: (id: string) => void;
  onCancel: (id: string) => void;
  onSettings: (repo: Repository) => void;
  onDelete: (id: string) => void;
}

function RepoActions({
  repo,
  isViewer,
  canDelete,
  isResyncPending,
  isCancelPending,
  deletingRepoId,
  onResync,
  onCancel,
  onSettings,
  onDelete,
}: RepoActionsProps) {
  const isSyncing = repo.sync_status === "syncing";
  const isFailed = repo.sync_status === "failed";

  if (isViewer) {
    return (
      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-muted">
        Read-only
      </span>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
      {isSyncing ? (
        <Button
          variant="outline"
          size="sm"
          disabled={isCancelPending}
          className="h-9 w-full gap-1.5 border-amber-200 bg-amber-50 text-xs font-semibold text-amber-700 shadow-none hover:bg-amber-100 sm:w-auto"
          onClick={() => onCancel(repo.id)}
        >
          <Square className="h-3 w-3 fill-amber-700" />
          Stop sync
        </Button>
      ) : isFailed ? (
        <Button
          variant="outline"
          size="sm"
          disabled={isResyncPending}
          className="h-9 w-full gap-1.5 border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 shadow-none hover:bg-rose-100 sm:w-auto"
          onClick={() => onResync(repo.id)}
        >
          <Zap className="h-3 w-3" />
          Retry sync
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={isResyncPending}
          className="h-9 w-full gap-1.5 bg-accent px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-accent/90 sm:w-auto"
          onClick={() => onResync(repo.id)}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Sync &amp; Index
        </Button>
      )}

      <div className="flex items-center justify-end gap-1">
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 border-border/70 px-3 text-xs font-medium text-slate-600 shadow-none hover:bg-slate-50 hover:text-foreground"
          onClick={() => onSettings(repo)}
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </Button>
        {canDelete && (
          <Button
            variant="ghost"
            size="sm"
            disabled={deletingRepoId === repo.id}
            className="h-9 w-9 px-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
            title={`Delete ${repo.name}`}
            aria-label={`Delete ${repo.name}`}
            onClick={() => onDelete(repo.id)}
          >
            {deletingRepoId === repo.id ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-rose-600" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

function RepositorySkeleton() {
  return (
    <div
      className="space-y-3 rounded-2xl border border-border/50 bg-white p-5"
      aria-label="Loading repositories"
    >
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex animate-pulse items-center gap-4">
          <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-100" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-40 rounded bg-slate-200" />
            <div className="h-2.5 w-64 max-w-full rounded bg-slate-100" />
          </div>
          <div className="h-8 w-28 rounded-lg bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function RepositoryList() {
  const { data: repos, isLoading, isError, refetch } = useRepositories();
  const { mutate: deleteRepo } = useDeleteRepository();
  const { mutate: resyncRepo, isPending: isResyncPending } =
    useResyncRepository();
  const { mutate: cancelSync, isPending: isCancelPending } =
    useCancelRepositorySync();
  const { activeRepositoryId, setActiveRepositoryId, activeWorkspaceId } =
    useWorkspaceStore();
  const { data: wsSummary } = useWorkspaceSummary(activeWorkspaceId || "");
  const [deletingRepoId, setDeletingRepoId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteRepo = (id: string) => {
    setDeleteError(null);
    setDeletingRepoId(id);
    deleteRepo(id, {
      onSuccess: () => {
        if (activeRepositoryId === id) {
          setActiveRepositoryId(null);
        }
      },
      onError: (err: unknown) => {
        setDeleteError(
          err instanceof Error ? err.message : "Failed to delete repository"
        );
      },
      onSettled: () => {
        setDeletingRepoId(null);
      },
    });
  };
  const isViewer = Boolean(
    activeWorkspaceId && wsSummary?.user_role === "viewer"
  );
  const canDelete = Boolean(
    !activeWorkspaceId ||
      wsSummary?.user_role === "owner" ||
      wsSummary?.user_role === "admin"
  );
  const [selectedRepoForSettings, setSelectedRepoForSettings] =
    useState<Repository | null>(null);

  if (isLoading) return <RepositorySkeleton />;

  if (isError) {
    return (
      <div className="rounded-2xl border border-border/60 bg-white px-6 py-10 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-foreground">
          Couldn&apos;t load repositories
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
          Check that the backend and database are running, then try again.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-4 gap-1.5 text-xs"
          onClick={() => refetch()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </Button>
      </div>
    );
  }

  if (!repos?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border/70 bg-white/60 px-6 py-14 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-accent/10 text-accent">
          <FolderGit2 className="h-5 w-5" />
        </div>
        <h3 className="mt-3 font-serif text-lg font-semibold text-foreground">
          No repositories connected
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">
          Add a repository to start analyzing your codebase and automating PR
          reviews.
        </p>
      </div>
    );
  }

  const selectedRepo = repos.find(
    (repo: Repository) => repo.id === activeRepositoryId
  );

  const actionProps = {
    isViewer,
    canDelete: canDelete && !isViewer,
    isResyncPending,
    isCancelPending,
    deletingRepoId,
    onResync: resyncRepo,
    onCancel: cancelSync,
    onSettings: setSelectedRepoForSettings,
    onDelete: handleDeleteRepo,
  };

  return (
    <>
      {deleteError && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{deleteError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="font-medium text-rose-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
      <section className="overflow-hidden rounded-2xl border border-border/50 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Connected repositories
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Select a name to view its CI health below.
            </p>
          </div>
          <span className="text-xs font-medium text-muted">
            {repos.length} {repos.length === 1 ? "repository" : "repositories"}
          </span>
        </div>

        <ul className="divide-y divide-border/40">
          {repos.map((repo: Repository) => {
            const isActive = repo.id === activeRepositoryId;
            const statusLabel =
              (STATUS_META[repo.sync_status] ?? STATUS_META.pending).label;
            const metadata = [
              statusLabel,
              repo.workspace_name || "Personal",
              repo.default_branch || "main",
              automationLabel(repo),
            ].join(" · ");

            return (
              <li
                key={repo.id}
                className={`flex flex-col gap-3 border-l-2 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${
                  isActive
                    ? "border-l-accent bg-accent/[0.025]"
                    : "border-l-transparent hover:bg-slate-50/70"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isActive
                        ? "bg-accent/10 text-accent"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <FolderGit2 className="h-4 w-4" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveRepositoryId(repo.id)}
                        className={`truncate text-sm font-semibold transition-colors hover:text-accent ${
                          isActive ? "text-accent" : "text-foreground"
                        }`}
                        title={`View CI health for ${repo.name}`}
                      >
                        {repo.name}
                      </button>
                      {isActive && (
                        <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent">
                          Selected
                        </span>
                      )}
                    </div>

                    <a
                      href={repo.repo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 flex min-w-0 items-center gap-1 font-mono text-[11px] text-muted transition-colors hover:text-accent"
                      title={repo.repo_url}
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span className="truncate">{stripProtocol(repo.repo_url)}</span>
                    </a>

                    <p
                      className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted"
                      title={metadata}
                    >
                      <StatusText status={repo.sync_status} />
                      <span className="text-border">·</span>
                      <span className="truncate">
                        {repo.workspace_name || "Personal"}
                      </span>
                      <span className="text-border">·</span>
                      <span className="truncate">
                        {repo.default_branch || "main"}
                      </span>
                      <span className="text-border">·</span>
                      <span className="truncate">{automationLabel(repo)}</span>
                    </p>
                  </div>
                </div>

                <RepoActions repo={repo} {...actionProps} />
              </li>
            );
          })}
        </ul>
      </section>

      {selectedRepo && (
        <RepoActionsPanel
          repositoryId={selectedRepo.id}
          repositoryName={selectedRepo.name}
        />
      )}

      <RepoSettingsModal
        repo={selectedRepoForSettings}
        isOpen={Boolean(selectedRepoForSettings)}
        onClose={() => setSelectedRepoForSettings(null)}
      />
    </>
  );
}
