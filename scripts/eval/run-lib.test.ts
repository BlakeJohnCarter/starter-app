import { describe, expect, it } from "vitest";
import { agentEnv, claudeArgs, parseEvalArgs, skipReason } from "./run-lib.ts";

describe("parseEvalArgs", () => {
  it("defaults to an agent run over every task", () => {
    expect(parseEvalArgs([])).toEqual({ mode: "agent", tasks: null, layer: null, label: null, model: null, dryRun: false, useLogin: false, quick: false, ref: "HEAD" });
  });

  it("reads mode, task list, layer, label, model, ref and flags", () => {
    expect(parseEvalArgs(["--mode", "validate", "--tasks", "a,b", "--layer", "api", "--label", "x", "--model", "m", "--ref", "main", "--dry-run", "--use-login", "--quick"])).toEqual({
      mode: "validate", tasks: ["a", "b"], layer: "api", label: "x", model: "m", dryRun: true, useLogin: true, quick: true, ref: "main",
    });
  });

  it("refuses an unknown flag or value instead of running the wrong thing", () => {
    expect(() => parseEvalArgs(["--mdoe", "agent"])).toThrow(/Unknown option --mdoe/);
    expect(() => parseEvalArgs(["--mode", "fast"])).toThrow(/--mode/);
    expect(() => parseEvalArgs(["--layer", "db"])).toThrow(/--layer/);
  });
});

describe("skipReason: an agent run without credentials skips cleanly", () => {
  it("skips an agent run with no API key, OAuth token or --use-login", () => {
    expect(skipReason("agent", {}, false)).toMatch(/ANTHROPIC_API_KEY/);
  });

  it("runs with a key, a token, or the CLI's own login when asked", () => {
    expect(skipReason("agent", { ANTHROPIC_API_KEY: "k" }, false)).toBeNull();
    expect(skipReason("agent", { CLAUDE_CODE_OAUTH_TOKEN: "t" }, false)).toBeNull();
    expect(skipReason("agent", {}, true)).toBeNull();
  });

  it("never needs credentials to check the tasks themselves", () => {
    expect(skipReason("validate", {}, false)).toBeNull();
    expect(skipReason("reference", {}, false)).toBeNull();
  });
});

describe("agentEnv: what the agent under test can reach", () => {
  it("drops GitHub tokens, stops the session-start stack setup and git prompts, keeps the rest", () => {
    const env = agentEnv({ PATH: "/bin", ANTHROPIC_API_KEY: "k", GH_TOKEN: "x", GITHUB_TOKEN: "y", GH_ENTERPRISE_TOKEN: "z" });
    expect(env).toEqual({ PATH: "/bin", ANTHROPIC_API_KEY: "k", AGENT_SETUP: "0", GIT_TERMINAL_PROMPT: "0" });
  });
});

describe("claudeArgs: the headless command", () => {
  it("caps turns and dollars, loads only the repo's own settings, and blocks pushes and the network", () => {
    const args = claudeArgs({ budgetUsd: 2, maxTurns: 40 }, "Fix it", null);
    expect(args.slice(0, 3)).toEqual(["-p", "Fix it", "--output-format"]);
    expect(args.slice(3, 5)).toEqual(["stream-json", "--verbose"]);
    expect(args).toEqual(expect.arrayContaining(["--max-turns", "40", "--max-budget-usd", "2", "--setting-sources", "project", "--no-session-persistence", "--permission-mode", "acceptEdits"]));
    const disallowed = args[args.indexOf("--disallowedTools") + 1];
    for (const tool of ["Bash(git push:*)", "Bash(git remote:*)", "Bash(gh:*)", "Bash(curl:*)", "WebFetch", "WebSearch"]) expect(disallowed).toContain(tool);
    expect(args).not.toContain("--model");
    expect(args).not.toContain("--dangerously-skip-permissions");
  });

  it("passes a model only when one is asked for", () => {
    expect(claudeArgs({ budgetUsd: 2, maxTurns: 40 }, "x", "some-model")).toEqual(expect.arrayContaining(["--model", "some-model"]));
  });
});

describe("claudeArgs: tools the repo's allow list leaves out but every task needs", () => {
  it("lets the agent commit and read files without a prompt nobody is there to answer", () => {
    const args = claudeArgs({ budgetUsd: 2, maxTurns: 40 }, "x", null);
    const allowed = args[args.indexOf("--allowedTools") + 1];
    for (const tool of ["Bash(git add:*)", "Bash(git commit:*)", "Bash(ls:*)", "Bash(grep:*)"]) expect(allowed).toContain(tool);
  });
});
