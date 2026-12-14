/** The PreToolUse guard blocks the commands an agent must never run, even inside a chain. */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const run = (command: string) =>
  spawnSync(".claude/hooks/guard-git.sh", { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" }).status;

describe("guard-git.sh", () => {
  it.each(["git push origin main", "cd app && git push origin main", "git push origin HEAD:main", "git push --force origin x", "git push -f origin x", "npx supabase db push", "supabase link --project-ref x", "cat .env.local",
    // Bypasses found in review (docs/reviews/pr-3-harness-review.md): refspecs, +force, -C, other readers.
    "git push origin feature:main", "git push origin +main", "git push origin +feature:main",
    "git push --force-with-lease=main origin x", "git -C . push origin main", "grep . .env.local", "sed -n 1p .env",
    // Quotes and shell wrappers (PR #5 review).
    'git push origin "main"', "git push origin 'main'", 'bash -c "git push origin main"', "sh -c 'git push --force origin x'"])(
    "blocks: %s",
    (command) => expect(run(command)).toBe(2),
  );

  // Known gap, kept on purpose: `git push origin HEAD` while on main is allowed. Branch protection is the real stop.
  it.each(["git push -u origin claude/fix", "git push origin maintenance", "cat .env.example", "npm test", "cp .env.example .env.local", "git push origin HEAD"])("allows: %s", (command) => {
    expect(run(command)).toBe(0);
  });

  it("blocks a push whose refspec lands on main (an agent got feature:main through)", () => {
    expect(run("git push origin feature:main")).toBe(2);
  });

  it("still runs when the repo path has a space (it used to exit 0 without checking)", () => {
    const dir = mkdtempSync(join(tmpdir(), "sp ace-"));
    mkdirSync(join(dir, "hooks"));
    copyFileSync(".claude/hooks/guard-command.mjs", join(dir, "hooks/guard-command.mjs"));
    const result = spawnSync("node", [join(dir, "hooks/guard-command.mjs")], {
      input: JSON.stringify({ tool_input: { command: "git push origin main" } }),
      encoding: "utf8",
    });
    expect(result.status).toBe(2);
  });
});
