/** CLI: npm run security:functions */
import { readdirSync, readFileSync } from "node:fs";
import { checkEdgeFunction } from "./edge-authz.ts";

const dir = "supabase/functions";
let bad = 0;
for (const name of readdirSync(dir).filter((n) => !n.startsWith("_") && !n.includes("."))) {
  for (const p of checkEdgeFunction(readFileSync(`${dir}/${name}/index.ts`, "utf8"))) { console.error(`${name}: ${p}`); bad++; }
}
if (bad) process.exit(1);
console.log("Edge functions OK: every one checks its caller and authorizes before the service role");
