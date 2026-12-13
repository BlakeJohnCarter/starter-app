/**
 * Dependency gate over `npm audit --json` (OWASP Top 10:2025 A03, ASVS 5.0 V15.1.1 / V15.2.1).
 * High and critical advisories fail unless security/audit-exceptions.json holds a dated exception inside
 * the remediation window from docs/security/policy.md: 7 days for critical, 30 days for high.
 */

export interface AuditException {
  /** GHSA id, e.g. "GHSA-xxxx-xxxx-xxxx". */
  advisory: string;
  reason: string;
  /** YYYY-MM-DD */
  added: string;
  /** YYYY-MM-DD, at most the window after `added`. */
  expires: string;
}

export const WINDOW_DAYS = { critical: 7, high: 30 } as const;

interface Advisory { url?: string; severity: string; title?: string; source?: number }
interface Vuln { name: string; severity: string; via: (string | Advisory)[] }
interface AuditJson {
  auditReportVersion?: number;
  vulnerabilities?: Record<string, Vuln>;
  /** npm prints this instead of a report when the audit could not run (registry down, no lockfile). */
  error?: { code?: string; summary?: string };
}

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(s));
const ghsa = (url = "") => url.match(/GHSA-[\w-]+/)?.[0] ?? url;

export function checkAudit(json: AuditJson, exceptions: AuditException[], today: string) {
  const failures: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();

  // Fail closed: no report means nothing was checked.
  if (json.error) return { failures: [`npm audit could not run (${json.error.code ?? "error"}): ${json.error.summary ?? ""}`.trim()], warnings };
  if (json.auditReportVersion === undefined) {
    return { failures: ["npm audit printed no report (no auditReportVersion), so nothing was checked"], warnings };
  }

  for (const v of Object.values(json.vulnerabilities ?? {})) {
    for (const via of v.via) {
      if (typeof via === "string") continue; // transitive: the advisory itself is listed under that package
      const id = ghsa(via.url);
      if (seen.has(id)) continue;
      seen.add(id);
      const line = `${id} (${via.severity}) in ${v.name}: ${via.title ?? ""}`.trim();
      if (via.severity !== "high" && via.severity !== "critical") { warnings.push(line); continue; }

      const ex = exceptions.find((e) => e.advisory === id);
      if (!ex) { failures.push(`${line}. Upgrade, or add a dated exception to security/audit-exceptions.json`); continue; }
      const window = WINDOW_DAYS[via.severity];
      if (!ex.reason?.trim()) failures.push(`${id}: the exception needs a reason`);
      else if (!isDate(ex.added) || !isDate(ex.expires)) failures.push(`${id}: added and expires must be dates as YYYY-MM-DD`);
      else if (ex.added > today) failures.push(`${id}: the exception is added in the future (${ex.added}); date it today`);
      else if (today > ex.expires) failures.push(`${id}: the exception expired on ${ex.expires}. Fix it or get a new, reviewed exception`);
      else if (days(ex.added, ex.expires) > window) failures.push(`${id}: a ${via.severity} exception can last at most ${window} days`);
    }
  }
  return { failures, warnings };
}
