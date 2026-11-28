"use client";

import { useAuth } from "@clerk/nextjs";
import { ArrowUpRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { API_BASE_URL } from "@/lib/api/config";

type ConsentWorkspace = {
  id: string;
  name: string;
  role: string;
};

type AuthorizationRequest = {
  client_name: string;
  scopes: string[];
  workspaces: ConsentWorkspace[];
};

const SCOPE_DESCRIPTIONS: Record<string, string> = {
  read: "View repository and workspace information",
  write: "Create or update supported TraceIQ records",
  admin: "Manage workspace settings and membership",
  external: "Request approved actions in connected services",
};

export default function MCPConsent({ requestId }: { requestId: string }) {
  const { getToken } = useAuth();
  const [authorization, setAuthorization] = useState<AuthorizationRequest | null>(null);
  const [workspaceId, setWorkspaceId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadRequest() {
      try {
        const token = await getToken();
        if (!token) throw new Error("Sign in to continue.");
        const response = await fetch(
          `${API_BASE_URL}/oauth/authorize/requests/${encodeURIComponent(requestId)}`,
          { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
        );
        if (!response.ok) throw new Error("This authorization request is invalid or expired.");
        const data = (await response.json()) as AuthorizationRequest;
        if (!active) return;
        setAuthorization(data);
        setWorkspaceId(data.workspaces[0]?.id ?? "");
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Unable to load the request.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRequest();
    return () => {
      active = false;
    };
  }, [getToken, requestId]);

  async function respond(approved: boolean) {
    if (!workspaceId && approved) {
      setError("Choose a workspace to continue.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your sign-in session has expired.");
      const response = await fetch(`${API_BASE_URL}/oauth/authorize/complete`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          request_id: requestId,
          approved,
          ...(approved ? { workspace_id: workspaceId } : {}),
        }),
      });
      const result = (await response.json()) as { redirect_url?: string; detail?: string };
      if (!response.ok || !result.redirect_url) {
        throw new Error(result.detail ?? "Unable to complete authorization.");
      }
      window.location.assign(result.redirect_url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to complete authorization.");
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-background px-4 py-12 sm:px-6">
      <section aria-labelledby="mcp-consent-title" className="mx-auto max-w-xl">
        <div className="mb-8 flex items-center gap-3 text-primary">
          <span className="grid size-10 place-items-center rounded-lg border border-border bg-card">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </span>
          <span className="text-sm font-semibold tracking-wide">TRACEIQ AUTHORIZATION</span>
        </div>

        <div className="border-y border-border py-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Connect an MCP client
          </p>
          <h1 id="mcp-consent-title" className="mt-2 text-2xl font-semibold text-foreground">
            {loading ? "Review access" : `Allow ${authorization?.client_name ?? "this client"}?`}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Choose the workspace and access this client may use. High-impact actions still require separate approval.
          </p>
        </div>

        {loading ? (
          <p role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Loading authorization details
          </p>
        ) : authorization ? (
          <div className="divide-y divide-border">
            <div className="py-6">
              <label htmlFor="mcp-workspace" className="text-sm font-medium text-foreground">
                Workspace
              </label>
              <select
                id="mcp-workspace"
                value={workspaceId}
                onChange={(event) => setWorkspaceId(event.target.value)}
                disabled={submitting || authorization.workspaces.length === 0}
                className="mt-2 h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {authorization.workspaces.length === 0 ? (
                  <option value="">No available workspaces</option>
                ) : (
                  authorization.workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name} · {workspace.role}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="py-6">
              <h2 className="text-sm font-medium text-foreground">Requested access</h2>
              <ul className="mt-4 space-y-4">
                {authorization.scopes.map((scope) => (
                  <li key={scope} className="flex gap-3">
                    <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full bg-emerald-600" />
                    <span>
                      <span className="block text-sm font-medium text-foreground">{scope}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {SCOPE_DESCRIPTIONS[scope] ?? "Access TraceIQ capabilities"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-5 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {!loading && authorization ? (
          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={submitting}
              onClick={() => void respond(false)}
            >
              Deny
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={submitting || authorization.workspaces.length === 0}
              onClick={() => void respond(true)}
            >
              {submitting ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ArrowUpRight aria-hidden="true" />}
              {submitting ? "Continuing" : "Allow access"}
            </Button>
          </div>
        ) : null}
      </section>
    </main>
  );
}