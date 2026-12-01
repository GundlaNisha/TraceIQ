import { useApiClient } from "@/lib/api/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Repository } from "@/lib/types/api";
import { useWorkspaceStore } from "@/stores/workspace";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  user_role?: "owner" | "admin" | "member" | "viewer" | string | null;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  user_image: string | null;
  role: "owner" | "admin" | "member" | "viewer";
  invited_by: string | null;
  created_at: string;
}

export interface WorkspaceInvite {
  id: string;
  workspace_id: string;
  email: string;
  role: string;
  token: string;
  invited_by: string;
  accepted_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface WorkspaceInvitePreview {
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  workspace_description: string | null;
  email: string;
  role: "owner" | "admin" | "member" | "viewer" | string;
  invited_by_name: string | null;
  invited_by_email: string | null;
  created_at: string;
  expires_at: string;
  is_expired: boolean;
  already_accepted: boolean;
  is_current_user_member: boolean;
  current_user_role: string | null;
}

export interface UserInvitation {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  workspace_description: string | null;
  email: string;
  role: string;
  token: string;
  invited_by_name: string | null;
  invited_by_email: string | null;
  created_at: string;
  expires_at: string;
}

export interface WorkspaceSummary {
  workspace: Workspace;
  member_count: number;
  repository_count: number;
  requirement_count: number;
  user_role: string | null;
}

// ---------------------------------------------------------------------------
// Query hooks
// ---------------------------------------------------------------------------

export function useWorkspaces() {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspaces"],
    queryFn: async () => {
      const res = await fetchApi("/api/v1/workspaces", {});
      if (!res.ok) throw new Error("Failed to fetch workspaces");
      const data = (await res.json()) as Workspace[];

      // Self-heal stale persisted workspace IDs (e.g. after DB reset, removal, or deletion)
      const { activeWorkspaceId, activeWorkspaceName, setActiveWorkspace } =
        useWorkspaceStore.getState();
      if (activeWorkspaceId) {
        const match = data.find((w) => w.id === activeWorkspaceId);
        if (!match) {
          setActiveWorkspace(null, null);
        } else if (match.name !== activeWorkspaceName) {
          setActiveWorkspace(match.id, match.name);
        }
      }

      return data;
    },
  });
}

export function useWorkspace(id: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace", id],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${id}`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace");
      return res.json() as Promise<Workspace>;
    },
    enabled: !!id,
  });
}

export function useWorkspaceSummary(id: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_summary", id],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${id}/summary`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace summary");
      return res.json() as Promise<WorkspaceSummary>;
    },
    enabled: !!id,
  });
}

export function useWorkspaceMembers(workspaceId: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_members", workspaceId],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/members`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace members");
      return res.json() as Promise<WorkspaceMember[]>;
    },
    enabled: !!workspaceId,
  });
}

export function useWorkspaceRepositories(workspaceId: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_repositories", workspaceId],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/repositories`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace repositories");
      return res.json() as Promise<Repository[]>;
    },
    enabled: !!workspaceId,
  });
}

export function useWorkspaceRequirements(workspaceId: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_requirements", workspaceId],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/requirements`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace requirements");
      return res.json() as Promise<any[]>;
    },
    enabled: !!workspaceId,
  });
}

export function useWorkspaceInvites(workspaceId: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_invites", workspaceId],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/invites`, {});
      if (!res.ok) throw new Error("Failed to fetch workspace invites");
      return res.json() as Promise<WorkspaceInvite[]>;
    },
    enabled: !!workspaceId,
  });
}

// ---------------------------------------------------------------------------
// Mutation hooks
// ---------------------------------------------------------------------------

export function useCreateWorkspace() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { name: string; description?: string }) => {
      const res = await fetchApi("/api/v1/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to create workspace");
      }
      return res.json() as Promise<Workspace>;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspaces"] }),
  });
}

export function useUpdateWorkspace() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      name,
      description,
    }: {
      id: string;
      name?: string;
      description?: string;
    }) => {
      const res = await fetchApi(`/api/v1/workspaces/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update workspace");
      }
      return res.json() as Promise<Workspace>;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["workspace", data.id] });
      qc.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });
}

export function useDeleteWorkspace() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetchApi(`/api/v1/workspaces/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to delete workspace");
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });
}

export function useAssignRepository() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      repositoryId,
    }: {
      workspaceId: string;
      repositoryId: string;
    }) => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/repositories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_id: repositoryId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to link repository");
      }
      return res.json();
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_repositories", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["repositories"] });
    },
  });
}

export function useUnlinkRepository() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      repositoryId,
    }: {
      workspaceId: string;
      repositoryId: string;
    }) => {
      const res = await fetchApi(
        `/api/v1/workspaces/${workspaceId}/repositories/${repositoryId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to unlink repository");
      }
      return res.json();
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_repositories", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["repositories"] });
    },
  });
}

export function useInviteMember() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      email,
      role,
    }: {
      workspaceId: string;
      email: string;
      role: string;
    }) => {
      const res = await fetchApi(`/api/v1/workspaces/${workspaceId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to send invitation");
      }
      return res.json() as Promise<WorkspaceInvite>;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_invites", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", vars.workspaceId] });
    },
  });
}

export function useUpdateMemberRole() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      userId,
      role,
    }: {
      workspaceId: string;
      userId: string;
      role: string;
    }) => {
      const res = await fetchApi(
        `/api/v1/workspaces/${workspaceId}/members/${userId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update member role");
      }
      return res.json() as Promise<WorkspaceMember>;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_members", vars.workspaceId] });
    },
  });
}

export function useRemoveMember() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      userId,
    }: {
      workspaceId: string;
      userId: string;
    }) => {
      const res = await fetchApi(
        `/api/v1/workspaces/${workspaceId}/members/${userId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to remove member");
      }
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_members", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", vars.workspaceId] });
    },
  });
}

export function useWorkspaceInvitePreview(token: string) {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["workspace_invite_preview", token],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/workspaces/join/${token}`, {});
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to load invitation preview");
      }
      return res.json() as Promise<WorkspaceInvitePreview>;
    },
    enabled: !!token,
    retry: false,
  });
}

export function useAcceptInvite() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const res = await fetchApi(`/api/v1/workspaces/join/${token}/accept`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to accept invitation");
      }
      return res.json() as Promise<Workspace>;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["workspaces"] });
      qc.invalidateQueries({ queryKey: ["workspace", data.id] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", data.id] });
      qc.invalidateQueries({ queryKey: ["workspace_members", data.id] });
      qc.invalidateQueries({ queryKey: ["my_workspace_invitations"] });
    },
  });
}

export function useDeclineInvite() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const res = await fetchApi(`/api/v1/workspaces/join/${token}/decline`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to decline invitation");
      }
      return res.json() as Promise<{ status: string; message: string }>;
    },
    onSuccess: (_data, token) => {
      qc.invalidateQueries({ queryKey: ["workspace_invite_preview", token] });
      qc.invalidateQueries({ queryKey: ["my_workspace_invitations"] });
    },
  });
}

export function useRevokeInvite() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      workspaceId,
      inviteId,
    }: {
      workspaceId: string;
      inviteId: string;
    }) => {
      const res = await fetchApi(
        `/api/v1/workspaces/${workspaceId}/invites/${inviteId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to revoke invitation");
      }
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workspace_invites", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_summary", vars.workspaceId] });
      qc.invalidateQueries({ queryKey: ["my_workspace_invitations"] });
    },
  });
}

export function useMyWorkspaceInvitations() {
  const { fetchApi } = useApiClient();
  return useQuery({
    queryKey: ["my_workspace_invitations"],
    queryFn: async () => {
      const res = await fetchApi("/api/v1/workspaces/invites/me", {});
      if (!res.ok) {
        throw new Error("Could not load workspace invitations");
      }
      return res.json() as Promise<UserInvitation[]>;
    },
    refetchInterval: 30000,
  });
}
