---
name: tdd
description: The test-first loop for this repo. Use for ANY change to behaviour — a feature, a bug fix, an access rule, an endpoint, an MCP tool or a screen — before writing production code.
---

# Test-first loop

1. **Pick the test layer** (root `CLAUDE.md` table). Access or endpoint → `tests/api/`. Screen → `e2e/`. Pure rule → co-located `*.test.ts`.
2. **Make sure the stack is up** for API/e2e tests: `npx supabase status` (else `npm run db:start`), functions served (`npm run functions:serve`), `npm run env:local`.
3. **Write the test. Run it. Watch it fail** — and read the failure: it must fail for the reason you expect (not a typo, not a missing stack).
   - Bug fix: the test reproduces the bug first.
4. **Smallest change to pass.** Migration → `npm run db:reset && npm run db:types`.
5. **Run the layer, then `npm run check`.** Refactor while green; components stay under the lint limits.
6. **Regenerate docs** if schema/access changed: `npm run docs:api && npm run docs:matrix`.
7. Commit test + code together on a branch; open a PR using the template. Say which test was written first.

Never weaken, skip or delete a failing test to get green. If a test seems wrong, stop and ask.
