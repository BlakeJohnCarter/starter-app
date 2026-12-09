import { describe, expect, it } from "vitest";
import { notePreview, noteInputSchema } from "./notes.ts";

describe("noteInputSchema", () => {
  it("trims and requires a title", () => {
    expect(noteInputSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(noteInputSchema.parse({ title: "  Hi " })).toEqual({ title: "Hi", body: "" });
  });
});

describe("notePreview", () => {
  it("collapses whitespace and truncates with an ellipsis", () => {
    expect(notePreview("a\n\n b", 10)).toBe("a b");
    expect(notePreview("abcdefghijk", 5)).toBe("abcd…");
  });
});
