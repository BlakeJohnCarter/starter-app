import { describe, expect, it } from "vitest";
import { created, fail, json, methodNotAllowed, ok } from "./http.ts";

describe("edge function responses", () => {
  const responses = { json: json(200, {}), ok: ok(), created: created(), fail: fail(400, "x"), methodNotAllowed: methodNotAllowed("POST") };

  for (const [name, res] of Object.entries(responses)) {
    it(`${name}: V4.1.1 Content-Type names the charset`, () =>
      expect(res.headers.get("Content-Type")).toBe("application/json; charset=utf-8"));

    it(`${name}: V14.3.2 personal data is not cached by the browser (no-store)`, () =>
      expect(res.headers.get("Cache-Control")).toBe("no-store"));

    it(`${name}: V3.4.4 the browser never sniffs another content type (nosniff)`, () =>
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff"));
  }

  it("a caller can still override a header", () =>
    expect(json(200, {}, { "Cache-Control": "max-age=60" }).headers.get("Cache-Control")).toBe("max-age=60"));
});
