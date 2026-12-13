/**
 * Red-first gate (issue #15). The test gate proves that a test changed; this proves the changed tests FAIL
 * against the base branch's production code, which is what "write the failing test first" means. An
 * unrelated test edit can no longer unlock a production change.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { redFirstCandidates } from "./red-first-files.ts";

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

const script = resolve("scripts/harness/red-first.ts");
const TEST = [
  'import { test } from "node:test";',
  'import assert from "node:assert";',
  'import { add } from "./a.ts";',
].join("\n");

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "red-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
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
    env: { ...process.env, RED_FIRST_CMD: "node --experimental-strip-types --test", TEST_GATE_SKIP: "" },
  });

describe("red-first gate (end to end in a temporary repo)", () => {
  it("passes when the new test fails on the base code and the branch fixes it", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/a.test.ts"), `${TEST}\ntest("adds", () => assert.equal(add(1, 2), 3));\n`);
    commit("test: failing");
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("fix");
    const r = run(dir);
    expect(r.stdout + r.stderr).toMatch(/red on the base/i);
    expect(r.status).toBe(0);
  });

  it("fails when the changed tests already pass on the base code (they prove nothing about the change)", () => {
    const { dir, commit } = repo();
    writeFileSync(join(dir, "src/a.test.ts"), `${TEST}\ntest("zero", () => assert.equal(add(2, 0), 2));\n`);
    writeFileSync(join(dir, "src/a.ts"), "export const add = (a: number, b: number) => a + b;\n");
    commit("change with a test that was green already");
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("src/a.test.ts");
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
