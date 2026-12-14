/** Which changed tests the red-first gate can run on its own (pure, unit-tested). */
import { classify } from "./tests-changed.ts";

/** Endpoint (tests/api) and browser (e2e) tests need the local Supabase stack, so red-first can't run them. */
const NEEDS_STACK = [/^tests\//, /^e2e\//];
/** Output generated from production code. The base must produce its own, so the branch's copy stays behind. */
const GENERATED = [/^docs\/api\//];

/** Changed files that go to the base worktree with the tests: everything but production code and generated output. */
export function copiedToBase(files: string[]): string[] {
  const { production } = classify(files);
  return files.filter((f) => !production.includes(f) && !GENERATED.some((r) => r.test(f)));
}

export function redFirstCandidates(files: string[]): { unit: string[]; stackOnly: string[] } {
  const { tests } = classify(files);
  return {
    unit: tests.filter((f) => !NEEDS_STACK.some((r) => r.test(f))),
    stackOnly: tests.filter((f) => NEEDS_STACK.some((r) => r.test(f))),
  };
}

/** The parts of vitest's `--reporter=json` output that the verdict reads. */
export interface VitestReport {
  testResults: { name: string; status: string; message?: string; assertionResults: { fullName: string; status: string }[] }[];
}

export interface RedFirstVerdict {
  /** red: a test failed when it ran; green: everything passed; inconclusive: nothing ran far enough to tell. */
  verdict: "red" | "green" | "inconclusive";
  /** Tests that ran and failed on the base code. */
  red: string[];
  /** Files that failed before any test ran (an import of a module that does not exist yet, a syntax error). */
  inconclusive: string[];
}

/**
 * A changed test proves the change only if it ran on the base code and failed there. A file that cannot
 * even load on the base (it imports a module this branch adds) fails whatever it asserts, so it is
 * inconclusive, not red. No report, or no tests, is inconclusive too.
 */
export function redFirstVerdict(report: VitestReport | undefined): RedFirstVerdict {
  const red: string[] = [];
  const inconclusive: string[] = [];
  let ran = 0;
  for (const file of report?.testResults ?? []) {
    const done = file.assertionResults.filter((a) => a.status === "passed" || a.status === "failed");
    ran += done.length;
    if (!done.length && file.status === "failed") inconclusive.push(file.name);
    for (const a of done) if (a.status === "failed") red.push(`${file.name} > ${a.fullName}`);
  }
  const verdict = red.length ? "red" : ran && !inconclusive.length ? "green" : "inconclusive";
  return { verdict, red, inconclusive };
}
