---
name: new-resource
description: Add a new data resource (table + RLS + permissions + REST + UI feature slice + optional MCP tools) the way this repo does it, test-first. Use when asked to add an entity, table, model or feature backed by data.
---

# New resource

Use `notes` as the reference for every step. Follow the `tdd` skill throughout.

1. **Decide access** with the user if not given: which workspace roles may read/create/update/delete?
   App admins read-only? Write it as new entries in `PERMISSIONS` (`supabase/functions/_shared/domain/permissions.ts`), e.g. `"tasks.read": ["viewer","editor","owner"]`.
2. **Failing tests:**
   - `tests/api/permission-matrix.test.ts`: add an `attempt` per new permission (type error until you do).
   - Run `npm run test:api` → fails (table does not exist).
3. **Migration** `npm run db:new <resource>`: table with `workspace_id`, `enable row level security`, per-column grants,
   policies via `(select private.has_permission(workspace_id, '<perm>'))`, seed rows for `role_permissions`,
   indexes on `workspace_id`. Follow `supabase/migrations/CLAUDE.md`. Add the table to `CONTENT_TABLES` in `scripts/security/check-migrations.mjs`.
4. `npm run db:reset && npm run db:types && npm run test:api` → green.
5. **Shared rules:** zod input schema in `_shared/domain/<resource>.ts` (+ unit test).
6. **Feature slice** `src/features/<resource>/`: `api.ts` → `queries.ts` (key factory) → `components/` → panel/page → `index.ts`.
   Playwright spec first for the main flow and one role-aware assertion.
7. **MCP (ask):** should AI clients use it? If yes: failing case in `tests/api/mcp.test.ts`, then tools in `_shared/mcp/tools.ts`; list them in `docs/mcp.md`.
8. `npm run docs:api && npm run docs:matrix && npm run check:full`. PR with the template.
