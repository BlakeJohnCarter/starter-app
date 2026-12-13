# Architecture

**PostgREST is the API. RLS is the authorization. The browser is a thin, typed client.**

```
Browser (React)                          Supabase
┌──────────────────────────────┐         ┌──────────────────────────────────────┐
│ Page/Panel  (composition)    │         │ PostgREST  /rest/v1  ── RLS policies ─┐
│   └ components/ (render)     │         │                     private.has_permission()
│   └ queries.ts (React Query) │──HTTP──▶│ Edge functions /functions/v1         │
│       └ api.ts (supabase-js) │         │   invitations (as caller; creates a  │
└──────────────────────────────┘         │                 pending invitation)  │
AI client (Claude, …) ──MCP──────────────▶│   mcp (as caller, no service role)   │
                                         └──────────────────────────────────────┘
shared rules: supabase/functions/_shared/domain/*  (browser imports as @domain/*)
```

## Why it is shaped like this

ForeverShared, which this template came from, ended up with 2,000–3,000-line components (a page doing
data access, access control, a wizard and rendering at once), 60 files calling the database client
directly, and the same rule copied into the browser and an edge function. Each of those caused real
bugs. Here each one is prevented **by tooling, not by convention**:

| Problem | Prevention |
|---------|------------|
| Giant components | ESLint `max-lines` 150 / `max-lines-per-function` 60 / `complexity` 12 on `.tsx` — errors, not warnings |
| Database calls everywhere | `no-restricted-imports`: only `features/*/api.ts` may import the client |
| Fetching in effects, duplicate requests | React Query only; `no-restricted-syntax` bans `.from/.rpc/.invoke` inside `useEffect`; one session store |
| Rules copied between browser and edge | `_shared/domain/` is imported by both (Vite alias + Deno relative import) |
| Access rules drifting from code | `permissions.ts` generates the docs, seeds are drift-tested, every cell is an HTTP test |
| Stale context docs, broken links | Nested `CLAUDE.md` files; `docs:check-links` in CI |

## Request rules (from ForeverShared's request-efficiency pass)

- One query per screen region; embed related rows (`select("…, profiles(email)")`) instead of chaining requests.
- Counts come from the view (`note_count`) or `head: true`, never by downloading rows.
- `staleTime: 30s`, no refetch on window focus (`src/app/queryClient.ts`).
- Never cache an authorization answer across resources.
- RLS is for security, not filtering: still send `.eq("workspace_id", id)` so Postgres can use the index.
