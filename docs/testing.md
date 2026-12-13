# Testing — test-driven by default

Every change starts with a failing test. The kind depends on what changes:

| Layer | Tool | Runs against | Command |
|-------|------|--------------|---------|
| Pure rules (`_shared/domain`, utils) | Vitest | memory | `npm test` |
| **Endpoints per role** — REST, RPC, edge functions, MCP | Vitest + supabase-js / fetch / MCP client | local Supabase | `npm run test:api` |
| User flows and role-aware UI | Playwright | `vite dev` + local Supabase | `npm run test:e2e` |
| Migration rules | `check-migrations.mjs` | SQL files | `npm run security:migrations` |
| Coverage of shared domain rules (90% lines) | Vitest + v8 | memory | `npm run test:coverage` |
| Test-first gate | `scripts/harness/check-tests-changed.ts` | git diff | `npm run test:gate` |

## How test-first is checked (partly)

- **CI** (`checks` job): a PR that changes production code (`src/`, `supabase/`, `scripts/`) without changing any
  test file fails. Helpers and fixtures (`tests/api/support/`, `e2e/support/`) do not count. Genuine exceptions (a copy fix, a config bump) get the PR label `no-test-needed` and a reason in
  the description.
- **Stop hook** (`.claude/hooks/stop-checks.sh`): runs whenever the branch differs from `main`, and stops a turn
  with failing unit tests, a type error, a broken migration rule or production changes with no test change.
- The gate proves a test file changed, not that it was written first or that it covers the change. Commit history shows that: put the failing
  test in its own commit before the fix.

## The loop

```bash
npm run db:start            # once per session (Docker)
npm run functions:serve     # separate terminal
npm run env:local           # writes .env.local for the app
```

1. Write the test (e.g. add `notes.archive: ["editor","owner"]` to `permissions.ts` → the matrix test
   now fails to type-check until you add an `attempt`, then fails at runtime).
2. `npm run test:api -- -t notes.archive` — see it fail for the right reason.
3. Add the migration (`npm run db:new notes_archive`), `npm run db:reset`, `npm run db:types`.
4. Green. Then the UI: Playwright spec first, then the component.
5. `npm run docs:api && npm run docs:matrix`, `npm run check:full`, open a PR.

## Swagger

`docs/api/openapi.json` is generated from the live local PostgREST (as a signed-in user) plus the edge
functions, with each operation tagged with `x-permissions` from the matrix. View it:

```bash
npx serve docs/api   # then open the printed URL
```

CI regenerates it and fails if the committed copy is stale.

## The role-matrix test

`tests/api/permission-matrix.test.ts` builds a world with an owner, editor, viewer, outsider, admin
and anon, then for **every permission × every actor** performs the real call and asserts it is
allowed exactly when `permissions.ts` says so (54 cases today). Removing one row from the
`role_permissions` table makes exactly the affected cells fail — verified when the template was built.
