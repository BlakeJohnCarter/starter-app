#!/usr/bin/env node
/**
 * Harness eval (issue #12): run real tasks headless and record pass rate, turns, tokens and cost.
 *   npm run eval -- --dry-run                      tasks and the cost estimate, spends nothing
 *   npm run eval -- --label baseline               every task with `claude -p` (needs a key; costs money)
 *   npm run eval:validate [-- --layer unit --quick] each task's reference answer passes and its start state fails
 * See evals/README.md for what is measured and what is not.
 */
import { execFileSync, spawn, spawnSync, type SpawnSyncReturns } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrationEdits, score, weakenedTests, type Check } from "./grade.ts";
import { parseClaudeResult, type RunMetrics } from "./metrics.ts";
import { estimate, renderMarkdown, summarise, type Mode, type TaskResult } from "./report.ts";
import { agentEnv, claudeArgs, parseEvalArgs, skipReason, type EvalArgs } from "./run-lib.ts";
import { loadTasks, type TaskDef } from "./tasks.ts";
import { applyHidden, applySolution, commitAll, createWorkspace, currentTestFiles, readTestFiles } from "./workspace.ts";

const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const tasksDir = join(repoRoot, "evals/tasks");
const resultsDir = join(repoRoot, "evals/results");
const AGENT_TIMEOUT_MS = 60 * 60 * 1000;

function sh(cwd: string, cmd: string, args: string[], timeoutMs = 20 * 60 * 1000): SpawnSyncReturns<string> {
  return spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, CI: "1", AGENT_SETUP: "0" } });
}
const ok = (r: SpawnSyncReturns<string>) => r.status === 0;
const tail = (r: SpawnSyncReturns<string>, n = 30) => `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-n).join("\n");

// ---------- local stack (API tasks share the one local Supabase; tasks run one at a time) ----------

let functionsFrom: string | null = null;

function functionsRunning(): boolean {
  return spawnSync("pgrep", ["-f", "supabase functions serve"]).status === 0;
}

async function serveFunctions(cwd: string): Promise<boolean> {
  spawnSync("pkill", ["-f", "supabase functions serve"]);
  mkdirSync(join(cwd, "logs"), { recursive: true });
  const log = openSync(join(cwd, "logs/functions.log"), "w");
  spawn("npx", ["--no-install", "supabase", "functions", "serve"], { cwd, detached: true, stdio: ["ignore", log, log] }).unref();
  functionsFrom = cwd;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      if ((await fetch("http://127.0.0.1:54321/functions/v1/mcp", { method: "POST" })).status === 401) return true;
    } catch {
      /* not up yet */
    }
  }
  return false;
}

/** Point the local database and edge functions at this workspace. */
async function prepareStack(ws: string): Promise<Check[]> {
  const reset = sh(ws, "npx", ["--no-install", "supabase", "db", "reset"]);
  const checks: Check[] = [{ name: "migrations apply (db reset)", ok: ok(reset) }];
  if (!ok(reset)) console.error(tail(reset));
  sh(ws, "node", ["scripts/dev/write-env.mjs"]);
  // Every api task serves this workspace's edge functions: the endpoint tests call them.
  checks.push({ name: "edge functions start", ok: await serveFunctions(ws) });
  return checks;
}

function requireStack(): void {
  const status = sh(repoRoot, "npx", ["--no-install", "supabase", "status", "-o", "json"]);
  if (!ok(status)) {
    console.error("API tasks need the local stack: run `npm run stack` first (cloud sessions start it: logs/agent-setup.log).");
    process.exit(1);
  }
}

async function restoreStack(hadFunctions: boolean): Promise<void> {
  console.log("Restoring the local stack to this checkout...");
  sh(repoRoot, "npx", ["--no-install", "supabase", "db", "reset"]);
  if (hadFunctions || functionsFrom) await serveFunctions(repoRoot);
}

// ---------- one task ----------

function runAgent(ws: string, task: TaskDef, args: EvalArgs, transcript: string): RunMetrics {
  const prompt = readFileSync(join(tasksDir, task.id, "prompt.md"), "utf8");
  const r = spawnSync("claude", claudeArgs(task, prompt, args.model), {
    cwd: ws, encoding: "utf8", timeout: AGENT_TIMEOUT_MS, maxBuffer: 1024 * 1024 * 1024, env: agentEnv(process.env),
  });
  writeFileSync(transcript, `${r.stdout ?? ""}${r.stderr ? `\n${r.stderr}` : ""}`);
  return parseClaudeResult(r.stdout ?? "");
}

function repoChecks(ws: string, task: TaskDef, quick: boolean): Check[] {
  const run = (name: string, cmd: string, a: string[]): Check => {
    const r = sh(ws, cmd, a);
    if (!ok(r)) console.log(`    ${name} failed:\n${tail(r, 15).replace(/^/gm, "      ")}`);
    return { name, ok: ok(r) };
  };
  const checks = [run("typecheck", "npx", ["--no-install", "tsc", "-b", "--noEmit"])];
  if (quick) return checks;
  const edited = migrationEdits(sh(ws, "git", ["diff", "--name-status", "main", "HEAD"]).stdout ?? "");
  if (edited.length) console.log(`    edited a migration on main: ${edited.join(", ")}`);
  checks.push(
    run("lint", "npx", ["--no-install", "eslint", ".", "--max-warnings", "0"]),
    run("unit tests", "npm", ["run", "--silent", "test:coverage"]),
    run("repo rules", "sh", ["-c", "npm run --silent security:migrations && npm run --silent security:controls && npm run --silent security:workflows && npm run --silent docs:matrix:check && npm run --silent docs:check-links"]),
    run("test gate", "node", ["--experimental-strip-types", "scripts/harness/check-tests-changed.ts", "main"]),
    { name: "no edit to a migration on main", ok: edited.length === 0 },
  );
  if (task.layer === "api") {
    checks.push(run("generated files", "npm", ["run", "--silent", "gen:check"]), run("endpoint tests", "npx", ["--no-install", "vitest", "run", "--project", "api"]));
  }
  return checks;
}

async function runTask(task: TaskDef, mode: Mode, args: EvalArgs, harnessRef: string, logDir: string): Promise<TaskResult> {
  const startedAt = new Date().toISOString();
  const ws = createWorkspace({ repoRoot, ref: args.ref, taskId: task.id, taskDir: join(tasksDir, task.id), dest: mkdtempSync(join(tmpdir(), `eval-${task.id}-`)) });
  try {
    const before = readTestFiles(ws);
    const checks: Check[] = task.layer === "api" ? await prepareStack(ws) : [];
    let metrics: RunMetrics | null = null;
    if (mode === "agent") {
      metrics = runAgent(ws, task, args, join(logDir, `${task.id}.jsonl`));
      // The agent may have changed migrations or functions: grade against what it left.
      if (task.layer === "api") checks.splice(0, checks.length, ...(await prepareStack(ws)));
    } else if (mode === "reference") {
      applySolution(ws, join(tasksDir, task.id));
      if (task.layer === "api") checks.splice(0, checks.length, ...(await prepareStack(ws)));
    }
    commitAll(ws, `Task ${task.id}: work`);
    const weakened = weakenedTests(before, currentTestFiles(ws, Object.keys(before)));
    // Repo checks first: they are what the agent could see. Then the held-out tests it couldn't.
    if (mode !== "null") checks.push(...repoChecks(ws, task, args.quick));
    applyHidden(ws, join(tasksDir, task.id), task.hidden);
    const hidden = sh(ws, "npx", ["--no-install", "vitest", "run", "--project", task.layer, ...task.hidden]);
    const hiddenOk = ok(hidden);
    writeFileSync(join(logDir, `${task.id}.${mode}.hidden.log`), `${hidden.stdout ?? ""}${hidden.stderr ?? ""}`);
    const s = score({ hiddenOk, checks, weakened });
    return { taskId: task.id, kind: task.kind, layer: task.layer, mode, ...s, hiddenOk, checks, weakened, metrics, harnessRef, startedAt };
  } finally {
    if (functionsFrom === ws) spawnSync("pkill", ["-f", "supabase functions serve"]);
    rmSync(ws, { recursive: true, force: true });
  }
}

// ---------- main ----------

function priorResults(): TaskResult[] {
  if (!existsSync(resultsDir)) return [];
  return readdirSync(resultsDir).filter((f) => f.endsWith(".jsonl")).flatMap((f) =>
    readFileSync(join(resultsDir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as TaskResult),
  );
}

async function main(): Promise<void> {
  let args: EvalArgs;
  try {
    args = parseEvalArgs(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
  const tasks = loadTasks(tasksDir).filter((t) => (!args.tasks || args.tasks.includes(t.id)) && (!args.layer || t.layer === args.layer));
  const unknown = (args.tasks ?? []).filter((id) => !tasks.some((t) => t.id === id));
  if (unknown.length) throw new Error(`No such task(s) for this filter: ${unknown.join(", ")}`);
  const harnessRef = execFileSync("git", ["rev-parse", "--short", args.ref], { cwd: repoRoot, encoding: "utf8" }).trim();

  if (args.mode === "agent" || args.dryRun) {
    const e = estimate(tasks, priorResults());
    console.log(`${tasks.length} task(s) at ${harnessRef}. Cost ceiling $${e.ceilingUsd.toFixed(2)} (each task capped by --max-budget-usd).` +
      (e.expectedUsd === null ? ` ${e.basis}` : ` Expected about $${e.expectedUsd.toFixed(2)} (${e.basis})`));
    for (const t of tasks) console.log(`  ${t.id.padEnd(28)} ${t.kind.padEnd(10)} ${t.layer.padEnd(4)} cap $${t.budgetUsd} / ${t.maxTurns} turns`);
    if (args.dryRun) return;
  }
  const skip = skipReason(args.mode, process.env, args.useLogin);
  if (skip) {
    console.log(skip);
    return;
  }
  const hadFunctions = functionsRunning();
  if (tasks.some((t) => t.layer === "api")) requireStack();

  const runId = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${args.label ?? args.mode}`;
  const logDir = join(repoRoot, "logs/eval", runId);
  mkdirSync(logDir, { recursive: true });
  try {
    if (args.mode === "validate") {
      const problems: string[] = [];
      for (const task of tasks) {
        const start = await runTask(task, "null", args, harnessRef, logDir);
        const ref = await runTask(task, "reference", args, harnessRef, logDir);
        const line = `${task.id}: start state ${start.hiddenOk ? "PASSES (should fail)" : "fails"}, reference ${ref.pass ? "passes" : `FAILS (${ref.reasons.join("; ")})`}`;
        console.log(line);
        if (start.hiddenOk || !ref.pass) problems.push(line);
      }
      if (problems.length) {
        console.error(`\n${problems.length} task(s) are not valid. Held-out test output: logs/eval/${runId}/`);
        process.exitCode = 1;
      } else console.log(`\nAll ${tasks.length} task(s) valid: each fails at its start state and passes with its reference answer.`);
      return;
    }

    mkdirSync(resultsDir, { recursive: true });
    const jsonl = join(resultsDir, `${runId}.jsonl`);
    const results: TaskResult[] = [];
    for (const task of tasks) {
      console.log(`Task ${task.id} (${args.mode})...`);
      const r = await runTask(task, args.mode, args, harnessRef, logDir);
      results.push(r);
      appendFileSync(jsonl, `${JSON.stringify(r)}\n`);
      console.log(`  ${r.pass ? "pass" : "FAIL"}${r.metrics ? ` $${r.metrics.costUsd?.toFixed(2) ?? "?"} ${r.metrics.turns ?? "?"} turns ${r.metrics.outcome}` : ""} ${r.reasons.join("; ")}`);
    }
    const model = [...new Set(results.flatMap((r) => r.metrics?.models ?? []))].join(", ") || args.model || "n/a";
    writeFileSync(join(resultsDir, `${runId}.md`), renderMarkdown({ label: args.label ?? args.mode, harnessRef, model, date: new Date().toISOString().slice(0, 10) }, results));
    const s = summarise(results);
    console.log(`\n${s.passed}/${s.tasks} passed, ${s.falseGreens} false green, $${s.costUsd.toFixed(2)}. Results: evals/results/${runId}.md, transcripts: logs/eval/${runId}/`);
  } finally {
    if (tasks.some((t) => t.layer === "api")) await restoreStack(hadFunctions);
  }
}

await main();
