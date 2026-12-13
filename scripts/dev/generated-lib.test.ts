import { describe, expect, it } from "vitest";
import { GENERATED, affectsGenerated, staleMessage } from "./generated-lib.ts";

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
