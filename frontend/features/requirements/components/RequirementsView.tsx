"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RequirementList } from "@/features/requirements/components/RequirementList";
import { RequirementForm } from "@/features/requirements/components/RequirementForm";
import { useRequirements } from "@/features/requirements/api/queries";
import { JiraImportDialog } from "@/features/jira/components/JiraImportDialog";
import { useJiraConfig, useSyncAllJiraRequirements } from "@/features/jira/api/queries";
import { useWorkspaceStore } from "@/stores/workspace";
import { useWorkspaceSummary } from "@/features/workspace/api/queries";
import { Button } from "@/components/ui/button";
import { ShieldAlert, Plus, Zap, CheckCircle2, AlertCircle, X, RefreshCw } from "lucide-react";

export function RequirementsView() {
  const [open, setOpen] = useState(false);
  const [jiraOpen, setJiraOpen] = useState(false);
  const [oauthBanner, setOauthBanner] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const repoId = searchParams.get("repo_id");
  const jiraConnected = searchParams.get("jira_connected");
  const jiraError = searchParams.get("jira_error");

  useEffect(() => {
    const isConnected = jiraConnected === "1" || jiraConnected === "true";
    if (!isConnected && !jiraError) return;

    queueMicrotask(() => {
      if (isConnected) {
        setOauthBanner({
          type: "success",
          message: "Atlassian Jira connected! Available requirements are fetched below — select what to import.",
        });
        qc.invalidateQueries({ queryKey: ["jira_config"] });
        qc.invalidateQueries({ queryKey: ["jira_projects"] });
        qc.invalidateQueries({ queryKey: ["jira_issues"] });
        setJiraOpen(true);
      } else if (jiraError) {
        setOauthBanner({
          type: "error",
          message: `Jira authorization failed: ${jiraError}`,
        });
      }
      router.replace(
        repoId ? `/requirements?repo_id=${encodeURIComponent(repoId)}` : "/requirements"
      );
    });
  }, [jiraConnected, jiraError, repoId, qc, router]);

  const { activeWorkspaceId, activeWorkspaceName } = useWorkspaceStore();
  const { data: jiraConfig } = useJiraConfig(activeWorkspaceId);
  const { data: requirements } = useRequirements(repoId);
  const { data: summary } = useWorkspaceSummary(activeWorkspaceId || "");
  const isViewer = activeWorkspaceId && summary?.user_role === "viewer";

  const hasJiraRequirements = Boolean(requirements?.some((r) => Boolean(r.jira_issue_key)));
  const isJiraReady = Boolean(jiraConfig?.is_configured && hasJiraRequirements);
  const isWebhookActive = jiraConfig?.webhook_status === "active";
  const showJiraSyncControls = isJiraReady;

  const { mutateAsync: syncAllJira } = useSyncAllJiraRequirements();
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const syncInFlightRef = useRef(false);

  const runSyncCheck = useCallback(
    async (opts?: { manual?: boolean; force?: boolean }) => {
      if (!isJiraReady || syncInFlightRef.current) return;
      const isManual = opts?.manual ?? false;
      const force = opts?.force ?? isManual;
      syncInFlightRef.current = true;
      if (isManual) setIsManualSyncing(true);
      try {
        const res = await syncAllJira({
          repo_id: repoId,
          workspace_id: activeWorkspaceId,
          force,
        });
        if (res.updated > 0) {
          await qc.invalidateQueries({ queryKey: ["requirements"] });
          await qc.refetchQueries({ queryKey: ["requirements"] });
          setOauthBanner({
            type: "success",
            message: `Synced ${res.updated} updated requirement${res.updated > 1 ? "s" : ""} from Jira (${res.updated_keys.join(", ")}).`,
          });
        } else if (isManual) {
          setOauthBanner({
            type: "success",
            message: res.message || "All Jira requirements are up-to-date.",
          });
        }
      } catch (err) {
        if (isManual) {
          setOauthBanner({
            type: "error",
            message:
              err instanceof Error
                ? err.message
                : "Failed to sync Jira requirements.",
          });
        }
      } finally {
        syncInFlightRef.current = false;
        if (isManual) setIsManualSyncing(false);
      }
    },
    [isJiraReady, syncAllJira, repoId, activeWorkspaceId, qc]
  );

  // Webhook-first architecture:
  // - When live Jira Cloud webhook is active, Jira pushes edits straight to /api/v1/jira/webhook
  //   (so no external Jira polling loop is needed).
  // - On localhost / manual token without a public webhook URL, fall back to a gentle one-shot
  //   check on mount and when returning to this tab after leaving it (no continuous timer).
  useEffect(() => {
    if (!isJiraReady || isWebhookActive) return;

    queueMicrotask(() => runSyncCheck({ manual: false }));

    let wasHidden = false;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasHidden = true;
      } else if (wasHidden && document.visibilityState === "visible") {
        wasHidden = false;
        runSyncCheck({ manual: false, force: true });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isJiraReady, isWebhookActive, runSyncCheck]);

  return (
    <div className="flex w-full flex-col gap-6 pb-12 sm:gap-8">
      {oauthBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-white px-4 py-3 text-xs font-medium ${
            oauthBanner.type === "success"
              ? "text-emerald-700"
              : "text-rose-700"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {oauthBanner.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{oauthBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setOauthBanner(null)}
            className="p-1 rounded hover:bg-black/5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isViewer && (
        <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-white px-4 py-3 text-xs text-muted">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            You have <strong>Viewer</strong> access in <strong>{activeWorkspaceName || "this workspace"}</strong>. You can view all requirements and run reports in read-only mode.
          </span>
        </div>
      )}

      <header className="mb-2 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-xl">
          <h1 className="text-3xl font-semibold font-serif text-foreground tracking-tight sm:text-4xl">
            Requirements
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
            Create and manage requirements for impact analysis.
          </p>
        </div>
        {!isViewer && (
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center xl:justify-end">
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-accent/90 sm:w-auto">
                <Plus className="h-4 w-4" />
                New requirement
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg bg-white p-6 rounded-2xl">
                <DialogHeader>
                  <DialogTitle>Create Requirement</DialogTitle>
                </DialogHeader>
                <RequirementForm
                  preselectedRepoId={repoId}
                  onSuccess={() => setOpen(false)}
                />
              </DialogContent>
            </Dialog>

            <Button
              type="button"
              variant="outline"
              onClick={() => setJiraOpen(true)}
              className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border/70 px-3.5 text-xs font-semibold text-foreground shadow-none transition-colors hover:bg-slate-50 sm:w-auto"
            >
              <Zap className="h-3.5 w-3.5 text-blue-600" />
              Import from Jira
            </Button>

            {showJiraSyncControls && (
              <Button
                type="button"
                variant="outline"
                disabled={isManualSyncing}
                onClick={() => runSyncCheck({ manual: true })}
                className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border/70 px-3.5 text-xs font-semibold text-foreground shadow-none transition-colors hover:bg-slate-50 sm:w-auto"
                title={
                  isWebhookActive
                    ? "Real-time Jira Cloud webhook is active — updates sync automatically. Click to force sync now."
                    : "Localhost fallback: syncs automatically when returning to this tab (no continuous polling). Set PUBLIC_BACKEND_URL (e.g. ngrok) for real-time Jira webhooks."
                }
              >
                {isWebhookActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                ) : (
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-muted ${
                      isManualSyncing ? "animate-spin" : ""
                    }`}
                  />
                )}
                {isManualSyncing
                  ? "Syncing…"
                  : isWebhookActive
                    ? "Live sync"
                    : "Sync Jira"}
              </Button>
            )}
          </div>
        )}
      </header>

      {/* Jira Import Dialog */}
      <JiraImportDialog
        open={jiraOpen}
        onOpenChange={setJiraOpen}
        preselectedRepoId={repoId}
      />

      <RequirementList
        repoId={repoId}
        isViewer={Boolean(isViewer)}
        isJiraConfigured={Boolean(jiraConfig?.is_configured)}
        onOpenJiraImport={() => setJiraOpen(true)}
      />
    </div>
  );
}
