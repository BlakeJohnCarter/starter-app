# Privacy: what we hold about people, and what happens to it

The operator's record for the NZ Privacy Act 2020. The user-facing notice is `src/features/legal/PrivacyPage.tsx`
(route `/privacy`); keep the two in step. Replace bracketed parts before launch. Not legal advice.

## Personal information held

| Data | Where | Why | Kept |
|------|-------|-----|------|
| Email, display name | `auth.users`, `profiles` | Sign-in; show members to each other | Until account deletion |
| Notes, workspace names | `notes`, `workspaces` | The service | Until deleted. Notes in shared workspaces outlive their author, unattributed |
| Files | Storage bucket `attachments`, `note_attachments` | The service | Until the row is deleted, then removed by `attachments-cleanup` |
| Invitee email (given by an owner) | `invitations` | Send the invitation | Pending: 7 days. Accepted or expired rows: purge after 90 days (see operations) |
| Membership and invitation changes (ids only: no invitee email, no token) | `audit_log` | Security, disputes | 12 months, then purge |
| Request logs (no bodies, no tokens) | Supabase edge function logs | Debugging | Platform default (days) |
| Error reports (if `VITE_SENTRY_DSN` set) | Sentry | Fix crashes | Sentry plan default. User id only; email, IP, request bodies and URL fragments (invite tokens) are stripped |

Other people's data: members see each other's email and name only while they share a workspace
(`private.shares_workspace`). Invitees learn the workspace name only by holding the token.

## How each principle is met

| IPP | Duty | How |
|-----|------|-----|
| 1, 4 | Collect only what is needed, fairly | Email and optional name. No tracking, no analytics |
| 3 | Tell people at collection | `/privacy`, linked from every signed-in page |
| 3A | Tell people when their information came from someone else | The invitation email itself tells the invitee who invited them and to what |
| 5 | Keep it secure | RLS on every table, deny-by-default grants, private bucket, audit log, rate limits (`docs/access-matrix.md`) |
| 6 | Access on request | `/account` → **Download my data** (`rpc/export_my_data`): profile, memberships, and the notes and files the user wrote in workspaces they still belong to |
| 7 | Correction | Display name is editable; email change through Supabase Auth; anything else by request |
| 9 | Do not keep longer than needed | Account deletion (`rpc/delete_my_account`); retention table above. **The purge jobs are a setup step per environment, not shipped in a migration**: schedule them from `docs/operations.md`, or the retention periods above are not met |
| 11 | Limit disclosure | Only co-members see each other. Admins read metadata and notes for support, never files. No sale, no ads |
| 12 | Cross-border disclosure | Processors below may store data outside NZ. Choose regions and record them here |

## Processors

| Processor | Purpose | Region |
|-----------|---------|--------|
| Supabase | Database, auth, storage, edge functions | [project region] |
| Vercel | Static hosting, CDN | Global edge |
| Resend | Invitation email | [region] |
| Sentry (optional) | Error reports | [US / EU] |

## Account deletion: what happens

1. Refused while the user is the **only owner** of a workspace that has other members (they hand it over first,
   so nobody loses a shared workspace by accident).
2. Workspaces where they are the only member are deleted, with their notes and files (files queued for removal).
3. The auth user is deleted. Cascades remove `profiles`, `user_roles` and memberships. `created_by` on notes,
   workspaces and attachments becomes `NULL`: shared content stays, without their name.
4. `audit_log` keeps the user's id (not email) for its retention period, for security.

## Breaches

A privacy breach likely to cause serious harm must be notified to the Office of the Privacy Commissioner and
affected people as soon as practicable. Steps: `docs/operations.md` → Incidents.
