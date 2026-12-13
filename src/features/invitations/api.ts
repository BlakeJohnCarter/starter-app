import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

/** Empty unless the token is right AND the caller is signed in with the invited email. */
export async function getInvitation(invitationId: string, token: string) {
  const rows = unwrap(await supabase.rpc("get_invitation", { invitation_id: invitationId, token }));
  return rows[0] ?? null;
}

/** Joins the workspace; returns its id. */
export async function acceptInvitation(invitationId: string, token: string) {
  return unwrap(await supabase.rpc("accept_invitation", { invitation_id: invitationId, token }));
}
