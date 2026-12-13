# Tests

- `tests/api/` runs against the **local** stack: `npm run db:start`, `npm run functions:serve`, then `npm run test:api`.
- `buildWorld()` (support/actors.ts) gives one signed-in client per actor: owner, editor, viewer, outsider, admin, anon.
  Users are created fresh per file with unique emails, so tests never depend on each other.
- Assert **outcomes over HTTP**, not implementation: RLS denials show up as an error (insert), zero rows
  (select/update/delete with `.select()`), or a 401/403 from a function.
- `policy-agreement.test.ts` runs each record-aware rule in `policies.ts` as every actor and fails if the database disagrees.
- `permission-matrix.test.ts` is data-driven from `permissions.ts`. Adding a permission without an
  `attempt` is a type error — that is deliberate.
- Playwright (`e2e/`) checks what each role **sees**. The API tests check what each role **can do**. Don't
  duplicate a matrix cell in Playwright.
