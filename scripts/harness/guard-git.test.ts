/** The PreToolUse guard blocks the commands an agent must never run, even inside a chain. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const run = (command: string) =>
  spawnSync(".claude/hooks/guard-git.sh", { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" }).status;

describe("guard-git.sh", () => {
  it.each(["git push origin main", "cd app && git push origin main", "git push origin HEAD:main", "git push --force origin x", "git push -f origin x", "npx supabase db push", "supabase link --project-ref x", "cat .env.local",
    // Bypasses found in review (docs/reviews/pr-3-harness-review.md): refspecs, +force, -C, other readers.
    "git push origin feature:main", "git push origin +main", "git push origin +feature:main",
    "git push --force-with-lease=main origin x", "git -C . push origin main", "grep . .env.local", "sed -n 1p .env"])(
    "blocks: %s",
    (command) => expect(run(command)).toBe(2),
  );

  it.each(["git push -u origin claude/fix", "git push origin maintenance", "cat .env.example", "npm test", "cp .env.example .env.local", "git push origin HEAD"])("allows: %s", (command) => {
    expect(run(command)).toBe(0);
  });
});
