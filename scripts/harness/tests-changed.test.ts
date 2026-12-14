import { describe, expect, it } from "vitest";
import { classify } from "./tests-changed.ts";

describe("classify(changed files)", () => {
  it("passes when production code changes together with a test", () => {
    const r = classify(["src/features/notes/api.ts", "tests/api/notes.test.ts"]);
    expect(r).toMatchObject({ ok: true, production: ["src/features/notes/api.ts"], tests: ["tests/api/notes.test.ts"] });
  });

  it("fails when production code changes with no test", () => {
    const r = classify(["src/features/notes/components/NoteCard.tsx", "supabase/migrations/20270101000000_x.sql"]);
    expect(r.ok).toBe(false);
    expect(r.production).toEqual(["src/features/notes/components/NoteCard.tsx", "supabase/migrations/20270101000000_x.sql"]);
  });

  it("counts co-located unit tests, API tests and Playwright specs as tests", () => {
    for (const test of ["src/a/b.test.tsx", "supabase/functions/_shared/domain/x.test.ts", "tests/api/x.test.ts", "e2e/x.spec.ts"]) {
      expect(classify(["src/x.ts", test]).ok, test).toBe(true);
    }
  });

  it("ignores docs, config and generated files", () => {
    const r = classify(["README.md", "docs/api/openapi.json", "src/lib/database.types.ts", "package-lock.json", ".github/workflows/ci.yml", "src/index.css"]);
    expect(r).toMatchObject({ ok: true, production: [] });
  });

  it("treats edge functions and harness scripts as production code", () => {
    expect(classify(["supabase/functions/invitations/index.ts"]).ok).toBe(false);
    expect(classify(["scripts/security/check-migrations.mjs"]).ok).toBe(false);
  });

  it("does not count test helpers or fixtures as a test", () => {
    for (const helper of ["tests/api/support/actors.ts", "e2e/support/login.ts", "src/test/setup.ts"]) {
      expect(classify(["src/x.ts", helper]).ok, helper).toBe(false);
    }
  });

  it("does not count an eval task's held-out test as a test: it never runs against this repo's code", () => {
    const heldOut = "evals/tasks/cors-allow-list/hidden/supabase/functions/_shared/domain/cors.test.ts";
    expect(classify(["src/x.ts", heldOut]).ok).toBe(false);
    expect(classify(["src/x.ts", heldOut]).tests).toEqual([]);
  });
});
