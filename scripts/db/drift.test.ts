/** Reading `supabase db diff` output: drift is any SQL the migrations would not produce. */
import { describe, expect, it } from "vitest";
import { readDrift } from "./drift.ts";

describe("readDrift", () => {
  it("finds no drift when the diff is empty (CLI JSON output)", () => {
    const out = JSON.stringify({ diff: "", schemas: ["public"], message: "Diff complete." });
    expect(readDrift(out)).toEqual({ drift: false, sql: "" });
  });

  it("reports the SQL when someone changed a policy by hand", () => {
    const sql = 'DROP POLICY "notes: read" ON "public"."notes";\n\nCREATE POLICY "notes: read" ON "public"."notes" USING (true);\n';
    const result = readDrift(JSON.stringify({ diff: sql }));
    expect(result.drift).toBe(true);
    expect(result.sql).toContain("USING (true)");
  });

  it("treats whitespace and SQL comments alone as no drift", () => {
    expect(readDrift(JSON.stringify({ diff: "\n-- nothing\n  \n" })).drift).toBe(false);
  });

  it("reads plain-text output from older CLI versions", () => {
    expect(readDrift("").drift).toBe(false);
    expect(readDrift("create table public.x (id int);\n").drift).toBe(true);
  });

  it("refuses output it cannot read instead of passing", () => {
    expect(() => readDrift('{"error":"could not connect"}')).toThrow(/could not read/i);
  });
});
