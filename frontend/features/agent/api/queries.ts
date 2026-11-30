import { useApiClient } from "@/lib/api/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AgentApproval,
  AgentMessage,
  AgentSession,
  AgentSessionDetail,
  TaggedEntity,
} from "../types";

export function useAgentSessions(workspaceId?: string | null) {
  const { fetchApi } = useApiClient();

  return useQuery<AgentSession[]>({
    queryKey: ["agent-sessions", workspaceId || "all"],
    enabled: true,
    queryFn: async () => {
      const url = workspaceId
        ? `/api/v1/agent/sessions?workspace_id=${workspaceId}`
        : `/api/v1/agent/sessions`;
      const res = await fetchApi(url);
      if (!res.ok) throw new Error("Failed to fetch agent sessions");
      return res.json();
    },
  });
}

export function useAgentSession(sessionId: string | null) {
  const { fetchApi } = useApiClient();

  return useQuery<AgentSessionDetail>({
    queryKey: ["agent-sessions", "detail", sessionId],
    enabled: !!sessionId,
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/agent/sessions/${sessionId}`);
      if (!res.ok) throw new Error("Failed to fetch agent session details");
      return res.json();
    },
  });
}

export function useCreateAgentSession() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();

  return useMutation<
    AgentSession,
    Error,
    { workspace_id?: string | null; repository_id?: string | null; requirement_id?: string | null; title?: string; execution_mode?: "autonomous" | "permission" }
  >({
    mutationFn: async (payload) => {
      const cleanPayload: Record<string, any> = {
        title: payload.title || "New Agent Session",
      };
      if (payload.workspace_id) cleanPayload.workspace_id = payload.workspace_id;
      if (payload.repository_id) cleanPayload.repository_id = payload.repository_id;
      if (payload.requirement_id) cleanPayload.requirement_id = payload.requirement_id;
      if (payload.execution_mode) cleanPayload.execution_mode = payload.execution_mode;

      const res = await fetchApi(`/api/v1/agent/sessions`, {
        method: "POST",
        body: JSON.stringify(cleanPayload),
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`Failed to create agent session (${res.status}): ${errorText}`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agent-sessions"] });
    },
  });
}

export function useDeleteAgentSession() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();

  return useMutation<{ deleted: boolean; id: string }, Error, { sessionId: string; workspaceId?: string | null }>({
    mutationFn: async ({ sessionId }) => {
      const res = await fetchApi(`/api/v1/agent/sessions/${sessionId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`Failed to delete agent session (${res.status}): ${errorText}`);
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["agent-sessions"] });
      qc.removeQueries({ queryKey: ["agent-sessions", "detail", variables.sessionId] });
    },
  });
}

export function useSendAgentMessage() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();

  return useMutation<
    {
      user_message: AgentMessage;
      agent_messages: AgentMessage[];
      pending_approval: AgentApproval | null;
      current_phase: string;
    },
    Error,
    { sessionId: string; content: string; tagged_entities?: TaggedEntity[]; repository_id?: string; requirement_id?: string }
  >({
    mutationFn: async ({ sessionId, content, tagged_entities, repository_id, requirement_id }) => {
      const payload: Record<string, any> = { content };
      if (tagged_entities && tagged_entities.length > 0) {
        payload.tagged_entities = tagged_entities;
      }
      if (repository_id) payload.repository_id = repository_id;
      if (requirement_id) payload.requirement_id = requirement_id;
      const res = await fetchApi(`/api/v1/agent/sessions/${sessionId}/messages`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        let errorMsg = "Failed to send message to agent";
        try {
          const errData = await res.json();
          if (errData?.detail) {
            errorMsg = typeof errData.detail === "string" ? errData.detail : JSON.stringify(errData.detail);
          } else if (errData?.message) {
            errorMsg = errData.message;
          }
        } catch {
          // ignore json parse error
        }
        throw new Error(errorMsg);
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["agent-sessions"] });
      qc.invalidateQueries({ queryKey: ["agent-sessions", "detail", variables.sessionId] });
    },
  });
}

export function useUpdateAgentSession() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();

  return useMutation<
    AgentSession,
    Error,
    { sessionId: string; title?: string; status?: string; repository_id?: string; requirement_id?: string; execution_mode?: "autonomous" | "permission" }
  >({
    mutationFn: async ({ sessionId, ...payload }) => {
      const res = await fetchApi(`/api/v1/agent/sessions/${sessionId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`Failed to update agent session (${res.status}): ${errorText}`);
      }
      return res.json();
    },
    onSuccess: (updatedSession) => {
      qc.invalidateQueries({ queryKey: ["agent-sessions"] });
      qc.invalidateQueries({ queryKey: ["agent-sessions", "detail", updatedSession.id] });
    },
  });
}

export function useSubmitAgentApproval() {
  const { fetchApi } = useApiClient();
  const qc = useQueryClient();

  return useMutation<
    AgentApproval,
    Error,
    { sessionId: string; approvalId: string; action: "approve" | "reject"; user_feedback?: string }
  >({
    mutationFn: async ({ sessionId, approvalId, action, user_feedback }) => {
      const res = await fetchApi(`/api/v1/agent/sessions/${sessionId}/approvals/${approvalId}`, {
        method: "POST",
        body: JSON.stringify({ action, user_feedback }),
      });
      if (!res.ok) throw new Error("Failed to submit approval decision");
      return res.json();
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["agent-sessions"] });
      qc.invalidateQueries({ queryKey: ["agent-sessions", "detail", variables.sessionId] });
    },
  });
}

