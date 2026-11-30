"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRequirements, useRequirementVersions } from "../api/queries";
import { useTriggerAnalysis } from "@/features/analysis/api/queries";
import { useSyncJiraRequirement } from "@/features/jira/api/queries";
import { type Requirement, type RequirementVersion } from "@/lib/types/api";
import { Button } from "@/components/ui/button";
import { JiraTransitionModal } from "@/features/jira/components/JiraTransitionModal";
import { JiraPostCommentModal } from "@/features/jira/components/JiraPostCommentModal";
import { RequirementForm } from "./RequirementForm";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeleteRequirement } from "../api/queries";
import {
  ArrowLeft,
  Check,
  Copy,
  Edit2,
  ExternalLink,
  FileText,
  GitBranch,
  History,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { formatTimeAgo, formatDateTime } from "@/lib/utils";

interface Props {
  repoId?: string | null;
  isViewer?: boolean;
  isJiraConfigured?: boolean;
  onOpenJiraImport?: () => void;
}

function statusStyle(status?: string | null) {
  const value = (status || "").toLowerCase();
  if (
    value.includes("done") ||
    value.includes("closed") ||
    value.includes("resolved")
  ) {
    return { dot: "bg-emerald-500", text: "text-emerald-700" };
  }
  if (
    value.includes("progress") ||
    value.includes("review") ||
    value.includes("testing")
  ) {
    return { dot: "bg-blue-500", text: "text-blue-700" };
  }
  return { dot: "bg-slate-400", text: "text-slate-600" };
}

function StatusText({ status }: { status?: string | null }) {
  if (!status) return null;
  const style = statusStyle(status);

  return (
    <span className={`inline-flex items-center gap-1.5 ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

function RequirementMeta({ req }: { req: Requirement }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
      {req.jira_issue_key && (
        <a
          href={
            req.jira_issue_url ||
            `https://atlassian.net/browse/${req.jira_issue_key}`
          }
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-mono font-semibold text-foreground underline decoration-border underline-offset-2 transition-colors hover:text-accent"
          title="Open issue in Jira"
        >
          {req.jira_issue_key}
          <ExternalLink className="h-2.5 w-2.5 opacity-60" />
        </a>
      )}
      <StatusText status={req.jira_status} />
      <span className="truncate">{req.workspace_name || "Personal"}</span>
      {req.repository_name && (
        <span className="max-w-[220px] truncate font-mono">
          {req.repository_name}
        </span>
      )}
      <span className="font-mono">v{req.version_number}</span>
      <span title={req.updated_at ? formatDateTime(req.updated_at) : undefined}>
        Updated {req.updated_at ? formatTimeAgo(req.updated_at) : "never"}
      </span>
    </div>
  );
}

interface JiraActionsProps {
  req: Requirement;
  syncingId: string | null;
  onSync: (req: Requirement) => void;
  onTransition: (req: Requirement) => void;
  onComment: (req: Requirement) => void;
}

function JiraActions({
  req,
  syncingId,
  onSync,
  onTransition,
  onComment,
}: JiraActionsProps) {
  if (!req.jira_issue_key) return null;

  const iconClass =
    "flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-accent disabled:opacity-50";

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => onSync(req)}
        disabled={syncingId === req.id}
        className={iconClass}
        title="Sync latest changes from Jira"
        aria-label={`Sync ${req.jira_issue_key} from Jira`}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${
            syncingId === req.id ? "animate-spin text-accent" : ""
          }`}
        />
      </button>
      <button
        type="button"
        onClick={() => onTransition(req)}
        className={iconClass}
        title="Transition Jira workflow status"
        aria-label="Transition Jira workflow status"
      >
        <GitBranch className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onComment(req)}
        className={iconClass}
        title="Post analysis comment to Jira"
        aria-label="Post analysis comment to Jira"
      >
        <MessageSquare className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function RequirementList({
  repoId,
  isViewer = false,
  isJiraConfigured = false,
  onOpenJiraImport,
}: Props) {
  const { data: requirements, isLoading } = useRequirements(repoId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"spec" | "history">("spec");
  const [copiedSpec, setCopiedSpec] = useState(false);

  const [editingReq, setEditingReq] = useState<Requirement | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [transitionModalReq, setTransitionModalReq] =
    useState<Requirement | null>(null);
  const [commentModalReq, setCommentModalReq] = useState<Requirement | null>(
    null
  );
  const workAreaRef = useRef<HTMLDivElement | null>(null);

  const { data: versions, isLoading: isLoadingVersions } =
    useRequirementVersions(selectedId);
  const { mutate: triggerAnalysis, isPending: isAnalyzing } =
    useTriggerAnalysis();
  const { mutate: deleteRequirement, isPending: isDeleting } =
    useDeleteRequirement();
  const { mutateAsync: syncJira } = useSyncJiraRequirement();
  const router = useRouter();

  const selectedReq = useMemo(
    () => requirements?.find((r) => r.id === selectedId) ?? null,
    [requirements, selectedId]
  );

  const filteredRequirements = useMemo(() => {
    if (!requirements) return [];
    if (!searchQuery.trim()) return requirements;
    const q = searchQuery.toLowerCase();
    return requirements.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.jira_issue_key && r.jira_issue_key.toLowerCase().includes(q)) ||
        (r.repository_name && r.repository_name.toLowerCase().includes(q))
    );
  }, [requirements, searchQuery]);

  useEffect(() => {
    if (
      selectedId &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      workAreaRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [selectedId]);

  const handleSyncJira = async (reqId: string) => {
    setSyncingId(reqId);
    try {
      await syncJira({ requirement_id: reqId });
    } catch (err) {
      console.error("Failed to sync Jira requirement", err);
    } finally {
      setSyncingId(null);
    }
  };

  const handleAnalyze = (req: Requirement) => {
    triggerAnalysis(req.id, {
      onSuccess: (data) => {
        router.push(`/analysis/${data.job_id}`);
      },
      onError: (error) => {
        console.error("Failed to trigger analysis", error);
      },
    });
  };

  const handleCopySpec = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSpec(true);
    setTimeout(() => setCopiedSpec(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border/50 bg-white px-6 py-14 text-center text-xs text-muted">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-accent" />
        <p className="mt-3">Loading requirements…</p>
      </div>
    );
  }

  if (!requirements?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border/70 bg-white/60 px-6 py-14 text-center">
        <FileText className="mx-auto h-6 w-6 text-muted/50" />
        <h3 className="mt-3 font-serif text-lg font-semibold text-foreground">
          No requirements found
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">
          Create a requirement manually or import issues from your connected
          Jira workspace to begin impact analysis.
        </p>
        {!isViewer && onOpenJiraImport && (
          <Button
            type="button"
            variant="outline"
            onClick={onOpenJiraImport}
            className="mt-4 h-9 gap-1.5 border-border/70 text-xs font-semibold shadow-none"
          >
            <Zap className="h-3.5 w-3.5 text-blue-600" />
            {isJiraConfigured
              ? "Fetch requirements from Jira"
              : "Connect Jira & fetch requirements"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        ref={workAreaRef}
        className="overflow-hidden rounded-2xl border border-border/50 bg-white shadow-sm md:grid md:h-[calc(100dvh-17rem)] md:min-h-[540px] md:grid-cols-[320px_minmax(0,1fr)] lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]"
      >
        {/* Requirement list */}
        <aside
          className={`min-h-0 flex-col border-border/50 md:flex md:border-r ${
            selectedReq ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="shrink-0 border-b border-border/50 px-4 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Requirements
              </h2>
              <span className="text-xs font-medium text-muted">
                {requirements.length}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              {searchQuery.trim()
                ? `${filteredRequirements.length} of ${requirements.length} shown`
                : "Select a requirement to inspect its details."}
            </p>
          </div>

          <div className="shrink-0 border-b border-border/50 px-4 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requirements..."
                className="h-9 w-full rounded-lg border border-border/60 bg-white pl-9 pr-8 text-xs transition-colors placeholder:text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted transition-colors hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {filteredRequirements.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Search className="mx-auto h-5 w-5 text-muted/50" />
                <p className="mt-2 text-xs text-muted">
                  No requirements match &quot;{searchQuery}&quot;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-2 text-[11px] font-semibold text-accent hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-border/40">
                {filteredRequirements.map((req: Requirement) => {
                  const isSelected = selectedId === req.id;

                  return (
                    <li key={req.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(req.id);
                          setActiveTab("spec");
                        }}
                        aria-current={isSelected ? "true" : undefined}
                        className={`flex w-full flex-col border-l-2 px-4 py-3 text-left transition-colors ${
                          isSelected
                            ? "border-l-accent bg-accent/[0.035]"
                            : "border-l-transparent hover:bg-slate-50"
                        }`}
                      >
                        <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-foreground">
                          {req.title}
                        </span>
                        <span className="mt-1.5 flex min-w-0 items-center gap-2 text-[11px] text-muted">
                          {req.jira_issue_key && (
                            <span className="shrink-0 font-mono font-semibold text-foreground/80">
                              {req.jira_issue_key}
                            </span>
                          )}
                          <StatusText status={req.jira_status} />
                          <span className="truncate">
                            {req.repository_name || "Personal"}
                          </span>
                          <span className="ml-auto shrink-0 font-mono">
                            v{req.version_number}
                          </span>
                        </span>
                        <span className="mt-0.5 text-[10px] text-muted">
                          Updated{" "}
                          {req.updated_at
                            ? formatTimeAgo(req.updated_at)
                            : "never"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Requirement detail */}
        <section
          className={`min-h-0 min-w-0 flex-1 flex-col bg-white ${
            selectedReq ? "flex" : "hidden md:flex"
          }`}
        >
          {selectedReq ? (
            <>
              <div className="shrink-0 border-b border-border/50 px-5 py-4">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground md:hidden"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to requirements
                </button>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-semibold leading-snug text-foreground">
                      {selectedReq.title}
                    </h2>
                    <div className="mt-2">
                      <RequirementMeta req={selectedReq} />
                    </div>
                  </div>

                  {!isViewer && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <JiraActions
                        req={selectedReq}
                        syncingId={syncingId}
                        onSync={(item) => handleSyncJira(item.id)}
                        onTransition={setTransitionModalReq}
                        onComment={setCommentModalReq}
                      />
                      <button
                        type="button"
                        onClick={() => setEditingReq(selectedReq)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-accent"
                        title="Edit requirement"
                        aria-label="Edit requirement"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(selectedReq.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        title="Delete requirement"
                        aria-label="Delete requirement"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 gap-6 border-b border-border/50 px-5">
                <button
                  type="button"
                  onClick={() => setActiveTab("spec")}
                  className={`-mb-px flex items-center gap-1.5 border-b-2 pb-3 pt-3 text-xs font-semibold transition-colors ${
                    activeTab === "spec"
                      ? "border-accent text-accent"
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Specification
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={`-mb-px flex items-center gap-1.5 border-b-2 pb-3 pt-3 text-xs font-semibold transition-colors ${
                    activeTab === "history"
                      ? "border-accent text-accent"
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Version history
                  {versions && (
                    <span className="font-mono text-[10px] text-muted">
                      {versions.length}
                    </span>
                  )}
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                {activeTab === "spec" ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Document text
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopySpec(selectedReq.text)}
                        className="flex items-center gap-1 text-[11px] text-muted transition-colors hover:text-foreground"
                      >
                        {copiedSpec ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="font-semibold text-emerald-600">
                              Copied
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy markdown
                          </>
                        )}
                      </button>
                    </div>
                    <div className="mt-2 whitespace-pre-wrap rounded-xl border border-border/50 bg-slate-50/60 p-4 font-mono text-xs leading-relaxed text-foreground/90">
                      {selectedReq.text || "No specification content."}
                    </div>
                  </>
                ) : (
                  <>
                    {isLoadingVersions ? (
                      <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted">
                        <Loader2 className="h-4 w-4 animate-spin text-accent" />
                        Loading version history…
                      </div>
                    ) : !versions?.length ? (
                      <p className="rounded-xl border border-dashed border-border/60 py-8 text-center text-xs text-muted">
                        No previous revisions recorded.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/40">
                        {versions.map((v: RequirementVersion) => {
                          const isCurrent =
                            v.version_number === selectedReq.version_number;

                          return (
                            <li
                              key={v.id || v.version_number}
                              className={`border-l-2 py-3 pl-3 ${
                                isCurrent
                                  ? "border-l-accent"
                                  : "border-l-transparent"
                              }`}
                            >
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className="font-mono font-semibold text-foreground">
                                  v{v.version_number}
                                </span>
                                {isCurrent && (
                                  <span className="font-semibold text-accent">
                                    Current
                                  </span>
                                )}
                                <span className="ml-auto text-muted">
                                  {formatDateTime(v.created_at)}
                                </span>
                              </div>
                              {v.title && (
                                <p className="mt-1 truncate text-xs font-medium text-foreground/80">
                                  {v.title}
                                </p>
                              )}
                              <div className="mt-2 whitespace-pre-wrap rounded-lg border border-border/50 bg-slate-50/60 p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
                                {v.text || "No text content recorded."}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}
              </div>

              {!isViewer && (
                <div className="flex shrink-0 items-center gap-2 border-t border-border/50 px-5 py-4">
                  <Button
                    size="sm"
                    onClick={() => handleAnalyze(selectedReq)}
                    disabled={isAnalyzing}
                    className="h-9 flex-1 gap-1.5 bg-accent text-xs font-semibold text-white hover:bg-accent/90"
                  >
                    {isAnalyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Run blast radius
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingReq(selectedReq)}
                    className="h-9 gap-1.5 border-border/70 px-3 text-xs font-medium shadow-none"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center px-5 text-center">
              <FileText className="h-7 w-7 text-muted/40" />
              <h3 className="mt-3 text-sm font-semibold text-foreground">
                Select a requirement
              </h3>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Choose a requirement from the list to inspect its specification,
                version history, and analysis actions.
              </p>
            </div>
          )}
        </section>
      </div>

      <Dialog
        open={!!editingReq}
        onOpenChange={(open) => !open && setEditingReq(null)}
      >
        <DialogContent className="rounded-2xl bg-white p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Requirement</DialogTitle>
          </DialogHeader>
          {editingReq && (
            <RequirementForm
              initialData={editingReq}
              onSuccess={() => setEditingReq(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
      >
        <DialogContent className="rounded-2xl bg-white p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <div className="py-3">
            <p className="text-sm leading-relaxed text-muted">
              Are you sure you want to delete this requirement? This removes all
              associated version history and cannot be undone.
            </p>
          </div>
          <div className="mt-2 flex justify-end gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteConfirmId(null)}
              disabled={isDeleting}
              className="h-9 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={() => {
                if (deleteConfirmId) {
                  deleteRequirement(deleteConfirmId, {
                    onSuccess: () => {
                      if (selectedId === deleteConfirmId) setSelectedId(null);
                      setDeleteConfirmId(null);
                    },
                  });
                }
              }}
              className="h-9 text-xs"
            >
              {isDeleting ? "Deleting…" : "Delete requirement"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {transitionModalReq && (
        <JiraTransitionModal
          open={!!transitionModalReq}
          onOpenChange={(open) => !open && setTransitionModalReq(null)}
          requirementId={transitionModalReq.id}
          jiraIssueKey={transitionModalReq.jira_issue_key!}
          currentStatus={transitionModalReq.jira_status}
          onSuccess={() => setTransitionModalReq(null)}
        />
      )}

      {commentModalReq && (
        <JiraPostCommentModal
          open={!!commentModalReq}
          onOpenChange={(open) => !open && setCommentModalReq(null)}
          requirementId={commentModalReq.id}
          requirementTitle={commentModalReq.title}
          jiraIssueKey={commentModalReq.jira_issue_key!}
          onSuccess={() => setCommentModalReq(null)}
        />
      )}
    </div>
  );
}
