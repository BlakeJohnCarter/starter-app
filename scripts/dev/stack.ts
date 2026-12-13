#!/usr/bin/env node
// One command for the whole local test database: `npm run stack`. Used by developers, agents and CI alike.
//   1. Starts local Supabase in Docker (Postgres + Auth + Storage + REST), applying every migration from scratch.
//   2. Writes .env.local for the app.
//   3. Serves the edge functions in the background (logs/functions.log) and waits until they answer.
// `npm run stack -- --db-only` skips step 3 (enough for `npm run gen` and the REST/RPC endpoint tests).
// The CLI's full output goes to logs/stack.log; this prints one line, or the lines that explain a failure,
// so an agent doesn't load ~75 KB of image pull progress into its context.
// Exit codes: 0 ready, 1 database failed, 3 database ready but edge functions not.
// Stop with `npm run stack:stop`. Production-like schema, policies and auth config; never production data.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { diagnoseFunctions, parseStackArgs, summariseStart } from "./stack-lib.ts";

// Services the tests and app don't use. Same list everywhere so CI and local start the same stack.
const EXCLUDE = "studio,imgproxy,vector,logflare,supavisor,realtime,mailpit";
const { dbOnly } = parseStackArgs(process.argv.slice(2));

try {
  execFileSync("docker", ["info"], { stdio: "ignore" });
} catch {
  console.error("Docker is not running. Start Docker Desktop (or `dockerd` in a cloud agent sandbox), then retry.");
  process.exit(1);
}

mkdirSync("logs", { recursive: true });
const started = Date.now();
const start = spawnSync("npx", ["--no-install", "supabase", "start", "-x", EXCLUDE], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const startLog = `${start.stdout ?? ""}${start.stderr ?? ""}`;
writeFileSync("logs/stack.log", startLog);
const ok = start.status === 0;
console.log(summariseStart(startLog, ok) + (ok ? ` (${Math.round((Date.now() - started) / 1000)}s, full output in logs/stack.log)` : ""));
if (!ok) {
  console.error("Database did not start. Full output in logs/stack.log.");
  process.exit(1);
}

execFileSync("node", ["scripts/dev/write-env.mjs"], { stdio: "ignore" });
if (dbOnly) {
  console.log("Edge functions not started (--db-only). Wrote .env.local. Stop with npm run stack:stop.");
  process.exit(0);
}

const log = openSync("logs/functions.log", "w");
const functions = spawn("npx", ["--no-install", "supabase", "functions", "serve"], { detached: true, stdio: ["ignore", log, log] });
functions.unref();

const url = "http://127.0.0.1:54321/functions/v1/mcp";
let ready = false;
for (let i = 0; i < 60 && !ready; i++) {
  try {
    ready = (await fetch(url, { method: "POST" })).status === 401;
  } catch {
    /* not up yet */
  }
  if (!ready) {
    // Fail fast on a cause that waiting can't fix.
    if (i >= 5 && /invalid peer certificate/i.test(readFileSync("logs/functions.log", "utf8"))) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
}
if (!ready) {
  console.error(`Database is up and .env.local is written, but the edge functions did not answer.\n${diagnoseFunctions(readFileSync("logs/functions.log", "utf8"))}`);
  process.exit(3);
}
console.log("Stack ready: API http://127.0.0.1:54321, functions log in logs/functions.log. Stop with npm run stack:stop.");
