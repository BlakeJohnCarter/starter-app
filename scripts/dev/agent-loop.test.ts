/**
 * The agent loop (issues #11, #14): generated files are regenerated with one command and checked once in CI,
 * and cloud agent sessions start the local stack themselves. These read the repo's own config, so they fail
 * on the code before this change (red-first).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
const settings = JSON.parse(readFileSync(".claude/settings.json", "utf8")) as {
  hooks: Record<string, { hooks: { command: string }[] }[]>;
};

describe("generated files: one command, one CI check", () => {
  it("has npm run gen and gen:check", () => {
    expect(pkg.scripts.gen).toBeDefined();
    expect(pkg.scripts["gen:check"]).toBeDefined();
  });

  it("CI checks types and Swagger in one step, before the endpoint tests", () => {
    expect(ci.match(/npm run gen:check/g)).toHaveLength(1);
    expect(ci).not.toMatch(/git diff --exit-code src\/lib\/database\.types\.ts/);
    expect(ci).not.toMatch(/git diff --exit-code docs\/api/);
    expect(ci.indexOf("npm run gen:check")).toBeLessThan(ci.indexOf("npm run test:api"));
  });

  it("CI keeps running the tests when generated files are stale, then fails once at the end with the patch", () => {
    expect(ci).toMatch(/id: gen\s*\n\s*continue-on-error: true/);
    expect(ci).toMatch(/steps\.gen\.outcome == 'failure'/);
    expect(ci).toMatch(/logs\/generated\.patch/);
  });
});

describe("cloud agent sessions start the stack", () => {
  it("a SessionStart hook runs the session-start script", () => {
    const commands = (settings.hooks.SessionStart ?? []).flatMap((h) => h.hooks.map((x) => x.command));
    expect(commands.some((c) => c.includes(".claude/hooks/session-start.sh"))).toBe(true);
  });
});

describe("cloud agent sessions run the edge function tests too", () => {
  const setup = readFileSync("scripts/dev/agent-setup.sh", "utf8");
  const preload = (() => {
    try {
      return readFileSync("scripts/dev/preload-edge-deps.sh", "utf8");
    } catch {
      return "";
    }
  })();

  it("setup preloads the edge functions' npm modules before it starts the stack", () => {
    expect(setup).toMatch(/scripts\/dev\/preload-edge-deps\.sh/);
    expect(setup.indexOf("preload-edge-deps.sh")).toBeLessThan(setup.indexOf("npm run --silent stack"));
  });

  it("the preload uses a pinned Deno and the proxy's CA, and fills the edge runtime's cache volume", () => {
    expect(preload).toMatch(/deno_version=2\.1\.4/);
    expect(preload).toMatch(/"deno@\$deno_version"/);
    expect(preload).toMatch(/DENO_CERT=/);
    expect(preload).toMatch(/supabase_edge_runtime_/);
    expect(preload).toMatch(/deno" cache[^\n]*--config "?\$fn\/deno\.json/);
  });

  it("the preload only runs where a TLS proxy is in the way", () => {
    expect(preload).toMatch(/NODE_EXTRA_CA_CERTS/);
    expect(preload).toMatch(/exit 0/);
  });
});
