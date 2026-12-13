# Database authorization: how it is split, recorded and reviewed

Date: 2026-12-14. Question: should access rules live in the database, the app, or both, and how do policy changes get checked in a pull request?

## Verdict

- The database is the enforcement point. The browser talks to PostgREST directly, so anything not enforced by RLS is not enforced.
- "Both" already exists here, and that matches OWASP's advice to enforce on the server and add defence in depth. The app layer is `public.authorize()` in edge functions and `can()` in the browser, which only hides buttons.
- A second copy of the rules in TypeScript (closed PR 54) adds drift risk without adding enforcement.

## How policy changes are recorded and checked

| Practice | Source | Here |
|----------|--------|------|
| Policies live only in migrations, in git | Supabase CLI workflow | Yes |
| Test each rule as a real role, including the cross-user case, and prove the test fails on a broken policy | [Supabase: Test RLS policies](https://supabase.com/docs/guides/database/postgres/testing-row-level-security) | Yes, over the REST API: `tests/api/permission-matrix.test.ts` (not pgTAP; same coverage, uses the client the app uses) |
| Seed matches code | own | `tests/api/security-rules.test.ts` |
| Lint the migration files | own | `npm run security:migrations` |
| Lint the built schema with Supabase's checks | [Supabase Advisors](https://supabase.com/docs/guides/monitoring-and-debugging/advisors.md) | Added here: `npm run db:lint:security` |
| Schema matches migrations | own | `npm run db:drift` |
| Human review of policy files | GitHub CODEOWNERS | File exists; enforced only once branch protection is on (#7) |
| Server-side checks on every request, deny by default | [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Yes |

## Not done

- A committed snapshot of `pg_policies` for easier diffs. Migrations already show each change as SQL, and the matrix test shows its effect, so this adds little.
- pgTAP. The API tests already cover the same cases through the real client.
