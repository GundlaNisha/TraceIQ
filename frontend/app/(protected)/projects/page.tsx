"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Building2, FolderGit2, Layers3, Plus } from "lucide-react";
import { useWorkspaces, type Workspace } from "@/features/workspace/api/queries";
import { useWorkspaceStore } from "@/stores/workspace";

function WorkspaceProjectCard({
  workspace,
  active,
  onOpen,
}: {
  workspace: Workspace;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <Link
      href={`/workspaces/${workspace.id}/projects`}
      onClick={onOpen}
      className="group relative flex min-h-64 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-white/90 p-5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-accent/40 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-accent/5 blur-2xl transition-colors group-hover:bg-accent/10" />
      <div className="relative space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/15 to-accent/5 text-accent shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          {active && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Current workspace
            </span>
          )}
        </div>
        <div>
          <h2 className="truncate font-serif text-xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-accent">
            {workspace.name}
          </h2>
          <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
            {workspace.description || "Projects, repositories, and shared requirements for this team."}
          </p>
        </div>
      </div>
      <div className="relative mt-6 flex items-center justify-between border-t border-border/50 pt-4">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors group-hover:text-accent">
          <Layers3 className="h-3.5 w-3.5" /> Browse projects
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border/60 bg-white text-muted-foreground transition-all group-hover:border-accent/30 group-hover:bg-accent group-hover:text-white">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

export default function ProjectsWorkspacePickerPage() {
  const { data: workspaces, isLoading, isError } = useWorkspaces();
  const { activeWorkspaceId, setActiveWorkspace } = useWorkspaceStore();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 pb-16">
      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-white/90 p-6 shadow-sm backdrop-blur-xl sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-1/4 h-28 w-28 rounded-full bg-indigo-400/5 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-accent">
              <FolderGit2 className="h-3.5 w-3.5" /> Project workspace
            </div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Choose a workspace
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Projects organize the repositories and requirements your team works with. Select a workspace to import repositories and manage its projects.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-border/50 bg-slate-50/80 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-accent shadow-xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-bold leading-none text-foreground">{workspaces?.length ?? "—"}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">available workspaces</p>
            </div>
          </div>
        </div>
      </header>

      <section aria-labelledby="workspace-picker-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Select a destination</p>
            <h2 id="workspace-picker-heading" className="mt-1 font-serif text-xl font-semibold tracking-tight text-foreground">Your workspaces</h2>
          </div>
          <Link href="/workspaces" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent transition-colors hover:text-accent/80">
            Manage workspaces <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading workspaces">
            {Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-64 animate-pulse rounded-2xl border border-border/50 bg-white/70" />)}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
            Workspaces could not be loaded. Refresh the page or check your connection.
          </div>
        ) : workspaces?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((workspace) => (
              <WorkspaceProjectCard
                key={workspace.id}
                workspace={workspace}
                active={workspace.id === activeWorkspaceId}
                onOpen={() => setActiveWorkspace(workspace.id, workspace.name)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border/70 bg-white/70 px-6 py-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Building2 className="h-5 w-5" /></div>
            <h3 className="mt-4 font-serif text-lg font-semibold text-foreground">No workspace yet</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Create a workspace or accept a team invitation before adding projects.</p>
            <Link href="/workspaces" className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              <Plus className="h-4 w-4" /> Go to workspaces
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
