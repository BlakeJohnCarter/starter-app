/**
 * Invitation rules shared by the invite form, the invite-member edge function and the accept page.
 * The database is the authority: accept_invitation() checks the token hash, expiry and email.
 */
import { z } from "zod";

export const INVITE_TTL_DAYS = 7;
/** Invites one owner may send per hour (edge function rate limit). */
export const INVITES_PER_HOUR = 20;

/** Exact, case-insensitive comparison everywhere. Never use ilike/like on emails. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const acceptInviteSchema = z.object({
  invitationId: z.uuid(),
  token: z.string().min(32).max(200),
});
export type AcceptInvite = z.infer<typeof acceptInviteSchema>;

/** The token goes in the URL fragment: browsers never send it to a server or put it in access logs. */
export function inviteLink(siteUrl: string, invitationId: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/invite/${invitationId}#token=${token}`;
}

/** The inverse of inviteLink: the token from a URL fragment such as "#token=abc". */
export function readInviteToken(hash: string): string {
  return new URLSearchParams(hash.replace(/^#/, "")).get("token") ?? "";
}
