/** The real task catalog in evals/tasks: every task loads, and the kinds issue #12 asks for are covered. */
import { describe, expect, it } from "vitest";
import { KINDS, loadTasks } from "./tasks.ts";

describe("evals/tasks", () => {
  const tasks = loadTasks("evals/tasks");

  it("loads every task without errors", () => {
    expect(tasks.length).toBeGreaterThanOrEqual(5);
  });

  it("covers a bug fix, a new resource, a new permission and a new MCP tool", () => {
    const kinds = new Set(tasks.map((t) => t.kind));
    for (const kind of ["bug", "resource", "permission", "mcp"] as const) expect(kinds, kind).toContain(kind);
    expect(KINDS).toEqual(expect.arrayContaining([...kinds]));
  });

});
