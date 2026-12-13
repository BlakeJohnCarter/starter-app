/**
 * Red-first gate (issue #15): the test gate proves a test changed; this proves the changed unit tests FAIL
 * on the base branch's code. It checks out the merge base in a temporary worktree, copies in the PR's
 * changed test files, and runs them. At least one must fail, or the tests don't prove anything about the
 * change. Endpoint and browser tests need the local stack, so they are reported, not checked.
 *   node --experimental-strip-types scripts/harness/red-first.ts [base]   (default origin/main)
 * Skipped by the `no-test-needed` label (TEST_GATE_SKIP=1). RED_FIRST_CMD overrides the test command.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { classify } from "./tests-changed.ts";
import { redFirstCandidates } from "./red-first-files.ts";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

if (process.env.TEST_GATE_SKIP === "1") {
  console.log("Red-first skipped (no-test-needed label).");
  process.exit(0);
}

const base = process.argv[2] ?? "origin/main";
const files = git("diff", "--name-only", "--diff-filter=d", `${base}...HEAD`);
if (classify(files).production.length === 0) {
  console.log("Red-first: no production code changed.");
  process.exit(0);
}

const { unit, stackOnly } = redFirstCandidates(files);
if (stackOnly.length) console.log(`Red-first not checked for endpoint/browser tests (need the local stack): ${stackOnly.join(", ")}`);
if (!unit.length) {
  console.log("Red-first: no unit tests changed, so nothing to run here; the test gate and CI's endpoint tests still apply.");
  process.exit(0);
}

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "red-first-"));
const mergeBase = git("merge-base", base, "HEAD")[0] ?? base;
execFileSync("git", ["worktree", "add", "--quiet", "--detach", dir, mergeBase], { stdio: "pipe" });
function runInBase(): boolean {
  // Shared test setup the PR changed goes along with its tests.
  const support = files.filter((f) => f.startsWith("src/test/"));
  for (const f of [...unit, ...support]) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    copyFileSync(resolve(root, f), join(dir, f));
  }
  if (existsSync(join(root, "node_modules")) && !existsSync(join(dir, "node_modules"))) {
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  }
  const [cmd = "npx", ...args] = (process.env.RED_FIRST_CMD || "npx vitest run --project unit --reporter=dot").split(/\s+/);
  return spawnSync(cmd, [...args, ...unit], { cwd: dir, encoding: "utf8" }).status !== 0;
}

let red: boolean;
try {
  red = runInBase();
} finally {
  // process.exit would skip this, so the verdict is printed after cleanup.
  execFileSync("git", ["worktree", "remove", "--force", dir], { stdio: "pipe" });
}
if (red) {
  console.log(`Red-first OK: the changed tests are red on the base code (${mergeBase.slice(0, 7)}), so they test this change.`);
} else {
  console.error(
    "Red-first failed: these changed tests already pass on the base code, so they don't prove the change:\n" +
      unit.map((f) => `  ${f}`).join("\n") +
      "\nWrite a test that fails without your change (CLAUDE.md, test-first). If no test can apply, use the `no-test-needed` label and say why.",
  );
  process.exit(1);
}
