/**
 * The Stop hook must keep blocking while checks fail. It used to exit 0 whenever stop_hook_active was true,
 * so a second stop went through with the checks still red (PR #4 research, finding 2). Claude Code already
 * caps consecutive Stop-hook continuations at 8 and resets the count whenever Claude calls a tool
 * (https://code.claude.com/docs/en/hooks), so the hook does not need its own loop guard.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const hook = resolve(".claude/hooks/stop-checks.sh");

function repo(dirty: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "stop-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  writeFileSync(join(dir, "a.ts"), "export const a = 1;\n");
  git("add", "."); git("commit", "-qm", "base");
  // No node_modules here, so the typecheck cannot pass: a check that is red.
  if (dirty) writeFileSync(join(dir, "a.ts"), "export const a: number = 'x';\n");
  return dir;
}

/** A repo where typecheck, migrations and unit tests pass, and only the test gate can be red. */
function greenRepo() {
  const dir = mkdtempSync(join(tmpdir(), "stop-green-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
  for (const f of [
    "scripts/harness/check-tests-changed.ts",
    "scripts/harness/tests-changed.ts",
    "scripts/security/check-migrations.mjs",
    "scripts/dev/gen.ts",
    "scripts/dev/generated-lib.ts",
  ]) {
    if (!existsSync(resolve(f))) continue; // files a later change adds
    mkdirSync(join(dir, f, ".."), { recursive: true });
    copyFileSync(resolve(f), join(dir, f));
  }
  mkdirSync(join(dir, "supabase/migrations"), { recursive: true });
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, ".gitignore"), "node_modules\n");
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, types: [] }, include: ["src"] }));
  writeFileSync(join(dir, "vitest.config.mjs"), 'export default { test: { passWithNoTests: true, projects: [{ test: { name: "unit", include: ["src/**/*.test.ts"] } }] } };\n');
  writeFileSync(join(dir, "src/a.ts"), "export const a = 1;\n");
  git("add", "."); git("commit", "-qm", "base");
  // Production code changed, no test changed: only the test gate is red.
  writeFileSync(join(dir, "src/a.ts"), "export const a = 2;\n");
  return dir;
}

/** Like greenRepo, but a migration changed (with a test), and no local stack is running in it. */
function migrationRepo() {
  const dir = greenRepo();
  writeFileSync(join(dir, "src/a.test.ts"), 'import { it } from "vitest";\nit("ok", () => {});\n');
  writeFileSync(join(dir, "supabase/migrations/20261213000000_x.sql"), "create table public.x (id int primary key);\n");
  return dir;
}

const stop = (dir: string, stopHookActive: boolean, env: Record<string, string> = {}) =>
  spawnSync("bash", [hook], {
    input: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: stopHookActive }),
    env: { ...process.env, TEST_GATE_SKIP: "", ...env, CLAUDE_PROJECT_DIR: dir },
    encoding: "utf8",
  });

describe("Stop hook", () => {
  it("lets a turn end when nothing changed", () => {
    expect(stop(repo(false), false).status).toBe(0);
  });

  it("blocks the first stop while a check is red", () => {
    expect(stop(repo(true), false).status).toBe(2);
  });

  it("blocks the second stop too while the check is still red, and says so", () => {
    const r = stop(repo(true), true);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/still/i);
  });

  describe("when only the test gate is red", { timeout: 60_000 }, () => {
    it("blocks the first stop", () => {
      const r = stop(greenRepo(), false);
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/test/i);
    });

    it("lets the second stop through with a warning, so Claude can stop to ask the user (no endless loop)", () => {
      const r = stop(greenRepo(), true);
      expect(r.status).toBe(0);
      expect(r.stdout + r.stderr).toMatch(/without a test/i);
    });

    it("honours TEST_GATE_SKIP=1 for a change that genuinely needs no test", () =>
      expect(stop(greenRepo(), false, { TEST_GATE_SKIP: "1" }).status).toBe(0));
  });

  describe("when a migration changed (generated files may be stale)", { timeout: 60_000 }, () => {
    it("blocks the first stop and says how to regenerate, so CI doesn't find stale files", () => {
      const r = stop(migrationRepo(), false);
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/npm run gen\b/);
    });

    it("lets the second stop through when no stack can run here, so Claude can say so", () => {
      const r = stop(migrationRepo(), true);
      expect(r.status).toBe(0);
      expect(r.stdout + r.stderr).toMatch(/generated files/i);
    });
  });
});
