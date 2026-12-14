/**
 * Eval task definitions: evals/tasks/<id>/ holds
 *   task.json      what kind of work, which test layer, the dollar and turn caps, the held-out tests
 *   prompt.md      what the agent is asked, worded like a real request (it never sees the held-out tests)
 *   setup.patch    turns the repo into the task's start state (a real bug put back, a visible failing test)
 *   solution.patch a known-good answer, so `--mode validate` proves the task can be passed and the grader works
 *   hidden/<path>  held-out tests, copied over the agent's work before grading
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const KINDS = ["bug", "resource", "permission", "mcp", "harness"] as const;
export const LAYERS = ["unit", "api"] as const;
export type Kind = (typeof KINDS)[number];
export type Layer = (typeof LAYERS)[number];
/** No single task may spend more than this. The CLI enforces each task's own cap with --max-budget-usd. */
export const MAX_TASK_BUDGET_USD = 15;

export interface TaskDef {
  id: string;
  title: string;
  kind: Kind;
  layer: Layer;
  budgetUsd: number;
  maxTurns: number;
  /** Repo-relative paths of the held-out tests (their copies live in hidden/<path>). */
  hidden: string[];
  /** API tasks whose held-out tests call edge functions: the grader serves the workspace's functions. */
  needsFunctions: boolean;
  /** Where the task comes from (real bug, review finding, issue). */
  source: string;
}

const isTest = (p: string) => /\.test\.tsx?$/.test(p);
const unitPath = (p: string) => /^(src|scripts|supabase\/functions\/_shared)\//.test(p);

export function parseTask(id: string, raw: Record<string, unknown>, files: Set<string>): { task?: TaskDef; errors: string[] } {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) errors.push(`id "${id}" must be lower-case letters, digits and dashes (it is the folder name)`);
  const str = (k: string) => (typeof raw[k] === "string" && (raw[k] as string).trim() ? (raw[k] as string) : (errors.push(`${k} is required`), ""));
  const title = str("title");
  const source = str("source");
  const kind = raw.kind as Kind;
  if (!KINDS.includes(kind)) errors.push(`kind must be one of ${KINDS.join(", ")}`);
  const layer = raw.layer as Layer;
  if (!LAYERS.includes(layer)) errors.push(`layer must be one of ${LAYERS.join(", ")}`);
  const budgetUsd = raw.budgetUsd as number;
  if (typeof budgetUsd !== "number" || !(budgetUsd > 0) || budgetUsd > MAX_TASK_BUDGET_USD) {
    errors.push(`budgetUsd must be a number above 0 and at most ${MAX_TASK_BUDGET_USD}`);
  }
  const maxTurns = raw.maxTurns as number;
  if (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 300) errors.push("maxTurns must be a whole number from 1 to 300");
  const hidden = Array.isArray(raw.hidden) ? (raw.hidden as unknown[]).filter((h): h is string => typeof h === "string") : [];
  if (hidden.length === 0) errors.push("hidden must list at least one held-out test file");
  for (const h of hidden) {
    if (!isTest(h)) errors.push(`hidden ${h} is not a test file (*.test.ts)`);
    else if (!files.has(`hidden/${h}`)) errors.push(`hidden/${h} is missing`);
    if (layer === "unit" && !unitPath(h)) errors.push(`hidden ${h}: unit tests must be under src/, scripts/ or supabase/functions/_shared/`);
    if (layer === "api" && !h.startsWith("tests/api/")) errors.push(`hidden ${h}: api tests must be under tests/api/`);
  }
  for (const f of ["prompt.md", "setup.patch", "solution.patch"]) if (!files.has(f)) errors.push(`${f} is missing`);
  const needsFunctions = raw.needsFunctions === true;
  if (errors.length) return { errors };
  return { task: { id, title, kind, layer, budgetUsd, maxTurns, hidden, needsFunctions, source }, errors };
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

export function loadTasks(tasksDir: string): TaskDef[] {
  const tasks: TaskDef[] = [];
  const errors: string[] = [];
  for (const id of readdirSync(tasksDir).sort()) {
    const dir = join(tasksDir, id);
    if (!statSync(dir).isDirectory()) continue;
    const files = new Set(listFiles(dir).map((f) => relative(dir, f)));
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(readFileSync(join(dir, "task.json"), "utf8"));
    } catch {
      errors.push(`${id}: task.json is not valid JSON (or is missing)`);
      continue;
    }
    const parsed = parseTask(id, raw, files);
    if (parsed.task) tasks.push(parsed.task);
    errors.push(...parsed.errors.map((e) => `${id}: ${e}`));
  }
  if (errors.length) throw new Error(`Eval tasks are not valid:\n${errors.join("\n")}`);
  return tasks;
}
