import type { InviteInput } from "@domain/notes.ts";
import type { WorkspaceRole } from "@domain/permissions.ts";
import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

export async function listMembers(workspaceId: string) {
  return unwrap(
    await supabase
      .from("workspace_members")
      .select("user_id, role, profiles(email, display_name)")
      .eq("workspace_id", workspaceId)
      .order("created_at"),
  );
}

export async function changeRole(workspaceId: string, userId: string, role: WorkspaceRole) {
  unwrap(await supabase.from("workspace_members").update({ role }).eq("workspace_id", workspaceId).eq("user_id", userId));
}

export async function removeMember(workspaceId: string, userId: string) {
  unwrap(await supabase.from("workspace_members").delete().eq("workspace_id", workspaceId).eq("user_id", userId));
}

/** Pending invitations (owners only, by RLS). token_hash is never readable. */
export async function listInvitations(workspaceId: string) {
  return unwrap(
    await supabase
      .from("invitations")
      .select("id, email, role, expires_at")
      .eq("workspace_id", workspaceId)
      .is("accepted_at", null)
      .order("created_at"),
  );
}

export async function revokeInvitation(id: string) {
  unwrap(await supabase.from("invitations").delete().eq("id", id));
}

/** Edge function: creates the invitation and emails the link (needs the email provider's secret). */
export async function inviteMember(input: InviteInput) {
  const { data, error } = await supabase.functions.invoke<{ success: boolean; error?: string }>("invite-member", { body: input });
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? error.message);
  }
  return data;
}

export type Invitation = Awaited<ReturnType<typeof listInvitations>>[number];
export type Member = Awaited<ReturnType<typeof listMembers>>[number];
