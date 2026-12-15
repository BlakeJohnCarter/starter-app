/** Options, credentials and the headless command for `npm run eval`. Pure, so it is unit-tested. */
import type { Layer } from "./tasks.ts";

export type EvalMode = "agent" | "reference" | "null" | "validate";
export interface EvalArgs {
  mode: EvalMode;
  tasks: string[] | null;
  layer: Layer | null;
  label: string | null;
  model: string | null;
  dryRun: boolean;
  useLogin: boolean;
  /** validate only: held-out tests and typecheck, not every repo check (CI uses this). */
  quick: boolean;
  /** Commit whose harness (CLAUDE.md, hooks, skills, settings) and code the agent works on. */
  ref: string;
}

export function parseEvalArgs(argv: string[]): EvalArgs {
  const args: EvalArgs = { mode: "agent", tasks: null, layer: null, label: null, model: null, dryRun: false, useLogin: false, quick: false, ref: "HEAD" };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${flag} needs a value`);
      return v;
    };
    if (flag === "--mode") {
      const v = value();
      if (!["agent", "reference", "null", "validate"].includes(v)) throw new Error("--mode must be agent, reference, null or validate");
      args.mode = v as EvalMode;
    } else if (flag === "--layer") {
      const v = value();
      if (v !== "unit" && v !== "api") throw new Error("--layer must be unit or api");
      args.layer = v;
    } else if (flag === "--tasks") args.tasks = value().split(",").filter(Boolean);
    else if (flag === "--label") args.label = value();
    else if (flag === "--model") args.model = value();
    else if (flag === "--ref") args.ref = value();
    else if (flag === "--dry-run") args.dryRun = true;
    else if (flag === "--use-login") args.useLogin = true;
    else if (flag === "--quick") args.quick = true;
    else throw new Error(`Unknown option ${flag}. See evals/README.md.`);
  }
  return args;
}

export function skipReason(mode: EvalMode, env: Record<string, string | undefined>, useLogin: boolean): string | null {
  if (mode !== "agent") return null;
  if (env.ANTHROPIC_API_KEY || env.CLAUDE_CODE_OAUTH_TOKEN || useLogin) return null;
  return "Skipped: an agent run calls the model and costs money. Set ANTHROPIC_API_KEY (or CLAUDE_CODE_OAUTH_TOKEN), or pass --use-login to use the claude CLI's own sign-in. `--mode validate` needs neither.";
}

const STRIPPED = ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_PERSONAL_ACCESS_TOKEN"];

/** The agent under test gets no GitHub token, doesn't start its own stack (the runner prepares it), and git never prompts. */
export function agentEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined && !STRIPPED.includes(k)) out[k] = v;
  return { ...out, AGENT_SETUP: "0", GIT_TERMINAL_PROMPT: "0" };
}

/** Beyond the repo's own allow list: what any task needs, with no one there to answer a prompt. */
const ALLOWED = ["Bash(git add:*)", "Bash(git commit:*)", "Bash(git checkout:*)", "Bash(git switch:*)", "Bash(git show:*)", "Bash(ls:*)", "Bash(grep:*)", "Bash(rg:*)", "Bash(find:*)", "Bash(cat:*)", "Bash(head:*)", "Bash(tail:*)", "Bash(wc:*)", "Bash(mkdir:*)", "Bash(npx supabase db reset:*)"];
/** The workspace has no remote, but the agent must not reach GitHub or the web either. */
const DISALLOWED = ["Bash(git push:*)", "Bash(git remote:*)", "Bash(gh:*)", "Bash(curl:*)", "Bash(wget:*)", "WebFetch", "WebSearch"];

export function claudeArgs(task: { budgetUsd: number; maxTurns: number }, prompt: string, model: string | null): string[] {
  return [
    "-p", prompt,
    // stream-json keeps the whole transcript (saved under logs/eval/); the last line is the result with cost.
    "--output-format", "stream-json", "--verbose",
    "--max-turns", String(task.maxTurns),
    "--max-budget-usd", String(task.budgetUsd),
    "--setting-sources", "project",
    "--no-session-persistence",
    "--permission-mode", "acceptEdits",
    "--allowedTools", ALLOWED.join(","),
    "--disallowedTools", DISALLOWED.join(","),
    ...(model ? ["--model", model] : []),
  ];
}
