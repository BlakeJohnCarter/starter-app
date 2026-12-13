/** Which changed tests the red-first gate can run on its own (pure, unit-tested). */
import { classify } from "./tests-changed.ts";

/** Endpoint (tests/api) and browser (e2e) tests need the local Supabase stack, so red-first can't run them. */
const NEEDS_STACK = [/^tests\//, /^e2e\//];

export function redFirstCandidates(files: string[]): { unit: string[]; stackOnly: string[] } {
  const { tests } = classify(files);
  return {
    unit: tests.filter((f) => !NEEDS_STACK.some((r) => r.test(f))),
    stackOnly: tests.filter((f) => NEEDS_STACK.some((r) => r.test(f))),
  };
}
