import { describe, expect, it } from "vitest";
import { acceptInviteSchema, inviteLink, normalizeEmail } from "./invitations.ts";

describe("normalizeEmail", () => {
  it("trims and lower-cases, so lookups are exact and case-insensitive", () => {
    expect(normalizeEmail("  Ana.Smith@Example.COM ")).toBe("ana.smith@example.com");
  });
  it("keeps _ and % as literal characters (no pattern matching anywhere)", () => {
    expect(normalizeEmail("a_b@x.co")).toBe("a_b@x.co");
  });
});

describe("acceptInviteSchema", () => {
  it("needs an invitation id and a token of at least 32 characters", () => {
    expect(acceptInviteSchema.safeParse({ invitationId: crypto.randomUUID(), token: "x".repeat(43) }).success).toBe(true);
    expect(acceptInviteSchema.safeParse({ invitationId: "nope", token: "x".repeat(43) }).success).toBe(false);
    expect(acceptInviteSchema.safeParse({ invitationId: crypto.randomUUID(), token: "short" }).success).toBe(false);
  });
});

describe("inviteLink", () => {
  it("puts the token in the fragment so it never reaches server logs", () => {
    expect(inviteLink("https://app.example.com/", "abc", "tok")).toBe("https://app.example.com/invite/abc#token=tok");
  });
});
