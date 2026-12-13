/**
 * Fails when production code changed without a test changing too.
 *   node --experimental-strip-types scripts/harness/check-tests-changed.ts [base]   # CI: diff vs base
 *   node --experimental-strip-types scripts/harness/check-tests-changed.ts --working # hook: branch since main, incl. uncommitted
 * Escape hatch for a genuine no-test change: PR label `no-test-needed` (CI sets TEST_GATE_SKIP=1).
 */
import { execFileSync } from "node:child_process";
import { classify } from "./tests-changed.ts";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

if (process.env.TEST_GATE_SKIP === "1") {
  console.log("Test gate skipped (no-test-needed label).");
  process.exit(0);
}

const arg = process.argv[2];
// --working: everything the branch changed since it left main, committed or not. Diffing only against HEAD
// rejected the order CLAUDE.md asks for (commit the failing test, then write the fix).
const forkPoint = () => {
  try {
    return git("merge-base", "origin/main", "HEAD")[0] ?? "HEAD";
  } catch {
    // Shallow clones often have no origin/main. Say so, or the gate looks like it checked the whole branch.
    console.error(
      "Test gate: can't find origin/main (shallow clone?), so it is checking only uncommitted files. Run `git fetch origin main` for the full branch.",
    );
    return "HEAD";
  }
};
const files = arg === "--working"
  ? [...new Set([...git("diff", "--name-only", forkPoint()), ...git("ls-files", "--others", "--exclude-standard")])]
  : git("diff", "--name-only", `${arg ?? "origin/main"}...HEAD`);

const result = classify(files);
if (!result.ok) {
  console.error("Production code changed with no test changed alongside it (test-first rule, CLAUDE.md):");
  result.production.forEach((f) => console.error(`  ${f}`));
  console.error("Write the failing test first. If no test can apply, add the PR label `no-test-needed` and say why.");
  process.exit(1);
}
console.log(`Test gate: ${result.production.length} production file(s), ${result.tests.length} test file(s). OK.`);
