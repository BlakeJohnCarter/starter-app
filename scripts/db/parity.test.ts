/**
 * The test database must be built the same way as production: one pinned Supabase CLI everywhere (it decides the
 * Postgres image, generated types and Swagger), one command to start it, and a read-only check that hosted
 * schemas still match the migrations. See docs/environments.md, "How close the test database is to production".
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
const cliVersions = (workflow: string) => [...read(workflow).matchAll(/setup-cli@[^\n]*\n\s*with:\s*\{\s*version:\s*([\d.]+)/g)].map((m) => m[1]);

describe("one Supabase CLI version everywhere", () => {
  it("package.json pins an exact version", () => {
    expect(pkg.devDependencies.supabase).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it.each([".github/workflows/ci.yml", ".github/workflows/deploy-db.yml", ".github/workflows/schema-drift.yml"])("%s uses the same version", (workflow) => {
    const versions = cliVersions(workflow);
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect(v).toBe(pkg.devDependencies.supabase);
  });
});

describe("one command starts the test database", () => {
  it("npm run stack starts Supabase, serves functions and writes .env.local", () => {
    expect(pkg.scripts.stack).toBe("node --experimental-strip-types scripts/dev/stack.ts");
    expect(pkg.scripts["stack:stop"]).toBeDefined();
    expect(existsSync("scripts/dev/stack.ts")).toBe(true);
  });

  it("CI starts the stack with the same command a developer or agent uses", () => {
    expect(read(".github/workflows/ci.yml")).toMatch(/run: npm run stack\b/);
  });
});

describe("schema drift check", () => {
  const workflow = () => read(".github/workflows/schema-drift.yml");

  it("runs on a schedule and on demand", () => {
    expect(workflow()).toMatch(/schedule:/);
    expect(workflow()).toMatch(/workflow_dispatch:/);
  });

  it("only reads the hosted database", () => {
    expect(workflow()).toMatch(/npm run db:drift -- --linked/);
    expect(workflow()).not.toMatch(/db push|config push|migration repair|functions deploy|db reset|--include-all/);
    expect(workflow()).toMatch(/permissions:\s*\n\s*contents: read/);
  });

  it("is also run against the fresh CI database, so the script itself is exercised on every PR", () => {
    expect(read(".github/workflows/ci.yml")).toMatch(/npm run db:drift -- --local/);
  });
});
