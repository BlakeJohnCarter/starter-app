/**
 * Browser security headers for the app (vercel.json). Each assertion names the ASVS 5.0.0 requirement it
 * proves, and security/asvs-controls.json points back here as evidence.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as VercelConfig;
const all = config.headers.find((h) => h.source === "/(.*)");
const header = (key: string) => all?.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value ?? "";
const csp = () =>
  Object.fromEntries(header("Content-Security-Policy").split(";").map((d) => d.trim()).filter(Boolean)
    .map((d) => { const [name, ...values] = d.split(/\s+/); return [name, values]; }));

describe("security headers on every response (vercel.json)", () => {
  it("applies one header set to every path", () => expect(all).toBeDefined());

  it("V3.4.1 HSTS: at least one year, all subdomains", () => {
    const hsts = header("Strict-Transport-Security");
    expect(Number(/max-age=(\d+)/.exec(hsts)?.[1])).toBeGreaterThanOrEqual(31_536_000);
    expect(hsts).toContain("includeSubDomains");
  });

  it("V3.4.3 CSP: object-src 'none' and base-uri 'none'", () => {
    expect(csp()["object-src"]).toEqual(["'none'"]);
    expect(csp()["base-uri"]).toEqual(["'none'"]);
  });

  it("V3.4.3 CSP: scripts only from the app itself, no inline or eval", () => {
    expect(csp()["script-src"]).toEqual(["'self'"]);
    expect(header("Content-Security-Policy")).not.toContain("unsafe-eval");
  });

  it("V3.4.4 nosniff", () => expect(header("X-Content-Type-Options")).toBe("nosniff"));

  it("V3.4.5 referrer policy does not leak paths to other origins", () =>
    expect(["no-referrer", "strict-origin-when-cross-origin", "same-origin", "strict-origin"]).toContain(header("Referrer-Policy")));

  it("V3.4.6 frame-ancestors 'none' (X-Frame-Options alone is obsolete)", () =>
    expect(csp()["frame-ancestors"]).toEqual(["'none'"]));
});
