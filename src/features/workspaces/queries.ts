import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createWorkspace, getMyWorkspace, listMyWorkspaces } from "./api";

export const workspaceKeys = {
  all: ["workspaces"] as const,
  list: () => [...workspaceKeys.all, "list"] as const,
  detail: (id: string) => [...workspaceKeys.all, "detail", id] as const,
};

export function useMyWorkspaces() {
  return useQuery({ queryKey: workspaceKeys.list(), queryFn: listMyWorkspaces });
}

export function useWorkspace(id: string) {
  return useQuery({ queryKey: workspaceKeys.detail(id), queryFn: () => getMyWorkspace(id) });
}

export function useCreateWorkspace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: createWorkspace,
    onSuccess: () => client.invalidateQueries({ queryKey: workspaceKeys.all }),
  });
}
