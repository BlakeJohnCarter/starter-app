/** The client's password rule and Supabase Auth's config must not drift (lessons.md L11). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PASSWORD_MIN } from "../../supabase/functions/_shared/domain/password.ts";

describe("password policy", () => {
  it("matches supabase/config.jsonc", () => {
    const config = readFileSync("supabase/config.jsonc", "utf8");
    expect(config).toMatch(new RegExp(`"minimum_password_length":\\s*${PASSWORD_MIN}\\b`));
    expect(config).toMatch(/"password_requirements":\s*"letters_digits"/);
  });
});
