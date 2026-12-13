/**
 * Dependency gate (OWASP Top 10 A03, ASVS V15.1.1 and V15.2.1). A high or critical advisory fails CI unless
 * a dated exception exists, and no exception may outlive the remediation window in docs/security/policy.md.
 */
import { describe, expect, it } from "vitest";
import { checkAudit, type AuditException } from "./audit.ts";

type Via = string | { source: number; title: string; url: string; severity: string };
const audit = (vulns: Record<string, { severity: string; via: Via[] }>) => ({
  auditReportVersion: 2,
  vulnerabilities: Object.fromEntries(Object.entries(vulns).map(([name, v]) => [name, { name, ...v }])),
});
const advisory = (url: string, severity: string) => ({ source: 1, title: "bad", url, severity });
const today = "2027-01-10";

describe("checkAudit", () => {
  it("passes with no advisories", () => {
    expect(checkAudit(audit({}), [], today).failures).toEqual([]);
  });

  it("fails on a high or critical advisory", () => {
    const r = checkAudit(audit({
      lodash: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-aaaa", "high")] },
      x: { severity: "critical", via: [advisory("https://github.com/advisories/GHSA-bbbb", "critical")] },
    }), [], today);
    expect(r.failures).toHaveLength(2);
    expect(r.failures.join()).toContain("GHSA-aaaa");
  });

  it("reports moderate and low advisories without failing", () => {
    const r = checkAudit(audit({ y: { severity: "moderate", via: [advisory("https://github.com/advisories/GHSA-cccc", "moderate")] } }), [], today);
    expect(r.failures).toEqual([]);
    expect(r.warnings.join()).toContain("GHSA-cccc");
  });

  it("follows transitive entries (via names another package) to the advisory itself", () => {
    const r = checkAudit(audit({
      parent: { severity: "high", via: ["child"] },
      child: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-dddd", "high")] },
    }), [], today);
    expect(r.failures).toHaveLength(1);
  });

  it("a dated exception inside the window lets a high advisory through", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-aaaa", reason: "no fix upstream; not reachable", added: "2027-01-01", expires: "2027-01-30" }];
    const r = checkAudit(audit({ lodash: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-aaaa", "high")] } }), ex, today);
    expect(r.failures).toEqual([]);
  });

  it("an expired exception fails again", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-aaaa", reason: "r", added: "2026-12-01", expires: "2027-01-05" }];
    const r = checkAudit(audit({ lodash: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-aaaa", "high")] } }), ex, today);
    expect(r.failures.join()).toContain("expired");
  });

  it("an exception longer than the window (30 days high, 7 days critical) is refused", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-bbbb", reason: "r", added: "2027-01-08", expires: "2027-01-20" }];
    const r = checkAudit(audit({ x: { severity: "critical", via: [advisory("https://github.com/advisories/GHSA-bbbb", "critical")] } }), ex, today);
    expect(r.failures.join()).toContain("7 days");
  });

  it("an exception needs a reason", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-aaaa", reason: "", added: "2027-01-08", expires: "2027-01-20" }];
    const r = checkAudit(audit({ lodash: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-aaaa", "high")] } }), ex, today);
    expect(r.failures.join()).toContain("reason");
  });

  const high = () => audit({ lodash: { severity: "high", via: [advisory("https://github.com/advisories/GHSA-aaaa", "high")] } });

  it("an exception dated in the future is refused (it would last as long as you like)", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-aaaa", reason: "r", added: "2027-12-01", expires: "2027-12-30" }];
    expect(checkAudit(high(), ex, today).failures.join()).toContain("future");
  });

  it("an exception with a malformed date is refused", () => {
    const ex: AuditException[] = [{ advisory: "GHSA-aaaa", reason: "r", added: "2027-1-8", expires: "soon" }];
    expect(checkAudit(high(), ex, today).failures.join()).toContain("YYYY-MM-DD");
  });
});

describe("checkAudit fails closed when npm audit did not produce a report", () => {
  it("npm's own error JSON (registry down, no lockfile) fails", () => {
    const r = checkAudit({ error: { code: "ENOLOCK", summary: "This command requires an existing lockfile." } }, [], today);
    expect(r.failures.join()).toContain("ENOLOCK");
  });

  it("empty output fails", () => {
    expect(checkAudit({}, [], today).failures).toHaveLength(1);
  });

  it("JSON that is not an audit report fails", () => {
    expect(checkAudit({ vulnerabilities: {} }, [], today).failures.join()).toContain("auditReportVersion");
  });
});
