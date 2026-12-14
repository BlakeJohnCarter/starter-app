# Security policy for this codebase

The documented rules that OWASP ASVS 5.0 asks an application to write down. Each heading names the ASVS
requirements it answers; `security/asvs-controls.json` points here as evidence. Change a rule here and in
the code in the same pull request. Plain words first, so a new contributor (person or agent) can follow it.

## Remediation windows (V15.1.1, V15.2.1)

How fast a known-vulnerable dependency must be fixed, counted from when the advisory is published or
first seen by `npm run security:audit`, whichever is later.

| Severity | Window | What happens in CI |
|----------|--------|--------------------|
| Critical | 7 days | Fails at once. An exception in `security/audit-exceptions.json` may last at most 7 days |
| High | 30 days | Fails at once. An exception may last at most 30 days |
| Moderate | 90 days | Reported as a warning; fix in the next dependency update |
| Low | Next routine update | Reported as a warning |

An exception names the GHSA id, a reason (why it is not reachable, or that no fix exists yet), the date it
was added and the date it expires. Expired exceptions fail CI again. Dependabot raises update PRs weekly
for npm and GitHub Actions (`.github/dependabot.yml`). The same windows apply to Supabase CLI, Deno
runtime and GitHub Action versions.

## Input validation rules (V2.1.1, V2.1.2, V2.1.3)

- Every write has a Zod schema in `supabase/functions/_shared/domain/` that the browser form, the edge
  function and the MCP tool all use. The database repeats the hard limits as `check` constraints, so a call
  that skips the schema still cannot store bad data.
- Combined rules (an attachment row must point at a note in the same workspace; an invitation's email must
  match the signed-in user) live in the database: RLS policies and `SECURITY DEFINER` functions.
- Untrusted JSON is parsed by Zod into new objects. No deep merges or dynamic property names from input
  (prototype pollution, V15.3.6). Comparisons use `===` under TypeScript `strict`.
- Business limits: invitations and other abusable actions go through `consume_rate_limit()`, per user and
  per action. Supabase Auth has its own per-IP limits (`supabase/config.jsonc`, `auth.rate_limit`). Notes
  and workspaces have no global quota yet; add one before opening sign-ups to the public.

## Files (V5.1.1)

- Allowed types and the 10 MB limit are in `supabase/functions/_shared/domain/attachments.ts` and in the
  storage bucket config, so the browser and Storage enforce the same list.
- Paths are built by the app (`<workspace>/<note>/<uuid>-<safe name>`); user-supplied file names are
  stripped to plain characters and never decide where a file goes.
- Files are downloaded through short-lived signed URLs from a private bucket, never served from a public
  path, and never executed. Archives are stored, not unpacked.
- Not done: malware scanning (V5.4.3). Add it before letting outsiders upload into workspaces they don't
  share with the uploader.

## Authentication (V6.1.1, V6.1.3, V6.3.4)

One pathway: email and password through Supabase Auth. Invitation links do not sign anyone in; they need a
signed-in account whose email matches. No anonymous sign-ins, no social providers, no magic links, no
phone sign-in. No password hints or secret questions. Passwords never expire on a timer; they change when
the user changes them or when one is known to be leaked (V6.2.10). Adding a pathway means updating this section and `supabase/config.jsonc` in the same PR.

- Passwords: at least 10 characters, no composition rules, any characters, never trimmed, up to 72 bytes
  (bcrypt's limit). Changing a password needs a recent sign-in and the current password.
- Brute force and credential stuffing: Supabase Auth's per-IP rate limits (`sign_in_sign_ups`,
  `token_verifications`, `email_sent`). Turn on CAPTCHA in the hosted project before a public launch.
- Breached passwords (V6.2.4, V6.2.12) and MFA (V6.3.3) need the hosted project's settings; see the
  rollout plan in `docs/reports/owasp-soc2-harness.md`.

## Sessions (V7.1.1, V7.1.2)

- Supabase Auth issues a JWT access token that lives 1 hour (`jwt_expiry`) and a refresh token that rotates
  on every use and is refused if reused after 10 seconds.
- Target, to set in the hosted project once on a paid plan: inactivity timeout 7 days, absolute lifetime
  30 days (Auth → Sessions). Until then sessions last until sign-out or refresh-token revocation.
- Concurrent sessions: allowed, one per device. Signing out ends the current device's session; deleting
  an account ends all of them.

## Authorization (V8.1.1, V8.1.2)

`docs/access-matrix.md` is the rulebook: every role, every permission, field-level notes. The database
decides (RLS and `private.has_permission()`), the browser only hides buttons.

## Cryptography and keys (V11.1.1, V11.1.2)

This app writes no cryptography of its own. Inventory:

| Key or secret | Where it lives | Who can read it | Rotation |
|---------------|----------------|-----------------|----------|
| Supabase publishable key | Vercel env, browser bundle | Public by design | On compromise |
| Supabase secret (service) key | Supabase function secrets, GitHub Actions secret | Edge functions that need it, deploy job | Yearly and on staff change |
| JWT signing keys | Supabase Auth (managed) | Supabase | Supabase-managed; rotate in dashboard on compromise |
| Database password | GitHub Actions secret (`SUPABASE_DB_PASSWORD`) | Deploy job | Yearly and on staff change |
| Supabase access token | GitHub Actions secret | Deploy job | Yearly |
| Anthropic API key (`ANTHROPIC_API_KEY`, optional) | GitHub Actions secret | Weekly security audit job only | Yearly and on staff change |
| Resend API key (`RESEND_API_KEY`) | Supabase function secrets | Invitations function | Yearly and on staff change |
| Sentry DSN | Vercel env | Public by design (ingest only) | On abuse |
| Invitation tokens | Generated per invite (32 random bytes), stored as SHA-256 | Nobody can read the hash over the API | Single use, 7-day expiry |

Passwords are hashed by Supabase Auth (bcrypt). TLS is terminated by Vercel and Supabase.

## Communication inventory (V13.1.1, V13.2.4)

The app talks to: Supabase (REST, Auth, Storage, edge functions; the CSP also allows Realtime over WSS,
unused today), Sentry ingest (errors, when configured), Supabase Auth's mailer and Resend (invitation
emails, from the invitations function). Nothing else.
The CSP `connect-src` in `vercel.json` is the allowlist for the browser; edge functions call only Supabase
and Resend.

## Sensitive data (V14.1.1, V14.1.2)

Classification and handling are in `docs/privacy.md` (personal information held, processors, deletion).
Levels used here: **secret** (passwords, keys, tokens: never logged, never stored in plain text),
**personal** (emails, names, note content: never logged, never sent to Sentry, exported and deleted on
request), **internal** (ids, counts, timings: may be logged).

## Resource-heavy functions (V15.1.3)

Attachment upload (10 MB cap), the data export (one user's rows only) and the attachment cleanup job
(batched, service role only). MCP tool calls are rate-limited like the UI's.

## Logging inventory (V16.1.1, V16.2.3)

| Layer | What is logged | Where | Retention |
|-------|----------------|-------|-----------|
| Edge functions | One JSON line per request: function, request id, method, status, duration; errors as `unhandled` | Supabase function logs | Supabase plan default; ship to a log drain for longer |
| Database | `audit_log` rows for membership and role changes (who, what, when) | Postgres | Kept with the data |
| Auth | Sign-ins, sign-ups, failures | Supabase Auth logs | Supabase plan default |
| Browser | Unhandled errors without email, IP or request bodies | Sentry | Sentry plan default |

Never logged: request bodies, tokens, passwords, emails (semgrep rule `sensitive-field-in-log`).

## Security events (V16.3.1, V16.3.2, V16.3.3)

Logged today: authentication events (Supabase Auth), denied edge-function calls (status in the request
line), role and membership changes (`audit_log`). Not yet logged: RLS denials on REST calls (Postgres
returns an empty result, not an error), so repeated probing is not visible. See the rollout plan.

## Scheduled security scans (V15.1.1)

Both run weekly on Monday morning New Zealand time, and by hand from the Actions tab. Neither touches a hosted
project.

- **OWASP ZAP** (`.github/workflows/zap.yml`): a passive scan of the built app with the production headers,
  and an active scan of PostgREST and the edge functions as a signed-in user, both on a local stack. Rules in
  `.zap/` set what fails the job. No secrets, no model cost.
- **Model audit** (`.github/workflows/security-audit.yml`): Cloudflare's security-audit skill
  (`.claude/skills/security-audit/SOURCE.md`) reviews every unit of the repo with read-only agents, checks each
  finding a second time, and looks across units. It runs only when the `ANTHROPIC_API_KEY` secret is set, and
  costs model time on every run. Read `FINAL-REPORT.md` in the run's artifacts, and file real findings as
  issues with the `security` label.
