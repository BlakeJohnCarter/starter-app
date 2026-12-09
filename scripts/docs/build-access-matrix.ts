/**
 * Writes the generated table in docs/access-matrix.md from permissions.ts.
 * Only the part between the GENERATED markers is replaced; the rules around it are hand-written.
 * `--check` exits 1 if the file is stale (CI).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ADMIN_PERMISSIONS, PERMISSIONS, WORKSPACE_ROLES, type Permission } from "../../supabase/functions/_shared/domain/permissions.ts";

const FILE = "docs/access-matrix.md";
const START = "<!-- GENERATED:matrix START (npm run docs:matrix) -->";
const END = "<!-- GENERATED:matrix END -->";

const columns = [...[...WORKSPACE_ROLES].reverse(), "admin", "outsider", "anon"] as const;
const allowed = (permission: Permission, column: (typeof columns)[number]) => {
  if (column === "admin") return ADMIN_PERMISSIONS.includes(permission);
  if (column === "outsider" || column === "anon") return false;
  return (PERMISSIONS[permission] as readonly string[]).includes(column);
};

const header = `| Permission | ${columns.join(" | ")} |\n|---|${columns.map(() => ":-:").join("|")}|`;
const rows = (Object.keys(PERMISSIONS) as Permission[]).map(
  (p) => `| \`${p}\` | ${columns.map((c) => (allowed(p, c) ? "✅" : "—")).join(" | ")} |`,
);
const table = `${START}\n${header}\n${rows.join("\n")}\n${END}`;

const current = readFileSync(FILE, "utf8");
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const next = current.replace(new RegExp(`${escape(START)}[\\s\\S]*?${escape(END)}`), table);
if (process.argv.includes("--check")) {
  if (next !== current) {
    console.error(`${FILE} is stale. Run: npm run docs:matrix`);
    process.exit(1);
  }
  console.log(`${FILE} is up to date.`);
} else {
  writeFileSync(FILE, next);
  console.log(`Wrote ${FILE}`);
}
