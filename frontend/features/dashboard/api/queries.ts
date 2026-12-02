import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "@/lib/api/client";
import { useWorkspaceStore } from "@/stores/workspace";

export function useDashboardSummary() {
  const { fetchApi } = useApiClient();
  const { activeWorkspaceId } = useWorkspaceStore();
  
  return useQuery({
    queryKey: ["dashboard", "summary", activeWorkspaceId || "personal"],
    queryFn: async () => {
      const res = await fetchApi(`/api/v1/dashboard/summary`);
      if (!res.ok) {
        throw new Error(`Failed to fetch dashboard summary (${res.status})`);
      }
      return res.json();
    },
  });
}
