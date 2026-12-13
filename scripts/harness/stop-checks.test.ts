/**
 * The Stop hook must keep blocking while checks fail. It used to exit 0 whenever stop_hook_active was true,
 * so a second stop went through with the checks still red (PR #4 research, finding 2). Claude Code already
 * caps consecutive Stop-hook continuations at 8 and resets the count whenever Claude calls a tool
 * (https://code.claude.com/docs/en/hooks), so the hook does not need its own loop guard.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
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

const stop = (dir: string, stopHookActive: boolean) =>
  spawnSync("bash", [hook], {
    input: JSON.stringify({ hook_event_name: "Stop", stop_hook_active: stopHookActive }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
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
});
