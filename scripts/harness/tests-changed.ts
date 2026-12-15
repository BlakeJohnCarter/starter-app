/**
 * The test gate: production code may not change without a test file changing in the same diff.
 * It proves a test changed, not that it came first or covers the change; review and history do that.
 * Pure function so it is unit-tested; scripts/harness/check-tests-changed.ts runs it on git output.
 */
/** Only real test files count. Helpers and fixtures (tests/api/support, e2e/support) do not prove behaviour. */
const TEST = [/\.test\.tsx?$/, /\.spec\.ts$/];
const PRODUCTION = [/^src\/.+\.(ts|tsx)$/, /^supabase\/migrations\/.+\.sql$/, /^supabase\/functions\/.+\.ts$/, /^scripts\/.+\.(ts|mjs)$/];
/** Generated or declarative files that never need their own test. */
const EXEMPT = [/^src\/lib\/database\.types\.ts$/, /^src\/shared\/ui\//, /^src\/main\.tsx$/, /^src\/test\//];

export interface TestGateResult {
  ok: boolean;
  production: string[];
  tests: string[];
}

/** Eval tasks' held-out tests run against an eval workspace, never against this repo's code (evals/README.md). */
const NOT_A_TEST = [/^evals\//];

export function classify(files: string[]): TestGateResult {
  const tests = files.filter((f) => TEST.some((r) => r.test(f)) && !NOT_A_TEST.some((r) => r.test(f)));
  const production = files.filter(
    (f) => !tests.includes(f) && PRODUCTION.some((r) => r.test(f)) && !EXEMPT.some((r) => r.test(f)),
  );
  return { ok: production.length === 0 || tests.length > 0, production, tests };
}
