/**
 * SessionStart hook (issue #11): a cloud agent session starts Docker and the local stack in the background,
 * so endpoint tests and generated files work without a CI round trip. On a laptop it does nothing.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const hook = resolve(".claude/hooks/session-start.sh");

function run(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "session-"));
  const marker = join(dir, "ran");
  const r = spawnSync("bash", [hook], {
    input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }),
    env: { ...process.env, AGENT_SETUP: "", CLAUDE_CODE_REMOTE: "", CLAUDE_PROJECT_DIR: dir, AGENT_SETUP_CMD: `touch ${marker}`, ...env },
    encoding: "utf8",
  });
  // The setup runs in the background; give it a moment.
  spawnSync("sleep", ["1"]);
  return { ...r, dir, ran: existsSync(marker) };
}

describe("SessionStart hook", () => {
  it("does nothing outside a cloud session", () => {
    const r = run({ CLAUDE_CODE_REMOTE: "" });
    expect(r.status).toBe(0);
    expect(r.ran).toBe(false);
  });

  it("starts the setup in the background in a cloud session and tells Claude where the log is", () => {
    const r = run({ CLAUDE_CODE_REMOTE: "true" });
    expect(r.status).toBe(0);
    expect(r.ran).toBe(true);
    expect(r.stdout).toMatch(/logs\/agent-setup\.log/);
    expect(existsSync(join(r.dir, "logs/agent-setup.log"))).toBe(true);
    expect(readFileSync(join(r.dir, "logs/agent-setup.log"), "utf8")).toBeDefined();
  });

  it("can be turned off with AGENT_SETUP=0", () => {
    expect(run({ CLAUDE_CODE_REMOTE: "true", AGENT_SETUP: "0" }).ran).toBe(false);
  });
});
