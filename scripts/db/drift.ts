/**
 * Reads `supabase db diff` output. Drift = SQL that would turn the migrations' schema into the target's schema,
 * i.e. a change made outside a migration (dashboard edit, hand-run SQL, a migration applied out of order).
 * Newer CLIs print JSON ({ "diff": "..." }); older ones print the SQL itself.
 */
export function readDrift(output: string): { drift: boolean; sql: string } {
  const text = output.trim();
  let sql = text;
  if (text.startsWith("{")) {
    const parsed = JSON.parse(text) as { diff?: unknown };
    if (typeof parsed.diff !== "string") throw new Error(`Could not read the schema diff: ${text.slice(0, 200)}`);
    sql = parsed.diff;
  }
  const meaningful = sql
    .split("\n")
    .filter((line) => line.trim() !== "" && !line.trim().startsWith("--"))
    .join("\n");
  return meaningful ? { drift: true, sql: sql.trim() } : { drift: false, sql: "" };
}
