/**
 * Red-first gate (issue #15): the test gate proves a test changed; this proves the changed unit tests FAIL
 * on the base branch's code. It checks out the merge base in a temporary worktree, copies in the PR's
 * changed tests and every other changed non-production file (fixtures, helpers; not generated docs/api), and runs the tests. At
 * least one test must run and fail. A file that only fails to load (it imports a module the branch adds) is
 * inconclusive, so a brand-new module needs one test against code that already exists, or the label.
 * Endpoint and browser tests need the local stack, so they are reported, not checked.
 *   node --experimental-strip-types scripts/harness/red-first.ts [base]   (default origin/main)
 * Skipped by the `no-test-needed` label (TEST_GATE_SKIP=1). RED_FIRST_CMD overrides the test command.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { classify } from "./tests-changed.ts";
import { copiedToBase, redFirstCandidates, redFirstVerdict, type RedFirstVerdict, type VitestReport } from "./red-first-files.ts";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

if (process.env.TEST_GATE_SKIP === "1") {
  console.log("Red-first skipped (no-test-needed label).");
  process.exit(0);
}

const base = process.argv[2] ?? "origin/main";
const files = git("diff", "--name-only", "--diff-filter=d", `${base}...HEAD`);
const { production } = classify(files);
if (production.length === 0) {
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
function runInBase(): RedFirstVerdict {
  // Everything the branch changed except production code and its generated output goes along with the
  // tests: fixtures, helpers, setup. The production code stays at the base, which is the point.
  for (const f of copiedToBase(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    copyFileSync(resolve(root, f), join(dir, f));
  }
  if (existsSync(join(root, "node_modules")) && !existsSync(join(dir, "node_modules"))) {
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  }
  const report = join(dir, ".red-first.json");
  const [cmd = "npx", ...args] = (process.env.RED_FIRST_CMD || "npx vitest run --project unit").split(/\s+/);
  spawnSync(cmd, [...args, "--reporter=json", `--outputFile=${report}`, ...unit], { cwd: dir, encoding: "utf8" });
  return redFirstVerdict(existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as VitestReport) : undefined);
}

let result: RedFirstVerdict;
try {
  result = runInBase();
} finally {
  // process.exit would skip this, so the verdict is printed after cleanup.
  execFileSync("git", ["worktree", "remove", "--force", dir], { stdio: "pipe" });
}
const rel = (f: string) => f.replace(`${dir}/`, "");
const label = "If no test can apply, use the `no-test-needed` label and say why.";
if (result.verdict === "red") {
  console.log(`Red-first OK: the changed tests are red on the base code (${mergeBase.slice(0, 7)}), so they test this change.`);
  console.log(result.red.map((t) => `  red: ${rel(t)}`).join("\n"));
  if (result.inconclusive.length) console.log(`Could not load on the base (not counted): ${result.inconclusive.map(rel).join(", ")}`);
} else if (result.verdict === "inconclusive") {
  console.error(
    "Red-first inconclusive: no changed test ran and failed on the base code. These failed before any test ran\n" +
      "(usually an import of a module this branch adds), which proves nothing about what they assert:\n" +
      (result.inconclusive.length ? result.inconclusive.map((f) => `  ${rel(f)}`).join("\n") : "  (no test report, or no tests found)") +
      "\nAdd a test that runs against code that already exists and fails without your change. " + label,
  );
  process.exit(1);
} else {
  console.error(
    "Red-first failed: these changed tests already pass on the base code, so they don't prove the change:\n" +
      unit.map((f) => `  ${f}`).join("\n") +
      "\nWrite a test that fails without your change (CLAUDE.md, test-first). " + label,
  );
  process.exit(1);
}
