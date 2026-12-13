/** CLI: `npm audit --json | node --experimental-strip-types scripts/security/check-audit.ts` (npm run security:audit). */
import { readFileSync } from "node:fs";
import { checkAudit, type AuditException } from "./audit.ts";

// Empty or unparseable output becomes {}, which checkAudit fails closed on.
const raw = readFileSync(0, "utf8");
let json = {};
try { json = JSON.parse(raw.trim() || "{}"); } catch { console.error(`npm audit output is not JSON: ${raw.slice(0, 200)}`); }
const exceptions = JSON.parse(readFileSync("security/audit-exceptions.json", "utf8")) as AuditException[];
const { failures, warnings } = checkAudit(json, exceptions, new Date().toISOString().slice(0, 10));
for (const w of warnings) console.log(`warning: ${w}`);
if (failures.length) {
  console.error(`Dependency audit failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`Dependency audit OK (${warnings.length} moderate or low)`);
