import { describe, expect, it } from "vitest";
import { allowOriginFor, parseAllowedOrigins } from "./cors.ts";

describe("parseAllowedOrigins", () => {
  it("defaults to the local dev server when unset", () => {
    expect(parseAllowedOrigins(undefined)).toEqual(["http://127.0.0.1:5173", "http://localhost:5173"]);
  });
  it("splits, trims and drops blanks", () => {
    expect(parseAllowedOrigins(" https://a.example , ,https://b.example")).toEqual(["https://a.example", "https://b.example"]);
  });
  it("never lets * through, even if someone sets it", () => {
    expect(parseAllowedOrigins("*,https://a.example")).toEqual(["https://a.example"]);
  });
});

describe("allowOriginFor", () => {
  const allowed = ["https://app.example"];
  it("echoes an allowed origin", () => {
    expect(allowOriginFor("https://app.example", allowed)).toBe("https://app.example");
  });
  it("answers nothing for any other origin, so the browser blocks it", () => {
    expect(allowOriginFor("https://evil.example", allowed)).toBeNull();
    expect(allowOriginFor("https://app.example.evil.example", allowed)).toBeNull();
    expect(allowOriginFor("https://app.example:8443", allowed)).toBeNull();
    expect(allowOriginFor("http://app.example", allowed)).toBeNull();
  });
  it("lets no other site in when ALLOWED_ORIGINS is set to *", () => {
    expect(allowOriginFor("https://evil.example", parseAllowedOrigins("*"))).toBeNull();
    expect(allowOriginFor("https://evil.example", parseAllowedOrigins("https://app.example, *"))).toBeNull();
  });
  it("answers nothing without an Origin header", () => {
    expect(allowOriginFor(null, allowed)).toBeNull();
  });
});
