/** CLI for scripts/security/controls.ts: `npm run security:controls`. */
import { existsSync, readFileSync } from "node:fs";
import { checkControls, parseAsvsCsv, type ControlMap } from "./controls.ts";

const reqs = parseAsvsCsv(readFileSync("security/asvs/asvs-5.0.0-en.csv", "utf8"));
const map = JSON.parse(readFileSync("security/asvs-controls.json", "utf8")) as ControlMap;
const { errors, summary } = checkControls(reqs, map, {
  exists: (p) => existsSync(p),
  read: (p) => readFileSync(p, "utf8"),
});

const counts = Object.entries(summary.byStatus).map(([s, n]) => `${s} ${n}`).join(", ");
if (errors.length) {
  console.error(`ASVS control map: ${errors.length} problem(s)\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`ASVS control map OK: ${summary.inScope} in-scope requirements (L${map.target}); ${counts}`);
