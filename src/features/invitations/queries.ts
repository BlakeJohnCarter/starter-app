import { acceptInviteSchema } from "@domain/invitations.ts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { acceptInvitation, getInvitation } from "./api";

export const invitationKeys = {
  detail: (id: string) => ["invitations", "detail", id] as const,
};

export function useInvitation(invitationId: string, token: string) {
  const valid = acceptInviteSchema.safeParse({ invitationId, token }).success;
  return useQuery({
    queryKey: invitationKeys.detail(invitationId),
    queryFn: () => getInvitation(invitationId, token),
    enabled: valid,
    retry: false,
  });
}

export function useAcceptInvitation(invitationId: string, token: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => acceptInvitation(invitationId, token),
    onSuccess: () => client.invalidateQueries(),
  });
}
