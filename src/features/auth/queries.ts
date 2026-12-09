import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listMyAppRoles, signIn, signOut, signUp } from "./api";
import { useSession } from "./session";

export const authKeys = {
  appRoles: (userId: string) => ["auth", "app-roles", userId] as const,
};

export function useAppRoles() {
  const state = useSession();
  const userId = state.status === "ready" ? state.session?.user.id : undefined;
  return useQuery({
    queryKey: authKeys.appRoles(userId ?? "anon"),
    queryFn: listMyAppRoles,
    enabled: Boolean(userId),
  });
}

export function useSignIn() {
  return useMutation({ mutationFn: signIn });
}

export function useSignUp() {
  return useMutation({ mutationFn: signUp });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({ mutationFn: signOut, onSuccess: () => client.clear() });
}
