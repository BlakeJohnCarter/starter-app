# Starter App — agent context

A template for Supabase + React products. **Start with [docs/principles.md](docs/principles.md)**: the brief,
the engineering principles, and how this agent setup works. Before harness or process work, read `docs/lessons.md`.
One example resource (workspaces → members → notes)
proves every layer; copy its shape for new resources. Keep this file short: details live in
`docs/` and in the `CLAUDE.md` next to the code they govern (they load when you work there).

## How work is done here (non-negotiable)

1. **Test first.** Write the failing test, watch it fail, then make it pass. Which test: see the table below.
   Partly enforced: CI and the Stop hook fail a change to production code that changes no test file
   (`docs/testing.md`). That proves a test changed, not that it came first or covers the change: commit the
   failing test before the fix so the history shows the order, and reviewers check it.
2. **Pull requests only.** Branch from `main`, open a PR, CI must be green. Never push to `main`.
3. **`npm run check` before every commit**; `npm run check:full` (needs the local stack) before opening a PR.
4. **One GitHub issue per PR.** Work is tracked in this repo's GitHub Issues (not Linear). Search before filing; put `(#n)` at the end of the PR title, `n` in the branch and `Fixes #n` in the body (`Part of #n` for one step). See `docs/issues.md`.

| Change | Failing test to write first |
|--------|-----------------------------|
| Who may do what (policy, grant, role, permission) | `tests/api/permission-matrix.test.ts` (edit `permissions.ts`); a rule that depends on the row: `policies.test.ts` + `tests/api/policy-agreement.test.ts` |
| Any REST endpoint / RPC / edge function | `tests/api/*.test.ts` — call it over HTTP as each relevant role |
| MCP tool | `tests/api/mcp.test.ts` |
| A user-visible flow | `e2e/*.spec.ts` (Playwright, real local stack) |
| A pure rule (validation, formatting, `can()`) | `*.test.ts` next to the file (Vitest) |

## Where each job goes

| Job | Put it in |
|-----|-----------|
| Read data | A table or `security_invoker` view, read in `src/features/<name>/api.ts` |
| Single-table write | The table, protected by RLS |
| Who can see/change what | `permissions.ts` + RLS calling `private.has_permission()`; record rules in `policies.ts`, mirrored in SQL and proven by `policy-agreement.test.ts` (ADR 0007). Never ad-hoc checks in components |
| Multi-table write that must succeed together | A database function (`.rpc()`) |
| Secrets, outside services (email, payments, AI), service-role steps | An edge function in `supabase/functions/<resource-verb>/`, wrapped in `withHandler`, rate limited |
| Files | Private bucket + metadata table, path-based storage policies (ADR 0006, `attachments` feature) |
| Let AI agents use a resource | A tool in `supabase/functions/_shared/mcp/tools.ts` (runs as the caller) |
| A rule needed by browser AND edge | `supabase/functions/_shared/domain/` (imported as `@domain/...` in `src/`) |

## Layout

```
src/app/                 router, layout, QueryClient
src/features/<name>/     api.ts → queries.ts → components/ → <Name>Page.tsx / Panel.tsx, index.ts
src/shared/ui/           shadcn primitives
src/lib/                 supabase client (restricted), env, generated database.types.ts
supabase/migrations/     SQL; see supabase/migrations/CLAUDE.md
supabase/functions/      edge functions + _shared (domain rules, MCP tools)
tests/api/               endpoint tests per role (real local Supabase)
e2e/                     Playwright
docs/                    access-matrix.md, api/ (Swagger), architecture, testing, environments, deploy, mcp, decisions/
```

## Hard rules

- ❌ Import `@/lib/supabase` outside `features/*/api.ts` (lint error). Components use hooks from `queries.ts`.
- ❌ Components over 150 lines or functions over 60 (lint error). Split into `components/`.
- ❌ Fetch in `useEffect`. Use React Query with a key from the feature's key factory.
- ❌ Change access without updating `permissions.ts`, the seed, the tests and `docs/access-matrix.md` in the same PR.
- ❌ Hand-edit `src/lib/database.types.ts` or `docs/api/`. Regenerate: `npm run db:types`, `npm run docs:api`.
- ❌ Use the service role where acting as the caller would work. Never in the MCP server.
- ❌ Point tests or scripts at a hosted project. They refuse anything but `127.0.0.1`.
- ❌ Hard-code colours. Use the tokens in `src/index.css`.
- ❌ Skip or weaken a failing test to get green. Fix the code or ask.
- ❌ Compare emails or ids with `like`/`ilike`. Exact, lower-cased `=` (semgrep).
- ❌ Add someone to a workspace without their consent. Invitations only (ADR 0005).
- ❌ Log request bodies, tokens or emails. Use `log()` from `_shared/http.ts` with ids.
- 🔒 Security target is OWASP ASVS 5.0 Level 2. Touching auth, data access, input, files, secrets, outside
  services, logging or dependencies: use the `secure-change` skill first; before the PR, run the
  `security-reviewer` agent. The map is `security/asvs-controls.json` (`npm run security:controls`).

## Commands

| | |
|---|---|
| `npm run stack` / `stack:stop` | Test database: local Supabase (Docker) + edge functions + `.env.local`, one command (`docs/environments.md`) |
| `npm run db:reset` / `db:drift -- --local` | Re-apply migrations + seed / check the schema matches the migrations |
| `npm run dev` | App at http://127.0.0.1:5173 (copy `.env.example` → `.env.local`) |
| `npm test` / `test:api` / `test:e2e` | Unit / endpoint-per-role / browser |
| `npm run db:types && npm run docs:api && npm run docs:matrix` | After any migration |

## Read when relevant

`docs/access-matrix.md` (before touching data access) · `docs/testing.md` · `docs/architecture.md` ·
`docs/environments.md` (local/staging/prod databases) · `docs/deploy.md` (Vercel + Supabase) ·
`docs/mcp.md` · `docs/issues.md` (filing and linking work) · `docs/privacy.md` (before storing anything about a
person) · `docs/operations.md` (backups, restore, jobs, incidents) · `docs/harness.md` (how the agent setup works) ·
`docs/backlog.md` · `docs/decisions/` (why things are the way they are) · `docs/security/policy.md` (security
rules) · `docs/compliance/soc2.md` (what SOC 2 needs beyond code)
