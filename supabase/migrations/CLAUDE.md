# Migrations

`npm run db:new <name>` creates a file. Never edit a migration that is on `main`; add a new one.
`npm run security:migrations` checks every rule marked † below (CI blocks on it).

Checklist for every migration:
- † `alter table … enable row level security` for every new table (`table-no-rls`).
- Explicit grants (`auto_expose_new_tables = false`): `grant select, insert, update (col, col), delete on … to authenticated;`
  and `grant all on … to service_role;`. Grant UPDATE **per column**. Never grant to `anon` without a decision recorded in `docs/decisions/`.
- † Every policy has `TO authenticated` (`policy-no-to`, `policy-to-public`); † no `using (true)` except reference data, marked `-- security-allow: policy-using-true <reason>`.
- Policies call `(select private.has_permission(<workspace_id>, '<perm>'))`. † Wrap `auth.uid()` as `(select auth.uid())` (`policy-bare-auth-fn`).
- Helpers go in schema `private`. † `SECURITY DEFINER` → `set search_path = ''` + `revoke all … from public, anon, authenticated` + narrow `grant execute`.
- New permission? Add it to `permissions.ts` **and** the `role_permissions` seed in a new migration. `security-rules.test.ts` fails on drift.
- New content table? Add it to `CONTENT_TABLES` in `scripts/security/check-migrations.mjs`.

After applying: `npm run db:reset && npm run db:types && npm run docs:api && npm run docs:matrix && npm run test:api`.
