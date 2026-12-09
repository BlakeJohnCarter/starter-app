---
name: new-migration
description: Write or review a Supabase SQL migration in this repo (tables, policies, grants, functions, triggers). Use whenever SQL under supabase/migrations changes.
---

# New migration

1. `npm run db:new <snake_name>` — never edit a migration already on `main`.
2. Write the failing API test first (`tests/api/`), unless the change is invisible over HTTP (e.g. an index).
3. Follow every item in `supabase/migrations/CLAUDE.md`. Most common misses:
   - per-column `grant update (...)` and `grant all … to service_role` (tables are not auto-exposed);
   - `(select auth.uid())`, not bare `auth.uid()`;
   - `SECURITY DEFINER` without `set search_path = ''` and the revoke/grant pair.
4. `npm run security:migrations` (must print 0 findings), then
   `npm run db:reset && npm run db:types && npm run test:api`.
5. If access changed: `permissions.ts`, the `role_permissions` seed, `npm run docs:matrix`. Always `npm run docs:api`.
6. Backwards compatibility: the live frontend keeps running while this applies. Add → deploy → switch → remove in a later PR.
7. Never run `supabase db push` or `link` yourself; deploys happen through `.github/workflows/deploy-db.yml` after merge.
