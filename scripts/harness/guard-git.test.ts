/** The PreToolUse guard blocks the commands an agent must never run, even inside a chain. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const run = (command: string) =>
  spawnSync(".claude/hooks/guard-git.sh", { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" }).status;

describe("guard-git.sh", () => {
  it.each(["git push origin main", "cd app && git push origin main", "git push origin HEAD:main", "git push --force origin x", "git push -f origin x", "npx supabase db push", "supabase link --project-ref x", "cat .env.local"])(
    "blocks: %s",
    (command) => expect(run(command)).toBe(2),
  );

  it.each(["git push -u origin claude/fix", "git push origin maintenance", "cat .env.example", "npm test"])("allows: %s", (command) => {
    expect(run(command)).toBe(0);
  });
});
