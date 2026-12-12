import { describe, expect, it } from "vitest";
import { passwordSchema } from "./password.ts";

// Must match supabase/config.jsonc: minimum_password_length 10, password_requirements "letters_digits".
describe("passwordSchema (same policy as Supabase Auth)", () => {
  it("rejects fewer than 10 characters", () => expect(passwordSchema.safeParse("abcd1234").success).toBe(false));
  it("rejects no digit", () => expect(passwordSchema.safeParse("abcdefghijk").success).toBe(false));
  it("rejects no letter", () => expect(passwordSchema.safeParse("12345678901").success).toBe(false));
  it("accepts 10+ with letters and digits", () => expect(passwordSchema.safeParse("abcdefgh12").success).toBe(true));
});
