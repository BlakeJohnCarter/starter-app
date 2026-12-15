/** Turns, tokens and dollars of one headless run, from `claude -p --output-format json`. */
export type RunOutcome = "finished" | "max_turns" | "max_budget" | "error" | "no_result";

export interface RunMetrics {
  outcome: RunOutcome;
  /** null when the CLI printed no result: the cost is unknown, never zero. */
  costUsd: number | null;
  turns: number | null;
  durationMs: number | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  models: string[];
  /** Tool calls the permission settings refused: a harness signal (the agent hit a wall). */
  permissionDenials: number;
}

interface ModelUsage { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number }

function lastJson(stdout: string): Record<string, unknown> | null {
  const lines = stdout.trim().split("\n").reverse();
  for (const line of lines) {
    try {
      const v = JSON.parse(line);
      if (v && typeof v === "object" && (v as { type?: unknown }).type === "result") return v as Record<string, unknown>;
    } catch {
      /* not JSON */
    }
  }
  return null;
}

function outcomeOf(subtype: unknown): RunOutcome {
  const s = String(subtype ?? "");
  if (s === "success") return "finished";
  if (s.includes("max_turns")) return "max_turns";
  if (s.includes("budget")) return "max_budget";
  return "error";
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);

export function parseClaudeResult(stdout: string): RunMetrics {
  const r = lastJson(stdout);
  if (!r) {
    return { outcome: "no_result", costUsd: null, turns: null, durationMs: null, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, models: [], permissionDenials: 0 };
  }
  const byModel = (r.modelUsage ?? null) as Record<string, ModelUsage> | null;
  const usage = (r.usage ?? {}) as Record<string, unknown>;
  const models = byModel ? Object.keys(byModel) : [];
  const sum = (k: keyof ModelUsage, fallback: string) =>
    byModel ? models.reduce((t, m) => t + num(byModel[m]?.[k]), 0) : num(usage[fallback]);
  return {
    outcome: outcomeOf(r.subtype),
    costUsd: typeof r.total_cost_usd === "number" ? r.total_cost_usd : null,
    turns: typeof r.num_turns === "number" ? r.num_turns : null,
    durationMs: typeof r.duration_ms === "number" ? r.duration_ms : null,
    inputTokens: sum("inputTokens", "input_tokens"),
    outputTokens: sum("outputTokens", "output_tokens"),
    cacheReadTokens: sum("cacheReadInputTokens", "cache_read_input_tokens"),
    cacheWriteTokens: sum("cacheCreationInputTokens", "cache_creation_input_tokens"),
    models,
    permissionDenials: Array.isArray(r.permission_denials) ? r.permission_denials.length : 0,
  };
}
