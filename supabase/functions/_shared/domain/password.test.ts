import { describe, expect, it } from "vitest";
import { passwordSchema } from "./password.ts";

// Must match supabase/config.jsonc: minimum_password_length 10, password_requirements "" (no composition rules).
describe("passwordSchema (same policy as Supabase Auth)", () => {
  it("rejects fewer than 10 characters", () => expect(passwordSchema.safeParse("abcd1234").success).toBe(false));
  // ASVS 5.0.0 V6.2.5 (L1): any composition is allowed; no "must include a digit" rules.
  it("V6.2.5 accepts letters only", () => expect(passwordSchema.safeParse("correcthorsebattery").success).toBe(true));
  it("V6.2.5 accepts digits only", () => expect(passwordSchema.safeParse("12345678901").success).toBe(true));
  it("V6.2.5 accepts spaces and any Unicode", () => expect(passwordSchema.safeParse("kia ora tātou 🌿").success).toBe(true));
  // V6.2.8: verified exactly as typed, never trimmed or lower-cased.
  it("V6.2.8 keeps the password exactly as typed", () =>
    expect(passwordSchema.parse("  Mixed Case  pass ")).toBe("  Mixed Case  pass "));
  // V6.2.9 (L2): at least 64 characters are permitted. bcrypt (Supabase Auth) reads 72 bytes, so cap there.
  it("V6.2.9 accepts 64 characters", () => expect(passwordSchema.safeParse("a".repeat(64)).success).toBe(true));
  // Length is counted in characters (code points), not UTF-16 units: 9 emoji are 9 characters, not 18.
  it("V6.2.1 counts characters, not UTF-16 units", () =>
    expect(passwordSchema.safeParse("🌿".repeat(9)).success).toBe(false));
  // bcrypt's 72-byte limit means V6.2.9 holds for ASCII only: 64 "é" are 128 bytes. Tracked as a gap.
  it("V6.2.9 limit: 36 two-byte characters fit, 64 do not (bcrypt reads 72 bytes)", () => {
    expect(passwordSchema.safeParse("é".repeat(36)).success).toBe(true);
    expect(passwordSchema.safeParse("é".repeat(64)).success).toBe(false);
  });
  it("refuses more than 72 bytes rather than letting the server silently truncate it (V6.2.8)", () =>
    expect(passwordSchema.safeParse("é".repeat(37)).success).toBe(false));
});
