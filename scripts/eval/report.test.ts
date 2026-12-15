import { describe, expect, it } from "vitest";
import type { RunMetrics } from "./metrics.ts";
import { estimate, renderMarkdown, summarise, type TaskResult } from "./report.ts";

const metrics = (costUsd: number | null, turns: number | null = 10): RunMetrics => ({
  outcome: costUsd === null ? "no_result" : "finished",
  costUsd, turns, durationMs: 60000, inputTokens: 10, outputTokens: 2000, cacheReadTokens: 300000, cacheWriteTokens: 20000,
  models: ["m"], permissionDenials: 0,
});
const result = (taskId: string, pass: boolean, costUsd: number | null, extra: Partial<TaskResult> = {}): TaskResult => ({
  taskId, kind: "bug", layer: "unit", mode: "agent", pass, falseGreen: false, hiddenOk: pass, checks: [], weakened: [],
  reasons: pass ? [] : ["held-out tests fail"], metrics: metrics(costUsd), harnessRef: "abc1234", startedAt: "2026-12-14T00:00:00Z", ...extra,
});

describe("summarise: the numbers a harness change is judged on", () => {
  it("gives pass rate, false greens, total cost, cost per task and cost per pass", () => {
    const s = summarise([result("a", true, 1), result("b", false, 3, { falseGreen: true }), result("c", true, 2)]);
    expect(s).toEqual({ tasks: 3, passed: 2, passRate: 2 / 3, falseGreens: 1, costUsd: 6, costPerTask: 2, costPerPass: 3, unknownCost: 0, meanTurns: 10 });
  });

  it("never counts an unknown cost as free", () => {
    const s = summarise([result("a", true, 1), result("b", false, null)]);
    expect(s.unknownCost).toBe(1);
    expect(s.costUsd).toBe(1);
    expect(s.costPerTask).toBeNull();
  });

  it("has no cost per pass when nothing passed", () => {
    expect(summarise([result("a", false, 1)]).costPerPass).toBeNull();
  });
});

describe("estimate: what a run will cost before it starts", () => {
  const tasks = [{ id: "a", budgetUsd: 2 }, { id: "b", budgetUsd: 5 }];

  it("always gives the ceiling: the sum of the per-task caps the CLI enforces", () => {
    expect(estimate(tasks, [])).toEqual({ ceilingUsd: 7, expectedUsd: null, basis: "No earlier agent run for 2 of 2 tasks, so only the ceiling is known." });
  });

  it("expects the median of earlier agent runs per task once every task has one", () => {
    const prior = [result("a", true, 1), result("a", true, 3), result("a", true, 2), result("b", false, 4), result("b", true, 0.5, { mode: "reference" })];
    expect(estimate(tasks, prior)).toEqual({ ceilingUsd: 7, expectedUsd: 6, basis: "Median of 4 earlier agent runs." });
  });
});

describe("renderMarkdown: the results file a person reads", () => {
  it("leads with pass rate and cost, then one row per task", () => {
    const md = renderMarkdown({ label: "baseline", harnessRef: "abc1234", model: "default", date: "2026-12-14" }, [result("a", true, 1.5), result("b", false, 2)]);
    expect(md.split("\n")[0]).toBe("# Harness eval: baseline (abc1234, 2026-12-14)");
    expect(md).toMatch(/Pass rate: \*\*1 of 2\*\* \(50%\)/);
    expect(md).toMatch(/Cost: \*\*\$3\.50\*\*/);
    expect(md).toMatch(/\| b \| bug \| unit \| fail \| \$2\.00 \| 10 \| held-out tests fail \|/);
  });
});
