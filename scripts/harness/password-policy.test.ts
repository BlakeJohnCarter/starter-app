/** The client's password rule and Supabase Auth's config must not drift (lessons.md L11). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PASSWORD_MIN } from "../../supabase/functions/_shared/domain/password.ts";

describe("password policy", () => {
  const config = readFileSync("supabase/config.jsonc", "utf8");

  it("matches supabase/config.jsonc", () => {
    expect(config).toMatch(new RegExp(`"minimum_password_length":\\s*${PASSWORD_MIN}\\b`));
  });

  it("ASVS V6.2.5: no composition rules on the server either", () => {
    expect(config).toMatch(/"password_requirements":\s*""/);
  });

  it("ASVS V6.2.3: changing a password needs a recent sign-in and the current password", () => {
    expect(config).toMatch(/"secure_password_change":\s*true/);
    expect(config).toMatch(/^\s*"require_current_password":\s*true/m);
  });
});
