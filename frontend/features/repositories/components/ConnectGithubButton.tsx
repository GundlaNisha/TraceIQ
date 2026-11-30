"use client";

import { Button } from "@/components/ui/button";
import { useUser } from "@clerk/nextjs";
import { GitBranch, Unlink, ExternalLink } from "lucide-react";
import { useGithubInstallUrl, useGithubStatus, useDisconnectGithub } from "../api/queries";

export function ConnectGithubButton() {
  const { user } = useUser();
  const { data } = useGithubStatus();
  const { mutate: disconnect, isPending } = useDisconnectGithub();
  const { mutateAsync: createInstallUrl, isPending: isConnecting } = useGithubInstallUrl();

  if (!user) return null;

  const settingsUrl =
    data?.settings_url ||
    (data?.installation_id
      ? `https://github.com/settings/installations/${data.installation_id}`
      : "#");

  const startConnection = async () => {
    try {
      const { url } = await createInstallUrl();
      window.location.assign(url);
    } catch (error) {
      console.error("Could not start GitHub connection", error);
    }
  };

  if (data?.connected) {
    return (
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
        <a
          href={settingsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
          title="Manage GitHub app permissions"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          GitHub connected
          <ExternalLink className="h-3 w-3 opacity-60" />
        </a>
        <Button
          variant="outline"
          className="h-9 w-full gap-1.5 border-border/70 px-3 text-xs font-medium text-muted shadow-none hover:bg-rose-50 hover:text-rose-600 sm:w-auto"
          onClick={() => disconnect()}
          disabled={isPending}
          title="Disconnect GitHub"
        >
          <Unlink className="h-3.5 w-3.5" />
          {isPending ? "Disconnecting…" : "Disconnect"}
        </Button>
      </div>
    );
  }

  return (
    <Button
      variant="outline"
      className="h-9 w-full gap-2 rounded-xl border-border/70 px-3.5 text-xs font-semibold text-foreground shadow-none hover:bg-slate-50 sm:w-auto"
      onClick={startConnection}
      disabled={isConnecting}
    >
      {isConnecting ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" /> : <GitBranch className="h-4 w-4 text-accent" />}
      {isConnecting ? "Connecting…" : "Connect GitHub"}
    </Button>
  );
}
