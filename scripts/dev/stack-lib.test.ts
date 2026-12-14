import { describe, expect, it } from "vitest";
import { diagnoseFunctions, parseStackArgs, summariseStart } from "./stack-lib.ts";

const pulls = Array.from({ length: 200 }, (_, i) => `${i.toString(16)}abc: Downloading [====>    ] ${i}MB/90MB`).join("\n");

describe("summariseStart: what `npm run stack` prints instead of the CLI's full output", () => {
  it("reports a fresh start in one line, without image pull progress", () => {
    const log = `${pulls}\nApplying migration 1_a.sql...\nApplying migration 2_b.sql...\nSeeding data from supabase/seed.sql...\nStarted supabase local development setup.`;
    const out = summariseStart(log, true);
    expect(out).toBe("Database up: 2 migrations applied, seed loaded.");
  });

  it("says when the stack was already running", () => {
    expect(summariseStart("supabase start is already running.", true)).toBe("Database already running.");
  });

  it("treats a start that applied no migrations as already running (CLI 3.6 prints only the status JSON)", () => {
    const log = '{"API_URL":"http://127.0.0.1:54321","message":""}\nStopped services: [supabase_studio_starter-app]';
    expect(summariseStart(log, true)).toBe("Database already running.");
  });

  it("on failure keeps the error lines and drops pull progress, at most 25 lines", () => {
    const log = `${pulls}\nApplying migration 1_a.sql...\nERROR: relation "x" does not exist (SQLSTATE 42P01)\nfailed to start`;
    const out = summariseStart(log, false);
    expect(out).toMatch(/relation "x" does not exist/);
    expect(out).not.toMatch(/Downloading/);
    expect(out.split("\n").length).toBeLessThanOrEqual(25);
  });
});

describe("diagnoseFunctions: why the edge functions did not answer", () => {
  it("names the sandbox TLS proxy problem and the db-only way forward", () => {
    const log = 'worker boot error: Failed loading https://registry.npmjs.org/zod\n  0: invalid peer certificate: UnknownIssuer';
    const out = diagnoseFunctions(log);
    expect(out).toMatch(/certificate/i);
    expect(out).toMatch(/preload-edge-deps\.sh/);
    expect(out).toMatch(/--db-only/);
  });

  it("otherwise shows the last 20 lines of the functions log", () => {
    const log = Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n");
    const out = diagnoseFunctions(log);
    expect(out).toMatch(/line 49/);
    expect(out).not.toMatch(/line 29\b/);
  });
});

describe("parseStackArgs", () => {
  it("reads --db-only", () => {
    expect(parseStackArgs(["--db-only"])).toEqual({ dbOnly: true });
    expect(parseStackArgs([])).toEqual({ dbOnly: false });
  });
});
