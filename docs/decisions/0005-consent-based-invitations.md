# 0005 — Membership needs the invitee's consent

**Status:** accepted (replaces "owner adds an existing account")

## Context

The first version let an owner add any account to a workspace: `invite-member` looked the email up with
`ILIKE` and inserted a `workspace_members` row, and RLS let owners insert any `user_id`. Three problems:

1. `ILIKE` treats `_` and `%` as wildcards, so `ab_d@x.com` could match `abcd@x.com`. Someone else's account.
2. A 404 for "no account" told any owner whether an email had signed up (account enumeration).
3. Nobody agreed to join. Being added to a workspace shares your email and name with its members.

## Decision

- An owner creates an **invitation** (`public.invitations`): email (lower-cased), role, `sha256(token)`, expiry 7 days.
- The token exists only in the emailed link, in the URL **fragment** (`/invite/<id>#token=…`), so it never
  reaches a server, proxy or access log. The database stores the hash; no role can read it over the API.
- `accept_invitation(id, token)` succeeds only when the token hash matches, the invitation is unexpired and
  unused, and the caller is signed in with **exactly** that email. Every failure gives the same message.
- `POST /functions/v1/invitations` (renamed from `invite-member`, so the path names the resource) answers 201 and the same for known and unknown emails. Exact match (`eq`) everywhere.
- `workspace_members` has no INSERT grant for `authenticated`. Members arrive only through
  `create_workspace()` (first owner) or `accept_invitation()`.
- Inviting is rate limited (20 per owner per hour) and audited (`audit_log`).

## Consequences

- An invitee without an account signs up with the invited email, then opens the link.
- Email delivery is now on the critical path. Without `RESEND_API_KEY` nothing is sent (local dev); the
  owner can still see the pending invitation.
- Proven by `tests/api/invitations.test.ts` and `e2e/invitations.spec.ts`.
