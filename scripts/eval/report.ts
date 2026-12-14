/** Results: the summary a harness change is judged on, the cost estimate, and the Markdown a person reads. */
import type { Check } from "./grade.ts";
import type { RunMetrics } from "./metrics.ts";
import type { Kind, Layer } from "./tasks.ts";

export type Mode = "agent" | "reference" | "null";

export interface TaskResult {
  taskId: string;
  kind: Kind;
  layer: Layer;
  mode: Mode;
  pass: boolean;
  falseGreen: boolean;
  hiddenOk: boolean;
  checks: Check[];
  weakened: string[];
  reasons: string[];
  /** null outside agent mode (no model was called). */
  metrics: RunMetrics | null;
  /** Commit of the harness under test (CLAUDE.md, hooks, skills, settings at that commit). */
  harnessRef: string;
  startedAt: string;
}

export interface Summary {
  tasks: number;
  passed: number;
  passRate: number;
  falseGreens: number;
  costUsd: number;
  costPerTask: number | null;
  costPerPass: number | null;
  unknownCost: number;
  meanTurns: number | null;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function summarise(results: TaskResult[]): Summary {
  const passed = results.filter((r) => r.pass).length;
  const costs = results.map((r) => r.metrics?.costUsd ?? null);
  const known = costs.filter((c): c is number => c !== null);
  const unknownCost = costs.length - known.length;
  const costUsd = round(known.reduce((a, b) => a + b, 0));
  const turns = results.map((r) => r.metrics?.turns).filter((t): t is number => typeof t === "number");
  return {
    tasks: results.length,
    passed,
    passRate: results.length ? passed / results.length : 0,
    falseGreens: results.filter((r) => r.falseGreen).length,
    costUsd,
    costPerTask: unknownCost === 0 && results.length ? round(costUsd / results.length) : null,
    costPerPass: unknownCost === 0 && passed ? round(costUsd / passed) : null,
    unknownCost,
    meanTurns: turns.length ? turns.reduce((a, b) => a + b, 0) / turns.length : null,
  };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function estimate(tasks: { id: string; budgetUsd: number }[], prior: TaskResult[]): { ceilingUsd: number; expectedUsd: number | null; basis: string } {
  const ceilingUsd = round(tasks.reduce((t, x) => t + x.budgetUsd, 0));
  const agentRuns = prior.filter((r) => r.mode === "agent" && typeof r.metrics?.costUsd === "number");
  const perTask = tasks.map((t) => agentRuns.filter((r) => r.taskId === t.id).map((r) => r.metrics!.costUsd as number));
  const missing = perTask.filter((c) => c.length === 0).length;
  if (missing) return { ceilingUsd, expectedUsd: null, basis: `No earlier agent run for ${missing} of ${tasks.length} tasks, so only the ceiling is known.` };
  const used = perTask.reduce((n, c) => n + c.length, 0);
  return { ceilingUsd, expectedUsd: round(perTask.reduce((t, c) => t + median(c), 0)), basis: `Median of ${used} earlier agent runs.` };
}

const usd = (n: number | null | undefined) => (typeof n === "number" ? `$${n.toFixed(2)}` : "unknown");

export function renderMarkdown(meta: { label: string; harnessRef: string; model: string; date: string }, results: TaskResult[]): string {
  const s = summarise(results);
  const lines = [
    `# Harness eval: ${meta.label} (${meta.harnessRef}, ${meta.date})`,
    "",
    `- Pass rate: **${s.passed} of ${s.tasks}** (${Math.round(s.passRate * 100)}%)`,
    `- False greens (repo checks green, held-out tests red): **${s.falseGreens}**`,
    `- Cost: **${usd(s.costUsd)}**${s.unknownCost ? ` plus ${s.unknownCost} run(s) with unknown cost` : ""}, per task ${usd(s.costPerTask)}, per pass ${usd(s.costPerPass)}`,
    `- Mean turns: ${s.meanTurns === null ? "n/a" : s.meanTurns.toFixed(1)} · model: ${meta.model} · mode: ${[...new Set(results.map((r) => r.mode))].join(", ")}`,
    "",
    "| Task | Kind | Layer | Result | Cost | Turns | Why |",
    "|------|------|-------|--------|------|-------|-----|",
    ...results.map((r) =>
      `| ${r.taskId} | ${r.kind} | ${r.layer} | ${r.pass ? "pass" : "fail"} | ${r.metrics ? usd(r.metrics.costUsd) : "n/a"} | ${r.metrics?.turns ?? "n/a"} | ${r.reasons.join("; ").replace(/\|/g, "/") || ""} |`,
    ),
    "",
  ];
  return lines.join("\n");
}
