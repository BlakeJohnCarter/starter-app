/**
 * The Stop hook runs the test gate with --working. CLAUDE.md says to commit the failing test before the
 * fix, so by the time the fix is being written the test is already committed on the branch. The gate must
 * count what the branch changed since main, not only uncommitted files.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve("scripts/harness/check-tests-changed.ts");

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "gate-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.ts"), "export const a = 1;\n");
  git("add", "."); git("commit", "-qm", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-qc", "feature");
  return { dir, git };
}

const gate = (dir: string) =>
  spawnSync("node", ["--experimental-strip-types", script, "--working"], { cwd: dir, encoding: "utf8" });

describe("test gate, --working (Stop hook)", () => {
  it("passes when the failing test was committed first and the fix is uncommitted", () => {
    const { dir, git } = repo();
    writeFileSync(join(dir, "src/a.test.ts"), "// failing test\n");
    git("add", "."); git("commit", "-qm", "test: failing");
    writeFileSync(join(dir, "src/a.ts"), "export const a = 2;\n");
    expect(gate(dir).status).toBe(0);
  });

  it("still fails when the branch changes production code with no test anywhere", () => {
    const { dir } = repo();
    writeFileSync(join(dir, "src/a.ts"), "export const a = 2;\n");
    expect(gate(dir).status).toBe(1);
  });

  it("warns when it can't find where the branch left main (shallow clone, no origin/main)", () => {
    const { dir, git } = repo();
    git("update-ref", "-d", "refs/remotes/origin/main");
    writeFileSync(join(dir, "src/a.test.ts"), "// test\n");
    const result = gate(dir);
    expect(result.stderr).toMatch(/origin\/main/);
    expect(result.stderr).toMatch(/only uncommitted/i);
  });
});
