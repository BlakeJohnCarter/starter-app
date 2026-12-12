import type { WorkspaceRole } from "@domain/permissions.ts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeRole, inviteMember, listInvitations, listMembers, removeMember, revokeInvitation } from "./api";

export const memberKeys = {
  all: (workspaceId: string) => ["members", workspaceId] as const,
  list: (workspaceId: string) => [...memberKeys.all(workspaceId), "list"] as const,
  invitations: (workspaceId: string) => [...memberKeys.all(workspaceId), "invitations"] as const,
};

export function useMembers(workspaceId: string) {
  return useQuery({ queryKey: memberKeys.list(workspaceId), queryFn: () => listMembers(workspaceId) });
}

export function useInvitations(workspaceId: string, enabled: boolean) {
  return useQuery({ queryKey: memberKeys.invitations(workspaceId), queryFn: () => listInvitations(workspaceId), enabled });
}

function useInvalidate(workspaceId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: memberKeys.all(workspaceId) });
}

export function useRevokeInvitation(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: revokeInvitation, onSuccess });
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
