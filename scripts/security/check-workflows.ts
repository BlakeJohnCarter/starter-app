/** CLI: npm run security:workflows */
import { readdirSync, readFileSync } from "node:fs";
import { checkWorkflow } from "./workflows.ts";

const dir = ".github/workflows";
let bad = 0;
for (const f of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
  for (const p of checkWorkflow(readFileSync(`${dir}/${f}`, "utf8"))) { console.error(`${f}: ${p}`); bad++; }
}
if (bad) process.exit(1);
console.log("Workflows OK: actions pinned to SHAs, permissions declared");
