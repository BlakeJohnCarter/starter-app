import { describe, expect, it } from "vitest";
import { GENERATED, affectsGenerated, changedBy, migrationDrift, staleMessage } from "./generated-lib.ts";

describe("affectsGenerated: does a change need `npm run gen`?", () => {
  it.each([
    "supabase/migrations/20261213000000_x.sql",
    "supabase/config.toml",
    "supabase/seed.sql",
    "supabase/functions/_shared/domain/notes.ts",
    "scripts/docs/build-api.ts",
    "src/lib/database.types.ts",
    "docs/api/openapi.json",
  ])("yes for %s", (f) => expect(affectsGenerated([f])).toBe(true));

  it.each(["src/features/notes/api.ts", "docs/harness.md", "tests/api/notes.test.ts", "supabase/functions/mcp/index.ts"])(
    "no for %s",
    (f) => expect(affectsGenerated([f])).toBe(false),
  );
});

describe("staleMessage", () => {
  it("names the stale files, the command to fix them and the patch", () => {
    const msg = staleMessage(["src/lib/database.types.ts", "docs/api/openapi.json"], "logs/generated.patch");
    expect(msg).toMatch(/src\/lib\/database\.types\.ts/);
    expect(msg).toMatch(/docs\/api\/openapi\.json/);
    expect(msg).toMatch(/npm run gen\b/);
    expect(msg).toMatch(/git apply logs\/generated\.patch/);
  });

  it("covers both generated outputs", () => {
    expect(GENERATED).toEqual(["src/lib/database.types.ts", "docs/api"]);
  });
});

describe("migrationDrift: does the running database have exactly this branch's migrations?", () => {
  const files = ["20261209000000_init.sql", "20261212000000_notes.sql", "README.md"];

  it("is clean when every migration file is applied and nothing else is", () => {
    expect(migrationDrift(files, ["20261209000000", "20261212000000"])).toEqual({ missing: [], extra: [] });
  });

  it("names migration files the database hasn't applied", () => {
    expect(migrationDrift(files, ["20261209000000"]).missing).toEqual(["20261212000000"]);
  });

  it("names applied migrations this branch doesn't have (a stack left on another branch)", () => {
    expect(migrationDrift(files, ["20261209000000", "20261212000000", "20261213000000"]).extra).toEqual(["20261213000000"]);
  });
});

describe("changedBy: which generated files did regeneration change?", () => {
  it("ignores files that were already right but are not committed yet", () => {
    const before = new Map([["a", "1"], ["b", "2"]]);
    expect(changedBy(before, new Map([["a", "1"], ["b", "2"]]))).toEqual([]);
  });

  it("names files whose content changed, appeared or disappeared", () => {
    const before = new Map([["a", "1"], ["b", "2"]]);
    expect(changedBy(before, new Map([["a", "9"], ["c", "3"]]))).toEqual(["a", "b", "c"]);
  });
});
