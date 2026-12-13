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
