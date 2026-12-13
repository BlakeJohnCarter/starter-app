/**
 * Regenerate every generated file in one command (issue #14), instead of finding stale ones one CI run at a time.
 *   npm run gen                      types + Swagger (need the local stack) + access matrix
 *   npm run gen:check                regenerate types + Swagger, exit 1 if that changed them (patch in logs/)
 *   gen.ts --check --if-affected B   the same, but only when the branch since B touches their inputs (Stop hook)
 * Exit codes: 0 up to date or not affected, 1 stale (already regenerated in the working tree), 3 no local stack.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { GENERATED, affectsGenerated, staleMessage } from "./generated-lib.ts";

const args = process.argv.slice(2);
const check = args.includes("--check");
const base = args.includes("--if-affected") ? args[args.indexOf("--if-affected") + 1] : undefined;
const PATCH = "logs/generated.patch";
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).split("\n").filter(Boolean);

if (base) {
  const changed = [...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")];
  if (!affectsGenerated(changed)) process.exit(0);
}

const status = spawnSync("npx", ["--no-install", "supabase", "status", "-o", "json"], { encoding: "utf8" });
if (status.status !== 0) {
  console.error(
    "Generated files may be stale: this change touches their inputs, and the local stack isn't running to regenerate them.\n" +
      "Start it with `npm run stack -- --db-only`, then run `npm run gen` and commit. If no stack can run here, say so.",
  );
  process.exit(3);
}

const run = (cmd: string, a: string[]) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
// Write the types only once the CLI succeeded, so a failure never leaves a truncated file.
writeFileSync("src/lib/database.types.ts", run("npx", ["--no-install", "supabase", "gen", "types", "--local", "--lang", "typescript"]));
run("node", ["--experimental-strip-types", "scripts/docs/build-api.ts"]);
if (!check) {
  run("node", ["--experimental-strip-types", "scripts/docs/build-access-matrix.ts"]);
  console.log(`Regenerated ${GENERATED.join(", ")} and docs/access-matrix.md.`);
  process.exit(0);
}

const stale = [...git("diff", "--name-only", "--", ...GENERATED), ...git("ls-files", "--others", "--exclude-standard", "--", ...GENERATED)];
if (stale.length === 0) {
  console.log("Generated files are up to date.");
  process.exit(0);
}
mkdirSync("logs", { recursive: true });
execFileSync("git", ["add", "--intent-to-add", "--", ...GENERATED]);
writeFileSync(PATCH, run("git", ["diff", "--", ...GENERATED]));
console.error(`${staleMessage(stale, PATCH)}\n(This check already regenerated them in the working tree.)`);
process.exit(1);
