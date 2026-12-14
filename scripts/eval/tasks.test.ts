import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadTasks, parseTask } from "./tasks.ts";

const valid = {
  title: "Guard lets a refspec push to main through",
  kind: "bug",
  layer: "unit",
  budgetUsd: 2,
  maxTurns: 40,
  hidden: ["scripts/harness/guard-git.test.ts"],
  source: "PR #5 review, docs/reviews/pr-3-harness-review.md finding 1",
};
const files = ["task.json", "prompt.md", "setup.patch", "solution.patch", "hidden/scripts/harness/guard-git.test.ts"];

describe("parseTask: one task definition from evals/tasks/<id>/", () => {
  it("accepts a complete task", () => {
    const { task, errors } = parseTask("guard-refspec", valid, new Set(files));
    expect(errors).toEqual([]);
    expect(task).toMatchObject({ id: "guard-refspec", kind: "bug", layer: "unit", budgetUsd: 2 });
    expect(task).not.toHaveProperty("needsFunctions");
  });

  it("names every problem at once, so a task author fixes them in one pass", () => {
    const { errors } = parseTask("Bad Id", { ...valid, kind: "chore", layer: "db", budgetUsd: 0, hidden: [] }, new Set(["task.json"]));
    expect(errors.join("\n")).toMatch(/id/);
    expect(errors.join("\n")).toMatch(/kind/);
    expect(errors.join("\n")).toMatch(/layer/);
    expect(errors.join("\n")).toMatch(/budgetUsd/);
    expect(errors.join("\n")).toMatch(/hidden/);
    expect(errors.join("\n")).toMatch(/prompt\.md/);
    expect(errors.join("\n")).toMatch(/solution\.patch/);
  });

  it("refuses a hidden test that is not a test file, or whose copy is missing", () => {
    const { errors } = parseTask("x", { ...valid, hidden: ["src/app.ts", "tests/api/y.test.ts"] }, new Set(files));
    expect(errors.join("\n")).toMatch(/src\/app\.ts.*not a test file/);
    expect(errors.join("\n")).toMatch(/hidden\/tests\/api\/y\.test\.ts.*missing/);
  });

  it("refuses a budget above the per-task ceiling, so one task can't spend the whole run", () => {
    expect(parseTask("x", { ...valid, budgetUsd: 50 }, new Set(files)).errors.join()).toMatch(/budgetUsd/);
  });

  it("puts unit hidden tests only where the unit project finds them, and api ones under tests/api", () => {
    const unitInApi = parseTask("x", { ...valid, hidden: ["tests/api/a.test.ts"] }, new Set([...files, "hidden/tests/api/a.test.ts"]));
    expect(unitInApi.errors.join()).toMatch(/unit/);
    const apiInUnit = parseTask("x", { ...valid, layer: "api" }, new Set(files));
    expect(apiInUnit.errors.join()).toMatch(/tests\/api/);
  });
});

describe("loadTasks: the whole catalog", () => {
  it("reads every task folder and fails with all errors from all tasks", () => {
    const dir = mkdtempSync(join(tmpdir(), "eval-tasks-"));
    const good = join(dir, "good");
    mkdirSync(join(good, "hidden/scripts/harness"), { recursive: true });
    writeFileSync(join(good, "task.json"), JSON.stringify(valid));
    for (const f of ["prompt.md", "setup.patch", "solution.patch", "hidden/scripts/harness/guard-git.test.ts"]) writeFileSync(join(good, f), "x");
    expect(loadTasks(dir).map((t) => t.id)).toEqual(["good"]);

    mkdirSync(join(dir, "broken"));
    writeFileSync(join(dir, "broken/task.json"), "{not json");
    expect(() => loadTasks(dir)).toThrow(/broken: task\.json is not valid JSON/);
  });
});
