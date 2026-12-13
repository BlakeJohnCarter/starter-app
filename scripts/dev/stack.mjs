#!/usr/bin/env node
// One command for the whole local test database: `npm run stack`. Used by developers, agents and CI alike.
//   1. Starts local Supabase in Docker (Postgres + Auth + Storage + REST), applying every migration from scratch.
//   2. Serves the edge functions in the background, output in logs/functions.log (read it when a test fails).
//   3. Waits until the functions answer, then writes .env.local for the app.
// Stop with `npm run stack:stop`. Production-like schema, policies and auth config; never production data.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";

// Services the tests and app don't use. Same list everywhere so CI and local start the same stack.
const EXCLUDE = "studio,imgproxy,vector,logflare,supavisor,realtime,mailpit";

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit" });

try {
  execFileSync("docker", ["info"], { stdio: "ignore" });
} catch {
  console.error("Docker is not running. Start Docker Desktop (or `dockerd` in a cloud agent sandbox), then retry.");
  process.exit(1);
}

sh("npx", ["--no-install", "supabase", "start", "-x", EXCLUDE]);

mkdirSync("logs", { recursive: true });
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
  if (!ready) await new Promise((r) => setTimeout(r, 2000));
}
if (!ready) {
  console.error("Edge functions did not start within 2 minutes. See logs/functions.log.");
  process.exit(1);
}

sh("node", ["scripts/dev/write-env.mjs"]);
console.log("Stack ready: API http://127.0.0.1:54321, functions log in logs/functions.log. Stop with npm run stack:stop.");
