// POST /functions/v1/invitations { workspaceId, email, role } -> 201, creates a pending invitation and emails the invitee a link.
// Membership happens only when the invitee accepts (accept_invitation), signed in with that email.
// The answer is the same whether or not the email has an account, so it cannot be used to find
// out who has signed up. See docs/decisions/0005-consent-based-invitations.md.
import { inviteInputSchema } from "../_shared/domain/notes.ts";
import { INVITE_TTL_DAYS, INVITES_PER_HOUR, inviteLink, normalizeEmail } from "../_shared/domain/invitations.ts";
import { created, fail, log, methodNotAllowed, withHandler } from "../_shared/http.ts";
import { requireUser, userClient } from "../_shared/supabase.ts";

Deno.serve(withHandler("invitations", async (req, { requestId }) => {
  if (req.method !== "POST") return methodNotAllowed("POST");

  const caller = userClient(req);
  if (!(await requireUser(caller))) return fail(401, "Sign in first", "unauthenticated");

  const parsed = inviteInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid input", "invalid_input");
  const { workspaceId, role } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  const { data: allowedRate, error: rateError } = await caller.rpc("consume_rate_limit", { bucket: "invitations", max_hits: INVITES_PER_HOUR, window_seconds: 3600 });
  if (rateError) throw new Error(`rate limit check failed: ${rateError.message}`); // 500, not a fake 429
  if (!allowedRate) return fail(429, "Too many invitations. Try again later.", "rate_limited");

  const { data: allowed } = await caller.rpc("authorize", { workspace_id: workspaceId, permission: "members.manage" });
  if (!allowed) return fail(403, "You cannot manage members of this workspace", "forbidden");

  // Everything below runs AS THE CALLER: RLS stays the last word, and no service role is needed.
  // An owner can see co-members' profiles, so this reveals nothing they could not already see.
  // Exact match (eq), never ilike: `_` and `%` are ordinary characters in an email.
  const { data: existing } = await caller.from("workspace_members")
    .select("user_id, profiles!inner(email)").eq("workspace_id", workspaceId).eq("profiles.email", email).limit(1);
  if (existing?.length) return fail(409, "Already a member", "already_member");

  const token = randomToken();
  await caller.from("invitations").delete().eq("workspace_id", workspaceId).eq("email", email).is("accepted_at", null);
  const { data: invitation, error } = await caller.from("invitations")
    .insert({ workspace_id: workspaceId, email, role, token_hash: await sha256Hex(token) }).select("id").single();
  if (error || !invitation) {
    log("warn", "invite_insert_failed", { requestId, code: error?.code });
    return fail(400, "Could not create the invitation", "invite_failed");
  }

  const siteUrl = Deno.env.get("SITE_URL") ?? "http://127.0.0.1:5173";
  const emailed = await sendInviteEmail(email, inviteLink(siteUrl, invitation.id, token));
  return created({ invited: true, emailed, expiresInDays: INVITE_TTL_DAYS });
}));

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sendInviteEmail(to: string, link: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false; // local dev: no email provider configured
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error", // ASVS V15.3.2: never follow a redirect with the API key attached
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_FROM") ?? "noreply@example.com",
      to,
      subject: "You're invited to a workspace",
      text: `You've been invited to join a workspace. Sign in with this email address, then open:\n\n${link}\n\nThe link works once and expires in ${INVITE_TTL_DAYS} days. If you weren't expecting this, ignore it.`,
    }),
  });
  return res.ok;
}
