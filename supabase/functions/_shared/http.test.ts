import { beforeAll, describe, expect, it, vi } from "vitest";
import { created, fail, json, methodNotAllowed, ok, withHandler } from "./http.ts";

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

  it("V1.2.3 a value with quotes, braces and a script tag cannot change the JSON structure", async () => {
    const evil = '"}, "admin": true, "x": {"</script><script>alert(1)</script>';
    const body = await json(200, { title: evil }).json();
    expect(body).toEqual({ title: evil });
  });

  it("a caller can still override a header", () =>
    expect(json(200, {}, { "Cache-Control": "max-age=60" }).headers.get("Cache-Control")).toBe("max-age=60"));
});

describe("withHandler: headers on every response, not only json()", () => {
  // corsHeaders reads ALLOWED_ORIGINS through Deno.env; unset here, so no origin is allowed.
  beforeAll(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
  const preflight = () => withHandler("t", async () => ok())(new Request("http://x/", { method: "OPTIONS" }));
  const raw = () => withHandler("t", async () => new Response("plain"))(new Request("http://x/"));

  it("V3.4.4 nosniff on the CORS preflight", async () =>
    expect((await preflight()).headers.get("X-Content-Type-Options")).toBe("nosniff"));
  it("V14.3.2 no-store on the CORS preflight", async () =>
    expect((await preflight()).headers.get("Cache-Control")).toBe("no-store"));
  it("V3.4.4 nosniff on a Response a handler builds itself", async () =>
    expect((await raw()).headers.get("X-Content-Type-Options")).toBe("nosniff"));
  it("V14.3.2 no-store on a Response a handler builds itself", async () =>
    expect((await raw()).headers.get("Cache-Control")).toBe("no-store"));
  it("keeps a Cache-Control the handler chose", async () => {
    const res = await withHandler("t", async () => json(200, {}, { "Cache-Control": "max-age=60" }))(new Request("http://x/"));
    expect(res.headers.get("Cache-Control")).toBe("max-age=60");
  });
});
