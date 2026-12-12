/**
 * The test gate: production code may not change without a test changing in the same diff.
 * Pure function so it is unit-tested; scripts/harness/check-tests-changed.ts runs it on git output.
 */
const TEST = [/\.test\.tsx?$/, /\.spec\.ts$/, /^tests\//, /^e2e\//];
const PRODUCTION = [/^src\/.+\.(ts|tsx)$/, /^supabase\/migrations\/.+\.sql$/, /^supabase\/functions\/.+\.ts$/, /^scripts\/.+\.(ts|mjs)$/];
/** Generated or declarative files that never need their own test. */
const EXEMPT = [/^src\/lib\/database\.types\.ts$/, /^src\/shared\/ui\//, /^src\/main\.tsx$/, /^src\/test\//];

export interface TestGateResult {
  ok: boolean;
  production: string[];
  tests: string[];
}

export function classify(files: string[]): TestGateResult {
  const tests = files.filter((f) => TEST.some((r) => r.test(f)));
  const production = files.filter(
    (f) => !tests.includes(f) && PRODUCTION.some((r) => r.test(f)) && !EXEMPT.some((r) => r.test(f)),
  );
  return { ok: production.length === 0 || tests.length > 0, production, tests };
}
