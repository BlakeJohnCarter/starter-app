/**
 * Generated files (issue #14): src/lib/database.types.ts and docs/api come from the local database, so a
 * migration that changes the schema without regenerating them fails CI. These helpers decide when a change
 * needs `npm run gen` and what to tell the agent when the files are stale. Pure, unit-tested.
 */
export const GENERATED = ["src/lib/database.types.ts", "docs/api"];

/** Inputs to the generated files: schema, auth/API config, the shared schemas Swagger is built from. */
const INPUTS = [
  /^supabase\/migrations\//,
  /^supabase\/config\./,
  /^supabase\/seed\.sql$/,
  /^supabase\/functions\/_shared\/domain\//,
  /^scripts\/docs\/build-api\.ts$/,
  /^src\/lib\/database\.types\.ts$/,
  /^docs\/api\//,
];

export function affectsGenerated(files: string[]): boolean {
  return files.some((f) => INPUTS.some((r) => r.test(f)));
}

export function staleMessage(stale: string[], patch: string): string {
  return [
    `Generated files are out of date: ${stale.join(", ")}.`,
    "Run `npm run gen` (needs the local stack: `npm run stack -- --db-only`) and commit the result.",
    `Or apply what CI or this check generated: git apply ${patch}`,
    "Never edit these files by hand.",
  ].join("\n");
}

/**
 * Compare migration files with the versions the running database has applied. Generating from a database on
 * other migrations would write wrong types, so gen.ts refuses unless both lists are empty.
 */
export function migrationDrift(files: string[], applied: string[]): { missing: string[]; extra: string[] } {
  const onDisk = files.map((f) => /^(\d+)_.*\.sql$/.exec(f)?.[1]).filter((v): v is string => Boolean(v));
  const inDb = new Set(applied);
  const disk = new Set(onDisk);
  return { missing: onDisk.filter((v) => !inDb.has(v)).sort(), extra: applied.filter((v) => !disk.has(v)).sort() };
}

/** Files whose content differs between two snapshots (path to content), so uncommitted but correct files pass. */
export function changedBy(before: Map<string, string>, after: Map<string, string>): string[] {
  const paths = new Set([...before.keys(), ...after.keys()]);
  return [...paths].filter((p) => before.get(p) !== after.get(p)).sort();
}
