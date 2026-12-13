# Access matrix

**Who can do what. The single source of truth.** Before building anything that reads, changes or
shares data, find its row here. A change to a policy, grant, `SECURITY DEFINER` function or
edge-function auth check updates this file in the same pull request.

## How it is kept true

| Layer | File | Role |
|-------|------|------|
| Definition | `supabase/functions/_shared/domain/permissions.ts` | The matrix as code. The table below is generated from it |
| Authority | `role_permissions` seed + RLS policies calling `private.has_permission()` | The database decides. Nothing else is trusted |
| Proof | `tests/api/permission-matrix.test.ts` | Calls the real REST API as every actor for every permission |
| Drift check | `tests/api/security-rules.test.ts` | Fails if the seeded `role_permissions` differ from `permissions.ts` |
| Record rules | `supabase/functions/_shared/domain/policies.ts` | Pundit-style policies for rules that depend on the row (leaving, last owner). Predict the database, never replace it (ADR 0007) |
| Agreement | `tests/api/policy-agreement.test.ts` | Runs every record rule as every actor; fails if a policy and the database disagree |
| Gate | `npm run security:functions` | Every edge function checks its caller and calls `authorizeCaller()` before the service role (R8) |
| Courtesy | `can(role, permission)` / `policies` in the browser | Hides buttons. Never a security check |

## The actors

| Actor | Who | Where the role lives |
|-------|-----|----------------------|
| owner / editor / viewer | A member of one workspace | `workspace_members.role` (per workspace) |
| admin | Support staff, app-wide, **read-only** | `user_roles` (`role = 'admin'`) |
| outsider | Signed in, not a member | — |
| anon | Not signed in | — (no grants on any table) |

## Matrix

<!-- GENERATED:matrix START (npm run docs:matrix) -->
| Permission | owner | editor | viewer | admin | outsider | anon |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `workspace.read` | ✅ | ✅ | ✅ | ✅ | — | — |
| `workspace.update` | ✅ | — | — | — | — | — |
| `workspace.delete` | ✅ | — | — | — | — | — |
| `members.read` | ✅ | ✅ | ✅ | ✅ | — | — |
| `members.manage` | ✅ | — | — | — | — | — |
| `notes.read` | ✅ | ✅ | ✅ | ✅ | — | — |
| `notes.create` | ✅ | ✅ | — | — | — | — |
| `notes.update` | ✅ | ✅ | — | — | — | — |
| `notes.delete` | ✅ | ✅ | — | — | — | — |
| `attachments.read` | ✅ | ✅ | ✅ | — | — | — |
| `attachments.create` | ✅ | ✅ | — | — | — | — |
| `attachments.delete` | ✅ | ✅ | — | — | — | — |
<!-- GENERATED:matrix END -->

Workspace creation is not a cell: any signed-in user may call `rpc/create_workspace` and becomes its owner.
Joining is not a cell either: an invitee calls `rpc/accept_invitation` with the emailed token (R11).
Invitations are covered by `members.manage` (only owners create, read and revoke them).
Every user may call `rpc/export_my_data` and `rpc/delete_my_account` for themselves only (`docs/privacy.md`).
A member may always remove **themselves** (leave), except the last owner.

## Security rules

| # | Rule | Enforced by |
|---|------|-------------|
| R1 | Deny by default. `auto_expose_new_tables = false`: every table, view and function needs an explicit `GRANT`. Every table enables RLS | `supabase/config.jsonc`, `check-migrations` rule `table-no-rls` |
| R2 | Every `SECURITY DEFINER` function revokes from `public, anon, authenticated`, then grants narrowly, and pins `search_path = ''` | `definer-no-revoke`, `definer-no-search-path` |
| R3 | Helper functions live in the `private` schema (not exposed over the API) | Review |
| R4 | Every policy names its role (`TO authenticated`) and wraps `auth.uid()` as `(select auth.uid())` | `policy-no-to`, `policy-to-public`, `policy-bare-auth-fn` |
| R5 | No content table is open to `anon` | `content-open-to-anon`, `security-rules.test.ts` |
| R6 | Columns a role may change are granted per column (`grant update (title, body)`), so ids, owners and money columns are never writable through a broad policy | Migrations, review |
| R7 | Roles are read **live** from tables, not from JWT claims, so a revoked role stops working on the next request | ADR 0002 |
| R8 | Edge functions authorize **as the caller** (`authorizeCaller()`, which asks the database) before using the service role, and write as the caller where they can | `security:functions` gate, `edge-functions.test.ts` |
| R9 | The MCP server never uses the service role. Every tool runs as the caller | `mcp.test.ts` |
| R10 | Every endpoint that does work for a caller is rate limited per user (`consume_rate_limit`), with limits fixed server-side in `rate_limit_buckets` (callers name a bucket only): `invitations` 20/hour (applied inside `create_invitation()`, the only way to create one), `mcp` 120/minute. Sign-up and sign-in are limited by Supabase Auth (`auth.rate_limit` in `config.jsonc`) | `rate-limit.test.ts`, review |
| R11 | Membership needs the invitee's consent: no INSERT on `workspace_members` for `authenticated`; joins only through `create_workspace()` or `accept_invitation()` (token hash + exact email) | `invitations.test.ts`, ADR 0005 |
| R12 | Files: one private bucket; storage policies decide from the object path, never from an editable row; no UPDATE or DELETE on objects for users (deletion is queued) | `attachments.test.ts`, ADR 0006 |
| R13 | Emails are compared exactly (`eq` on lower-cased values), never with `like`/`ilike` | `invitations.test.ts` |

## Changing access

1. Write the failing test first: add or change the cell's expectation in `permissions.ts` (or the rule in `policies.ts` for a
   row-dependent rule); `npm run test:api` fails.
2. Change the seed and/or policies in a **new** migration.
3. `npm run test:api` passes. `npm run docs:matrix && npm run docs:api`.
4. Open a pull request. The reviewer reads this file's diff.
