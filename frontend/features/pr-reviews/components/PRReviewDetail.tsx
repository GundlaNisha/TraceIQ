"use client";
import { useEffect, useState } from "react";
import {
  usePRReview,
  usePRReviewFindings,
  usePRReviewDiffs,
  usePublishPRComment,
  useRerunPRReview,
  useDeletePRReview,
} from "../api/queries";
import {
  CheckCircle2, XCircle, Clock, Loader2, ExternalLink,
  AlertTriangle, AlertCircle, Info, Sparkles, GitPullRequest, ArrowLeft,
  MessageSquarePlus, Check, FileCode2, List, RefreshCw, Trash2,
  Building2, FolderGit2, Lightbulb,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatTimeAgo } from "@/lib/utils";
import type { PRReviewFinding } from "@/lib/types/pr-review";
import { CICorrelationPanel } from "./CICorrelationPanel";
import { DiffFilesTab } from "./DiffFilesTab";
import { AttachedRequirementBadge } from "./AttachedRequirementBadge";

const STATUS_CONFIG = {
  queued: { label: "Queued", icon: Clock, bar: "bg-slate-300", text: "text-slate-600" },
  running: { label: "Analyzing…", icon: Loader2, bar: "bg-blue-400 animate-pulse", text: "text-blue-600" },
  completed: { label: "Review Complete", icon: CheckCircle2, bar: "bg-emerald-500", text: "text-emerald-700" },
  failed: { label: "Failed", icon: XCircle, bar: "bg-rose-400", text: "text-rose-600" },
} as const;

const SEVERITY_CONFIG = {
  high: { label: "High", icon: AlertTriangle, bg: "bg-rose-50", border: "border-rose-200", text: "text-rose-700", badge: "bg-rose-100 text-rose-700" },
  medium: { label: "Medium", icon: AlertCircle, bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700", badge: "bg-amber-100 text-amber-700" },
  low: { label: "Low", icon: Info, bg: "bg-slate-50", border: "border-slate-200", text: "text-slate-600", badge: "bg-slate-100 text-slate-600" },
} as const;

type Tab = "findings" | "files";

interface Props { reviewId: string; }

export function PRReviewDetail({ reviewId }: Props) {
  const router = useRouter();
  const [commentSuccess, setCommentSuccess] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("findings");

  const { data: review, isLoading: reviewLoading } = usePRReview(reviewId);
  const isActive = review?.status === "queued" || review?.status === "running";
  const isCompleted = review?.status === "completed";

  const { data: findings, isLoading: findingsLoading, refetch: refetchFindings } = usePRReviewFindings(reviewId, isActive);
  const { data: diffs, isLoading: diffsLoading } = usePRReviewDiffs(reviewId, isCompleted ?? false);
  const { mutate: publishComment, isPending: isPublishing } = usePublishPRComment();
  const { mutate: rerunReview, isPending: isRerunning } = useRerunPRReview();
  const { mutate: deleteReview, isPending: isDeleting } = useDeletePRReview();

  useEffect(() => {
    if (review?.status === "completed" || review?.status === "failed") {
      refetchFindings();
    }
  }, [review?.status, refetchFindings]);

  if (reviewLoading || !review) {
    return (
      <div className="py-24 text-center animate-pulse text-muted">
        <Sparkles className="w-8 h-8 mx-auto mb-4 text-border" />
        <p>Loading review…</p>
      </div>
    );
  }

  const statusKey = review.status as keyof typeof STATUS_CONFIG;
  const { label: statusLabel, icon: StatusIcon, text: statusText } = STATUS_CONFIG[statusKey] ?? STATUS_CONFIG.queued;

  const sortedFindings = [...(findings ?? [])].sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return (order[a.severity as keyof typeof order] ?? 3) - (order[b.severity as keyof typeof order] ?? 3);
  });

  const highCount = sortedFindings.filter((f) => f.severity === "high").length;
  const mediumCount = sortedFindings.filter((f) => f.severity === "medium").length;
  const lowCount = sortedFindings.filter((f) => f.severity === "low").length;
  const diffCount = diffs?.length ?? 0;

  const handlePostComment = () => {
    setCommentError(null);
    setCommentSuccess(null);
    publishComment(reviewId, {
      onSuccess: (data) => {
        setCommentSuccess(data.message || "Review comment successfully posted to GitHub PR!");
        setTimeout(() => setCommentSuccess(null), 6000);
      },
      onError: (err: any) => {
        setCommentError(err.message || "Failed to post comment to GitHub");
      },
    });
  };

  const handleDelete = () => {
    if (confirm("Are you sure you want to delete this PR review?")) {
      deleteReview(reviewId, {
        onSuccess: () => {
          router.push("/pr-reviews");
        },
      });
    }
  };

  return (
    <div className="flex flex-col gap-8 pb-16">
      {/* Back nav */}
      <Link href="/pr-reviews" className="inline-flex items-center gap-2 text-sm text-muted hover:text-foreground transition-colors">
        <ArrowLeft className="w-4 h-4" />
        Back to PR Reviews
      </Link>

      {/* Header */}
      <div className="bg-white/80 backdrop-blur-md border border-border/50 rounded-2xl shadow-sm p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center shrink-0">
              <GitPullRequest className="w-6 h-6 text-accent" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">PR #{review.pr_number}</span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    !review.workspace_id
                      ? "bg-slate-100 text-slate-700 border border-slate-200"
                      : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                  }`}
                >
                  <Building2 className="w-3 h-3" />
                  {review.workspace_name || "Personal Workspace"}
                </span>
                {review.repository_name && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono text-slate-600 bg-slate-100/90 border border-slate-200">
                    <FolderGit2 className="w-3 h-3 text-slate-400" />
                    {review.repository_name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-semibold font-serif text-foreground tracking-tight">{review.pr_title}</h1>
              <div className="flex items-center gap-3 mt-2">
                <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${statusText}`}>
                  <StatusIcon className={`w-4 h-4 ${isActive ? "animate-spin" : ""}`} />
                  {statusLabel}
                </span>
                <span className="text-muted text-xs">&middot;</span>
                <span className="text-xs text-muted-foreground">
                  {formatTimeAgo(review.created_at)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {review.status === "failed" && (
              <Button
                type="button"
                variant="outline"
                onClick={() => rerunReview(reviewId)}
                disabled={isRerunning}
                className="gap-2 text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200 font-semibold shadow-sm"
              >
                <RefreshCw className={`w-4 h-4 ${isRerunning ? "animate-spin" : ""}`} />
                {isRerunning ? "Retrying…" : "Retry Review"}
              </Button>
            )}

            {review.status === "completed" && (
              <Button
                type="button"
                onClick={handlePostComment}
                disabled={isPublishing}
                className="gap-2 shadow-sm font-semibold"
              >
                {isPublishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : commentSuccess ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <MessageSquarePlus className="w-4 h-4" />
                )}
                {isPublishing
                  ? "Commenting on GitHub…"
                  : commentSuccess
                  ? "Posted to GitHub!"
                  : "Add PR Comment"}
              </Button>
            )}

            <a
              href={review.pr_html_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-foreground transition-colors shrink-0"
            >
              <ExternalLink className="w-4 h-4" />
              View on GitHub
            </a>

            <Button
              type="button"
              variant="ghost"
              disabled={isDeleting}
              onClick={handleDelete}
              className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-3"
              title="Delete PR review"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {commentSuccess && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {commentSuccess}
            </span>
            <a
              href={review.pr_html_url}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-emerald-700 underline hover:no-underline shrink-0"
            >
              Open PR Conversation →
            </a>
          </div>
        )}

        {commentError && (
          <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2 font-medium animate-in fade-in slide-in-from-top-1">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{commentError}</span>
          </div>
        )}
      </div>

      {/* Attached Requirement Summary */}
      <AttachedRequirementBadge review={review} variant="panel" />

      {/* CI x Blast Radius — live Actions status vs predicted impact */}
      {isCompleted && <CICorrelationPanel reviewId={reviewId} />}

      {isActive && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-blue-500 animate-spin shrink-0" />
          <div>
            <p className="font-semibold text-blue-700 text-sm">AI Review In Progress</p>
            <p className="text-blue-600/80 text-xs mt-0.5">TraceIQ is fetching the PR diff and analyzing it. This page will auto-refresh.</p>
          </div>
        </div>
      )}

      {isCompleted && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Summary */}
          {review.summary && (
            <div className="md:col-span-2 bg-white/80 border border-border/50 rounded-2xl shadow-sm p-6">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-accent" />
                <h2 className="font-semibold text-foreground">AI Summary</h2>
              </div>
              <p className="text-muted leading-relaxed">{review.summary}</p>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            {[
              { count: highCount, label: "High", color: "text-rose-600", bg: "bg-rose-50 border-rose-100" },
              { count: mediumCount, label: "Medium", color: "text-amber-600", bg: "bg-amber-50 border-amber-100" },
              { count: lowCount, label: "Low", color: "text-slate-600", bg: "bg-slate-50 border-slate-200" },
            ].map(({ count, label, color, bg }) => (
              <div key={label} className={`rounded-2xl border p-4 text-center ${bg}`}>
                <p className={`text-3xl font-bold ${color}`}>{count}</p>
                <p className="text-xs font-semibold text-muted mt-1">{label} Severity</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab bar — only show when completed */}
      {isCompleted && (
        <div>
          <div className="flex items-center gap-1 border-b border-border/50 mb-6">
            <button
              type="button"
              onClick={() => setActiveTab("findings")}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px ${
                activeTab === "findings"
                  ? "border-accent text-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="w-4 h-4" />
              Findings
              {sortedFindings.length > 0 && (
                <span className="ml-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full font-bold">
                  {sortedFindings.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("files")}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px ${
                activeTab === "files"
                  ? "border-accent text-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileCode2 className="w-4 h-4" />
              Files Changed
              {diffCount > 0 && (
                <span className="ml-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full font-bold">
                  {diffCount}
                </span>
              )}
            </button>
          </div>

          {/* Findings Tab */}
          {activeTab === "findings" && (
            <>
              {sortedFindings.length > 0 && (
                <div className="flex flex-col gap-3">
                  {sortedFindings.map((finding: PRReviewFinding) => {
                    const sev = (finding.severity as keyof typeof SEVERITY_CONFIG) in SEVERITY_CONFIG
                      ? finding.severity as keyof typeof SEVERITY_CONFIG
                      : "low";
                    const { icon: SeverityIcon, bg, border, badge } = SEVERITY_CONFIG[sev];

                    return (
                      <div
                        key={finding.id}
                        className={`rounded-2xl border p-5 ${bg} ${border}`}
                      >
                        <div className="flex items-start gap-3">
                          <SeverityIcon className={`w-4 h-4 mt-0.5 shrink-0 ${SEVERITY_CONFIG[sev].text}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${badge}`}>
                                {finding.severity}
                              </span>
                              <code className="text-xs font-mono text-muted-foreground truncate">
                                {finding.file_path}
                                {finding.line_number ? `:${finding.line_number}` : ""}
                              </code>
                            </div>
                            <p className={`text-sm leading-relaxed ${SEVERITY_CONFIG[sev].text}`}>{finding.message}</p>
                            {finding.requirement_gap && (
                              <div className="mt-3 pl-3 border-l-2 border-current/30">
                                <p className="text-xs font-semibold uppercase tracking-wider opacity-70 mb-1">Requirement Gap</p>
                                <p className="text-sm italic opacity-80">{finding.requirement_gap}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {findingsLoading && sortedFindings.length === 0 && (
                <div className="py-12 text-center text-muted animate-pulse">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-accent" />
                  <p className="text-sm">Loading review findings…</p>
                </div>
              )}

              {!findingsLoading && findings !== undefined && sortedFindings.length === 0 && (
                <div className="py-16 text-center bg-emerald-50 rounded-2xl border border-emerald-100 flex flex-col items-center gap-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                  <p className="font-semibold text-emerald-700 text-lg">All clear! No issues found.</p>
                  <p className="text-sm text-emerald-600/80">The AI found no bugs, security issues, or requirement gaps in this PR.</p>
                </div>
              )}
            </>
          )}

          {/* Files Changed Tab */}
          {activeTab === "files" && (
            <DiffFilesTab
              diffs={diffs ?? []}
              findings={sortedFindings}
              isLoading={diffsLoading}
            />
          )}

          <section className="mt-8 rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50/80 via-white to-white p-5 shadow-sm sm:p-6" aria-labelledby="code-suggestions-title">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-600 shadow-xs"><Lightbulb className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <h2 id="code-suggestions-title" className="font-serif text-lg font-semibold tracking-tight text-foreground">Code Suggestions / Improvements</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Concrete code changes suggested by the AI, based on files in this PR. Suggestions are examples and are never applied automatically.</p>
                {review.code_suggestions.length > 0 ? (
                  <ol className="mt-4 space-y-2">
                    {review.code_suggestions.map((suggestion, index) => {
                      if (typeof suggestion === "string") {
                        return (
                          <li key={`${index}-${suggestion}`} className="rounded-xl border border-amber-100 bg-white/90 px-4 py-3 text-sm leading-relaxed text-foreground">
                            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Text suggestion from an earlier review</div>
                            {suggestion}
                          </li>
                        );
                      }

                      return (
                        <li key={`${index}-${suggestion.file_path}-${suggestion.title}`} className="overflow-hidden rounded-xl border border-amber-100 bg-white/90 text-sm text-foreground">
                          <div className="flex items-start gap-3 px-4 py-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[11px] font-bold text-amber-800">{index + 1}</span>
                            <div className="min-w-0">
                              <h3 className="font-semibold">{suggestion.title}</h3>
                              <p className="mt-1 text-xs font-mono text-muted-foreground">
                                {suggestion.file_path}{suggestion.line_number ? `:${suggestion.line_number}` : ""}
                              </p>
                              <p className="mt-2 leading-relaxed">{suggestion.rationale}</p>
                            </div>
                          </div>
                          <pre className="max-h-96 overflow-auto border-t border-slate-800 bg-slate-950 px-4 py-3 text-xs leading-relaxed text-slate-100"><code className={`language-${suggestion.language}`}>{suggestion.suggested_code}</code></pre>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 rounded-xl border border-border/50 bg-white/80 px-3.5 py-3 text-sm text-muted-foreground">No diff-grounded code snippet was returned for this review. Rerun the review after updating the backend prompt/worker if this is an older result.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {review.status === "failed" && (
        <div className="py-16 text-center bg-rose-50 rounded-2xl border border-rose-100 flex flex-col items-center gap-3">
          <XCircle className="w-10 h-10 text-rose-400" />
          <p className="font-semibold text-rose-700 text-lg">Review failed</p>
          <p className="text-sm text-rose-600/80">Something went wrong while analyzing this PR. Check the backend logs for details.</p>
        </div>
      )}
    </div>
  );
}
