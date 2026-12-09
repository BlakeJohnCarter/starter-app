// POST { workspaceId, email, role } -> adds an existing user to a workspace and emails them.
// Edge function because it needs the service role (look up a user by email) and a secret (Resend).
import { inviteInputSchema } from "../_shared/domain/notes.ts";
import { fail, ok, preflight } from "../_shared/http.ts";
import { requireUser, serviceClient, userClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  if (req.method !== "POST") return fail(405, "Method not allowed");

  const caller = userClient(req);
  if (!(await requireUser(caller))) return fail(401, "Sign in first", "unauthenticated");

  const parsed = inviteInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid input", "invalid_input");
  const { workspaceId, email, role } = parsed.data;

  // 1. Authorize AS THE CALLER before touching the service role.
  const { data: allowed } = await caller.rpc("authorize", { workspace_id: workspaceId, permission: "members.manage" });
  if (!allowed) return fail(403, "You cannot manage members of this workspace", "forbidden");

  // 2. Elevated step: find the account.
  const admin = serviceClient();
  const { data: profile } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (!profile) return fail(404, "No account uses that email yet", "no_account");

  // 3. Write AS THE CALLER, so RLS is still the last word.
  const { error } = await caller.from("workspace_members").insert({ workspace_id: workspaceId, user_id: profile.id, role });
  if (error?.code === "23505") return fail(409, "Already a member", "already_member");
  if (error) return fail(400, error.message);

  return ok({ emailed: await sendInviteEmail(email) });
});

async function sendInviteEmail(to: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false; // local dev: no email provider configured
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_FROM") ?? "noreply@example.com",
      to,
      subject: "You were added to a workspace",
      text: `You now have access. Sign in at ${Deno.env.get("SITE_URL") ?? "the app"}.`,
    }),
  });
  return res.ok;
}
