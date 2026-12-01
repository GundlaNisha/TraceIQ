"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { GlobalSearchBar } from "@/features/search/components/GlobalSearchBar";
import { useEnsureBackendUser } from "@/features/auth/api/queries";
import { UserButton, useAuth, useUser } from "@clerk/nextjs";
import { useWorkspaceStore } from "@/stores/workspace";
import { WorkspaceSwitcher } from "@/features/workspace/components/WorkspaceSwitcher";
import { NotificationsMenu } from "@/features/notifications/components/NotificationsMenu";
import { useState, useEffect } from "react";
import { EditProfileModal } from "@/features/auth/components/EditProfileModal";
import {
  LayoutDashboard,
  FolderGit2,
  Layers,
  Activity,
  GitPullRequest,
  CheckSquare,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  UserCog,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Repositories", href: "/repositories", icon: FolderGit2 },
  { label: "Projects", href: "/projects", icon: FolderGit2 },
  { label: "Requirements", href: "/requirements", icon: Layers },
  { label: "AI Agent", href: "/agent", icon: Sparkles },
  { label: "Impact Analysis", href: "/analysis", icon: Activity },
  { label: "Pull Requests", href: "/pull-requests", icon: GitPullRequest },
  { label: "PR Reviews", href: "/pr-reviews", icon: CheckSquare },
  { label: "Traceability Matrix", href: "/traceability", icon: ShieldCheck },
  { label: "Workspaces", href: "/workspaces", icon: Users },
];

export default function ProtectedLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace("/sign-in");
    }
  }, [isLoaded, isSignedIn, router]);

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return <ProtectedLayoutContent>{children}</ProtectedLayoutContent>;
}

function ProtectedLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user } = useUser();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const syncOwnerUser = useWorkspaceStore((s) => s.syncOwnerUser);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  useEffect(() => {
    if (user?.id) {
      syncOwnerUser(user.id);
    }
  }, [user?.id, syncOwnerUser]);

  useEffect(() => {
    const saved = localStorage.getItem("traceiq-sidebar-collapsed");
    if (saved !== null) {
      setIsSidebarCollapsed(saved === "true");
    }
  }, []);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("traceiq-sidebar-collapsed", String(next));
      return next;
    });
  };

  const {
    data: backendUser,
    isLoading: backendUserLoading,
    isError: backendUserError,
  } = useEnsureBackendUser();

  const displayName = user?.username || backendUser?.name || user?.firstName || "User";
  const displayEmail = user?.emailAddresses[0]?.emailAddress || backendUser?.email || "";
  const pageLabel = pathname === "/projects" || pathname.startsWith("/workspaces/") && pathname.endsWith("/projects")
    ? "Projects"
    : NAV_ITEMS.find((item) => pathname.startsWith(item.href))?.label || "Dashboard";

  const isJoinFlow = pathname?.startsWith("/join");

  if (isJoinFlow) {
    return (
      <div className="min-h-screen bg-slate-50/60 flex flex-col text-foreground antialiased selection:bg-accent/20 selection:text-accent">
        {/* Minimal Invitation Header */}
        <header className="bg-white/80 backdrop-blur-xl border-b border-border/50 shrink-0 z-20 px-6 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 group transition-opacity hover:opacity-90">
              <Image
                src="/logo.png"
                alt="TraceIQ"
                width={28}
                height={28}
                className="w-7 h-7 object-contain drop-shadow-xs transition-transform group-hover:scale-105"
                priority
              />
              <span className="text-lg font-bold font-serif text-foreground tracking-tight">
                TraceIQ
              </span>
            </Link>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground hidden sm:inline">
                Signed in as <strong className="text-foreground">{displayEmail || displayName}</strong>
              </span>
              <UserButton
                userProfileMode="modal"
                appearance={{
                  elements: {
                    userButtonAvatarBox: "w-7 h-7 rounded-xl ring-2 ring-border/50",
                  },
                }}
              />
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground antialiased selection:bg-accent/20 selection:text-accent">
      {/* Sidebar - collapsible for spacious workstation viewing */}
      <aside
        className={`${
          isSidebarCollapsed ? "w-[4.5rem] px-2.5" : "w-64 px-4"
        } hidden bg-slate-50/60 backdrop-blur-md border-r border-border/50 flex-col py-6 gap-2 shrink-0 h-full overflow-y-auto z-30 select-none justify-between transition-all duration-300 ease-in-out xl:flex`}
      >
        <div className="flex flex-col">
          {/* Brand Logo Header & Collapse Toggle */}
          <div className={`flex items-center ${isSidebarCollapsed ? "justify-center flex-col gap-3" : "justify-between px-2"} mb-8`}>
            <Link
              href="/dashboard"
              className={`flex items-center gap-2.5 group transition-opacity hover:opacity-90 ${
                isSidebarCollapsed ? "justify-center" : ""
              }`}
              title="TraceIQ - Code Intelligence"
            >
              <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <Image
                  src="/logo.png"
                  alt="TraceIQ"
                  width={32}
                  height={32}
                  className="w-8 h-8 object-contain drop-shadow-xs transition-transform group-hover:scale-105"
                  priority
                />
              </div>
              {!isSidebarCollapsed && (
                <div>
                  <div className="text-xl font-bold font-serif text-foreground tracking-tight leading-none">
                    TraceIQ
                  </div>
                  <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mt-0.5">
                    Code Intelligence
                  </div>
                </div>
              )}
            </Link>

            {/* Sidebar toggle button */}
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 text-muted-foreground hover:text-accent hover:bg-black/[0.04] rounded-lg transition-colors"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar (Show Icons Only)"}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const href = item.label === "Projects" && activeWorkspaceId
                ? `/workspaces/${activeWorkspaceId}/projects`
                : item.href;
              const isActive = item.label === "Projects"
                ? pathname === "/projects" || pathname.startsWith("/workspaces/") && pathname.endsWith("/projects")
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={href}
                  title={item.label}
                  className={`flex items-center ${
                    isSidebarCollapsed ? "justify-center px-0 py-3" : "gap-3 px-3.5 py-2.5"
                  } rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-white shadow-sm text-accent border border-border/60 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
                      : "text-muted hover:text-foreground hover:bg-black/[0.03] border border-transparent"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? "text-accent" : "text-muted-foreground"
                    }`}
                  />
                  {!isSidebarCollapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer User Card */}
        <div className="pt-4 border-t border-border/50 space-y-2.5">
          {isSidebarCollapsed ? (
            <div
              onClick={() => setEditProfileOpen(true)}
              className="w-9 h-9 rounded-xl bg-accent/10 hover:bg-accent/20 flex items-center justify-center text-accent text-xs font-bold mx-auto cursor-pointer transition-colors border border-border/50"
              title={`${displayName} (${displayEmail}) - Click to edit profile`}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/70 border border-border/50 shadow-xs hover:border-accent/40 transition-all">
                <div
                  onClick={() => setEditProfileOpen(true)}
                  className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1 mr-2"
                  title="Click to edit username & profile"
                >
                  <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center text-accent text-xs font-bold shrink-0">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-foreground truncate flex items-center gap-1">
                      <span>{displayName}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {displayEmail}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  className="p-1.5 text-muted-foreground hover:text-accent hover:bg-accent/10 rounded-lg transition-colors shrink-0"
                  title="Edit username & profile"
                >
                  <UserCog className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
                <Link href="/contact" className="hover:text-foreground transition-colors">
                  Support
                </Link>
                <span>·</span>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy
                </Link>
                <span>·</span>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms
                </Link>
                <span>·</span>
                <Link href="/docs" className="hover:text-foreground transition-colors">
                  Docs
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 h-full w-full bg-slate-900/35 backdrop-blur-[2px]"
            onClick={() => setIsMobileNavOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-border/50 bg-slate-50 px-4 py-5 shadow-2xl">
            <div className="mb-6 flex items-center justify-between px-2">
              <Link
                href="/dashboard"
                onClick={() => setIsMobileNavOpen(false)}
                className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
                title="TraceIQ - Code Intelligence"
              >
                <Image
                  src="/logo.png"
                  alt="TraceIQ"
                  width={30}
                  height={30}
                  className="h-8 w-8 object-contain drop-shadow-xs"
                />
                <div>
                  <div className="text-lg font-bold font-serif leading-none tracking-tight text-foreground">
                    TraceIQ
                  </div>
                  <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Code Intelligence
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-black/[0.05] hover:text-foreground"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const href = item.label === "Projects" && activeWorkspaceId
                  ? `/workspaces/${activeWorkspaceId}/projects`
                  : item.href;
                const isActive = item.label === "Projects"
                  ? pathname === "/projects" || pathname.startsWith("/workspaces/") && pathname.endsWith("/projects")
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={href}
                    onClick={() => setIsMobileNavOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                      isActive
                        ? "border border-border/60 bg-white text-accent shadow-sm"
                        : "border border-transparent text-muted hover:bg-black/[0.03] hover:text-foreground"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-accent" : "text-muted-foreground"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-auto border-t border-border/50 pt-4">
              <div className="mb-3 px-1">
                <WorkspaceSwitcher />
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  setEditProfileOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl border border-border/50 bg-white/70 p-2.5 text-left shadow-xs transition-colors hover:border-accent/40"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-xs font-bold text-accent">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {displayName}
                  </div>
                  <div className="truncate text-[10px] text-muted-foreground">
                    {displayEmail}
                  </div>
                </div>
                <UserCog className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
              <div className="mt-3 flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
                <Link href="/contact" className="transition-colors hover:text-foreground">
                  Support
                </Link>
                <span>·</span>
                <Link href="/privacy" className="transition-colors hover:text-foreground">
                  Privacy
                </Link>
                <span>·</span>
                <Link href="/terms" className="transition-colors hover:text-foreground">
                  Terms
                </Link>
                <span>·</span>
                <Link href="/docs" className="transition-colors hover:text-foreground">
                  Docs
                </Link>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Modern Top Header */}
        <header className="bg-white/80 backdrop-blur-xl border-b border-border/50 shrink-0 z-20 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 md:px-10 py-2.5 flex items-center justify-between gap-3 sm:gap-4">
            {/* Left: Menu, Breadcrumb & Page Name */}
            <div className="flex min-w-0 items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(true)}
                className="-ml-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-black/[0.05] hover:text-foreground xl:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-xs font-medium text-muted-foreground hidden xl:inline">Workspace</span>
              <span className="text-xs text-muted-foreground/50 hidden xl:inline">/</span>
              <span className="max-w-[150px] truncate text-xs font-bold text-foreground sm:max-w-none">
                {pageLabel}
              </span>
            </div>

            {/* Center: Global Search & Workspace Switcher */}
            <div className="hidden flex-1 items-center gap-2 max-w-2xl mx-2 lg:flex">
              <div className="flex-1">
                <GlobalSearchBar />
              </div>
              <WorkspaceSwitcher />
            </div>

            {/* Right-Hand Profile & System Status */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Notifications Menu */}
              <NotificationsMenu />

              {/* Sync Status Badge */}
              <div className="hidden 2xl:block">
                <BackendSyncPill
                  loading={backendUserLoading}
                  error={backendUserError}
                  userId={backendUser?.id}
                />
              </div>

              {/* User Email & Clerk Avatar */}
              <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-border/60">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  className="hidden 2xl:inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-slate-100/80 px-2 py-1 rounded-lg transition-colors max-w-[180px] truncate"
                  title="Click to edit username & profile"
                >
                  <span className="font-semibold text-foreground truncate">{displayName}</span>
                  <UserCog className="w-3 h-3 text-muted-foreground shrink-0" />
                </button>
                <UserButton
                  userProfileMode="modal"
                  appearance={{
                    elements: {
                      userButtonAvatarBox: "w-7 h-7 rounded-xl ring-2 ring-border/50",
                    },
                  }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Edit Profile Modal */}
        <EditProfileModal
          open={editProfileOpen}
          onOpenChange={setEditProfileOpen}
          backendUser={backendUser}
        />

        {/* Page Content: full viewport fit with no outer scrollbar for AI Agent, scrollable container for other pages */}
        {pathname?.startsWith("/agent") ? (
          <main className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col bg-background">
            {children}
          </main>
        ) : (
          <main className="flex-1 overflow-y-auto min-h-0">
            <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 md:px-10 py-6 sm:py-8 md:py-10">
              {children}
            </div>
          </main>
        )}
      </div>
    </div>
  );
}

function BackendSyncPill({
  loading,
  error,
  userId,
}: {
  loading: boolean;
  error: boolean;
  userId?: string;
}) {
  if (loading) {
    return (
      <span
        title="Syncing user with backend…"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/60"
      >
        <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
        Syncing
      </span>
    );
  }
  if (error || !userId) {
    return (
      <span
        title="Backend user sync failed — check the API is reachable"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60"
      >
        <AlertCircle className="w-3 h-3 text-rose-600" />
        Offline
      </span>
    );
  }
  return (
    <span
      title={`Backend User ID: ${userId}`}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
      Synced
    </span>
  );
}
