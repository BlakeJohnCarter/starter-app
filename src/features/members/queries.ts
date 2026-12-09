import type { WorkspaceRole } from "@domain/permissions.ts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeRole, inviteMember, listMembers, removeMember } from "./api";

export const memberKeys = {
  list: (workspaceId: string) => ["members", workspaceId] as const,
};

export function useMembers(workspaceId: string) {
  return useQuery({ queryKey: memberKeys.list(workspaceId), queryFn: () => listMembers(workspaceId) });
}

function useInvalidate(workspaceId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: memberKeys.list(workspaceId) });
}

export function useInviteMember(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: inviteMember, onSuccess });
}

export function useChangeRole(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: (v: { userId: string; role: WorkspaceRole }) => changeRole(workspaceId, v.userId, v.role), onSuccess });
}

export function useRemoveMember(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: (userId: string) => removeMember(workspaceId, userId), onSuccess });
}
