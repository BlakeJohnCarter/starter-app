/**
 * Red-first gate (issue #15). The test gate proves that a test changed; this proves the changed tests FAIL
 * against the base branch's production code, which is what "write the failing test first" means. An
 * unrelated test edit can no longer unlock a production change.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { copiedToBase, redFirstCandidates, redFirstVerdict } from "./red-first-files.ts";

describe("redFirstCandidates", () => {
  it("runs unit tests that sit beside code, not endpoint or browser tests (they need the local stack)", () => {
    expect(redFirstCandidates([
      "src/features/notes/NoteCard.test.tsx",
      "supabase/functions/_shared/domain/notes.test.ts",
      "scripts/harness/x.test.ts",
      "tests/api/notes.test.ts",
      "e2e/notes.spec.ts",
      "src/features/notes/api.ts",
    ])).toEqual({
      unit: ["src/features/notes/NoteCard.test.tsx", "supabase/functions/_shared/domain/notes.test.ts", "scripts/harness/x.test.ts"],
      stackOnly: ["tests/api/notes.test.ts", "e2e/notes.spec.ts"],
    });
  });
});

describe("copiedToBase", () => {
  it("takes tests, fixtures and docs to the base, but not production code or generated output (that is what the base must produce)", () => {
    expect(copiedToBase([
      "scripts/docs/api-spec.test.ts",
      "tests/api/support/actors.ts",
      "README.md",
      "docs/api/openapi.json",
      "docs/api/index.html",
      "scripts/docs/build-api.ts",
    ])).toEqual(["scripts/docs/api-spec.test.ts", "tests/api/support/actors.ts", "README.md"]);
  });
});

describe("redFirstVerdict (reads vitest's JSON report)", () => {
  const file = (name: string, status: string, tests: string[], message = "") => ({
    name, status, message, assertionResults: tests.map((t) => ({ fullName: t.slice(2), status: t[0] === "x" ? "failed" : "passed" })),
  });

  it("red when at least one test fails on an assertion", () =>
    expect(redFirstVerdict({ testResults: [file("/r/a.test.ts", "failed", ["x adds", "v zero"])] }).verdict).toBe("red"));

  it("green when every test passes", () =>
    expect(redFirstVerdict({ testResults: [file("/r/a.test.ts", "passed", ["v adds"])] }).verdict).toBe("green"));

  it("inconclusive when a file fails to load (e.g. imports a module that does not exist yet): that proves nothing", () => {
    const v = redFirstVerdict({ testResults: [file("/r/b.test.ts", "failed", [], "Failed to load url ./b.ts")] });
    expect(v.verdict).toBe("inconclusive");
    expect(v.inconclusive).toEqual(["/r/b.test.ts"]);
  });

  it("red still wins when another file only failed to load", () =>
    expect(redFirstVerdict({ testResults: [file("/r/a.test.ts", "failed", ["x adds"]), file("/r/b.test.ts", "failed", [], "boom")] }).verdict).toBe("red"));

  it("inconclusive when the runner wrote no report or found no tests", () => {
    expect(redFirstVerdict(undefined).verdict).toBe("inconclusive");
    expect(redFirstVerdict({ testResults: [] }).verdict).toBe("inconclusive");
  });
});

const script = resolve("scripts/harness/red-first.ts");
const TEST = [
  'import { expect, test } from "vitest";',
  'import { add } from "./a.ts";',
].join("\n");

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "red-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  // vitest comes from this repo's node_modules; the gate links it into its worktree too.
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
  writeFileSync(join(dir, ".gitignore"), "node_modules\n");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a - b;\n");
  git("add", "."); git("commit", "-qm", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-qc", "feature");
  const commit = (msg: string) => { git("add", "."); git("commit", "-qm", msg); };
  return { dir, commit };
}

const run = (dir: string) =>
  spawnSync("node", ["--experimental-strip-types", script, "origin/main"], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, RED_FIRST_CMD: "npx vitest run", TEST_GATE_SKIP: "" },
  });

describe("red-first gate (end to end in a temporary repo)", { timeout: 60_000 }, () => {
  it("passes when the new test fails on the base code and the branch fixes it", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/a.test.ts"), `${TEST}\ntest("adds", () => expect(add(1, 2)).toBe(3));\n`);
    commit("test: failing");
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("fix");
    const r = run(dir);
    expect(r.stdout + r.stderr).toMatch(/red on the base/i);
    expect(r.status).toBe(0);
  });

  it("fails when the changed tests already pass on the base code (they prove nothing about the change)", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/a.test.ts"), `${TEST}\ntest("zero", () => expect(add(2, 0)).toBe(2));\n`);
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("change with a test that was green already");
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("src/a.test.ts");
  });

  it("fails as inconclusive when the new test only fails because its module does not exist on the base yet", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/b.test.ts"), 'import { expect, test } from "vitest";\nimport { double } from "./b.ts";\ntest("zero", () => expect(double(0)).toBe(0));\n');
    writeFileSync(join(dir, "src/b.ts"), "export const double = (n: number) => n * 2;\n");
    commit("new module with a test that asserts nothing about the change");
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/inconclusive/i);
    expect(r.stderr).toContain("src/b.test.ts");
  });

  it("copies changed test helpers the tests import (any non-production file), not only src/test/", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/cases.json"), "[[1, 2, 3]]\n");
    writeFileSync(join(dir, "src/a.test.ts"), `${TEST}\nimport cases from "./cases.json";\ntest.each(cases as number[][])("adds %i+%i", (a, b, c) => expect(add(a!, b!)).toBe(c));\n`);
    commit("test: failing, with fixtures");
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("fix");
    const r = run(dir);
    expect(r.stdout + r.stderr).toMatch(/red on the base/i);
    expect(r.status).toBe(0);
  });

  it("does not block when only endpoint or browser tests changed, and says it could not check them", () => {
    const { dir, commit } = repo();
    mkdirSync(join(dir, "tests/api"), { recursive: true });
    writeFileSync(join(dir, "tests/api/a.test.ts"), "// needs the local stack\n");
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("change");
    const r = run(dir);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/not checked/i);
  });
});
