import { describe, expect, it } from "vitest";
import { parseClaudeResult } from "./metrics.ts";

// Shape of `claude -p --output-format json` (Claude Code 2.1). modelUsage covers every model the run used
// (subagents included); usage covers the main model only, so totals come from modelUsage when present.
const run = {
  type: "result",
  subtype: "success",
  is_error: false,
  duration_ms: 182000,
  num_turns: 23,
  total_cost_usd: 1.234,
  usage: { input_tokens: 40, output_tokens: 9000, cache_read_input_tokens: 800000, cache_creation_input_tokens: 60000 },
  modelUsage: {
    "model-a": { inputTokens: 40, outputTokens: 9000, cacheReadInputTokens: 800000, cacheCreationInputTokens: 60000, costUSD: 1.2 },
    "model-b": { inputTokens: 1000, outputTokens: 500, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.034 },
  },
  permission_denials: [{ tool_name: "Bash" }, { tool_name: "WebFetch" }],
};

describe("parseClaudeResult: turns, tokens and cost of one headless run", () => {
  it("reads cost, turns, time, tokens across models and permission denials", () => {
    expect(parseClaudeResult(JSON.stringify(run))).toEqual({
      outcome: "finished",
      costUsd: 1.234,
      turns: 23,
      durationMs: 182000,
      inputTokens: 1040,
      outputTokens: 9500,
      cacheReadTokens: 800000,
      cacheWriteTokens: 60000,
      models: ["model-a", "model-b"],
      permissionDenials: 2,
    });
  });

  it("falls back to usage when modelUsage is missing", () => {
    const { modelUsage: _, ...noModels } = run;
    expect(parseClaudeResult(JSON.stringify(noModels))).toMatchObject({ inputTokens: 40, outputTokens: 9000, models: [] });
  });

  it("tells a run that hit its turn or budget cap from one that finished, and still counts its cost", () => {
    expect(parseClaudeResult(JSON.stringify({ ...run, subtype: "error_max_turns", is_error: true }))).toMatchObject({ outcome: "max_turns", costUsd: 1.234 });
    expect(parseClaudeResult(JSON.stringify({ ...run, subtype: "error_max_budget_usd", is_error: true }))).toMatchObject({ outcome: "max_budget" });
    expect(parseClaudeResult(JSON.stringify({ ...run, subtype: "error_during_execution", is_error: true }))).toMatchObject({ outcome: "error" });
  });

  it("takes the last JSON line when the CLI printed warnings first", () => {
    expect(parseClaudeResult(`warning: something\n${JSON.stringify(run)}\n`).turns).toBe(23);
  });

  it("reports no result (cost unknown, not zero) when the output is not a result", () => {
    expect(parseClaudeResult("Invalid API key")).toMatchObject({ outcome: "no_result", costUsd: null, turns: null });
  });
});
