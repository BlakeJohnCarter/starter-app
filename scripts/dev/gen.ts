/**
 * Regenerate every generated file in one command (issue #14), instead of finding stale ones one CI run at a time.
 *   npm run gen                      types + Swagger (need the local stack) + access matrix
 *   npm run gen:check                regenerate types + Swagger, exit 1 if that changed them (patch in logs/)
 *   gen.ts --check --if-affected B   the same, but only when the branch since B touches their inputs (Stop hook)
 * Exit codes: 0 up to date or not affected, 1 stale (already regenerated in the working tree),
 * 2 generation failed or the database isn't on this branch's migrations (nothing written), 3 no local stack.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GENERATED, affectsGenerated, changedBy, migrationDrift, staleMessage } from "./generated-lib.ts";

const args = process.argv.slice(2);
const check = args.includes("--check");
const base = args.includes("--if-affected") ? args[args.indexOf("--if-affected") + 1] : undefined;
const PATCH = "logs/generated.patch";
const TYPES = "src/lib/database.types.ts";
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).split("\n").filter(Boolean);
const run = (cmd: string, a: string[]) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function fail(what: string, err: unknown): never {
  const e = err as { stderr?: string; message?: string };
  const detail = (e.stderr || e.message || String(err)).trim().split("\n").slice(-15).join("\n");
  console.error(`${what}. This is not a stale-file problem; nothing was regenerated.\n${detail}`);
  process.exit(2);
}

/** Path to content for every generated file, so the check compares output, not git's index. */
function snapshot(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (p: string) => {
    if (!existsSync(p)) return;
    if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f));
    else out.set(p, readFileSync(p, "utf8"));
  };
  GENERATED.forEach(walk);
  return out;
}

if (base) {
  const changed = [...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")];
  if (!affectsGenerated(changed)) process.exit(0);
}

const status = spawnSync("npx", ["--no-install", "supabase", "status", "-o", "json"], { encoding: "utf8" });
if (status.status !== 0) {
  console.error(
    (base
      ? "Generated files may be stale: this change touches their inputs, and the local stack isn't running.\n"
      : "The local stack isn't running.\n") +
      "Start it with `npm run stack -- --db-only`, then run `npm run gen` and commit. If no stack can run here, say so.",
  );
  process.exit(3);
}

// Generating from a database on other migrations writes wrong types, so check that before writing anything.
const project = /"project_id":\s*"([^"]+)"/.exec(readFileSync("supabase/config.jsonc", "utf8"))?.[1];
let applied: string[] = [];
try {
  const sql = "select version from supabase_migrations.schema_migrations";
  applied = run("docker", ["exec", `supabase_db_${project}`, "psql", "-U", "postgres", "-tAc", sql])
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
} catch (err) {
  fail("Couldn't read the local database's applied migrations", err);
}
const drift = migrationDrift(readdirSync("supabase/migrations"), applied);
if (drift.missing.length || drift.extra.length) {
  console.error(
    "The local database isn't on this branch's migrations" +
      (drift.missing.length ? `; not applied: ${drift.missing.join(", ")}` : "") +
      (drift.extra.length ? `; applied but not in this branch: ${drift.extra.join(", ")}` : "") +
      ".\nRun `npx supabase db reset`, then `npm run gen`. Nothing was regenerated.",
  );
  process.exit(2);
}

const before = snapshot();
if (check) rmSync(PATCH, { force: true });
try {
  // Write the types only once the CLI succeeded, so a failure never leaves a truncated file.
  writeFileSync(TYPES, run("npx", ["--no-install", "supabase", "gen", "types", "--local", "--lang", "typescript"]));
  run("node", ["--experimental-strip-types", "scripts/docs/build-api.ts"]);
  if (!check) run("node", ["--experimental-strip-types", "scripts/docs/build-access-matrix.ts"]);
} catch (err) {
  fail("Regenerating the generated files failed", err);
}
if (!check) {
  console.log(`Regenerated ${GENERATED.join(", ")} and docs/access-matrix.md.`);
  process.exit(0);
}

const stale = changedBy(before, snapshot());
if (stale.length === 0) {
  console.log("Generated files are up to date.");
  process.exit(0);
}
mkdirSync("logs", { recursive: true });
execFileSync("git", ["add", "--intent-to-add", "--", ...GENERATED]);
writeFileSync(PATCH, run("git", ["diff", "--", ...GENERATED]));
console.error(`${staleMessage(stale, PATCH)}\n(This check already regenerated them in the working tree.)`);
process.exit(1);
