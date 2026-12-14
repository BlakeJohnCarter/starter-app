/**
 * Pure helpers for `npm run stack` (unit-tested). The Supabase CLI prints hundreds of lines of image pull
 * progress and connection details; an agent pays for every line in its context. The stack keeps the full
 * output in logs/stack.log and prints one line, or only the lines that explain a failure.
 */
const NOISE = /Downloading|Extracting|Verifying Checksum|Download complete|Pull complete|Pulling (fs layer|from)|Waiting|Already exists|Digest:|Status: Downloaded/;

export function summariseStart(log: string, ok: boolean): string {
  if (ok) {
    const migrations = (log.match(/^Applying migration /gm) ?? []).length;
    if (migrations === 0) return "Database already running.";
    const seeded = /Seeding data from/.test(log);
    return `Database up: ${migrations} migrations applied${seeded ? ", seed loaded" : ""}.`;
  }
  const lines = log.split("\n").filter((l) => l.trim() && !NOISE.test(l));
  return lines.slice(-25).join("\n");
}

/** Why the edge functions did not answer, in words an agent can act on. */
export function diagnoseFunctions(log: string): string {
  if (/invalid peer certificate|UnknownIssuer/i.test(log)) {
    return [
      "Edge functions can't load their npm modules: the edge runtime doesn't trust this sandbox's TLS proxy",
      "(invalid peer certificate). Preload the modules with `bash scripts/dev/preload-edge-deps.sh`, then run",
      "`npm run stack` again. Until then `npm run stack -- --db-only` gives you the database for `npm run gen`",
      "and the endpoint tests that don't call /functions/v1 (see docs/harness.md, \"Cloud agent sessions\").",
    ].join("\n");
  }
  return log.split("\n").filter(Boolean).slice(-20).join("\n");
}

export function parseStackArgs(argv: string[]): { dbOnly: boolean } {
  return { dbOnly: argv.includes("--db-only") };
}
