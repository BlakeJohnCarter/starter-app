/**
 * Fails when a database's schema differs from what the migrations build. Read-only: it diffs, never applies.
 *   npm run db:drift -- --local    # the local/CI stack (proves the check itself works)
 *   npm run db:drift -- --linked   # the hosted project `supabase link` points at (schema-drift.yml)
 * Covers the schemas this app owns: public, private, and storage (bucket policies live there).
 */
import { spawnSync } from "node:child_process";
import { readDrift } from "./drift.ts";

const target = process.argv[2];
if (target !== "--local" && target !== "--linked") {
  console.error("Usage: npm run db:drift -- --local | --linked");
  process.exit(2);
}

const run = spawnSync("npx", ["--no-install", "supabase", "db", "diff", target, "--schema", "public,private,storage"], {
  encoding: "utf8",
});
if (run.status !== 0) {
  console.error(`supabase db diff failed (exit ${run.status}):\n${run.stderr}`);
  process.exit(1);
}

const { drift, sql } = readDrift(run.stdout);
if (drift) {
  console.error(`Schema drift on ${target.slice(2)}: the database differs from supabase/migrations.`);
  console.error("This SQL would make the migrations' schema match the database. Turn a wanted change into a migration; revert an unwanted one.\n");
  console.error(sql);
  process.exit(1);
}
console.log(`No schema drift on ${target.slice(2)} (public, private, storage).`);
