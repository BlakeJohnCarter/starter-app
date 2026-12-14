/**
 * The committed Swagger (docs/api/openapi.json) describes the API a signed-in user actually has: only
 * operations the `authenticated` role holds a privilege for, each saying who may call it, each database
 * function and edge function answering with a described body. Reads the committed file, so it runs
 * without the local stack; CI's "Swagger is up to date" step proves the file matches the database.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Op = { responses?: Record<string, { schema?: unknown }>; [key: string]: unknown };
type Spec = { paths: Record<string, Record<string, Op>>; definitions?: Record<string, { properties?: Record<string, unknown> }> };

const VERBS = ["get", "post", "patch", "delete", "put", "head"];
const committed = JSON.parse(readFileSync("docs/api/openapi.json", "utf8")) as Spec;
const operations = Object.entries(committed.paths).flatMap(([path, verbs]) =>
  Object.entries(verbs)
    .filter(([verb]) => VERBS.includes(verb))
    .map(([verb, op]) => ({ path, verb, op })),
);

describe("committed docs/api/openapi.json", () => {
  it("lists no table a signed-in user has no grant on", () => {
    const internal = ["/audit_log", "/rate_limits", "/rate_limit_buckets", "/storage_deletion_queue"];
    expect(Object.keys(committed.paths).filter((p) => internal.includes(p))).toEqual([]);
  });

  it("lists no write the grants refuse", () => {
    const refused = ["post /workspace_members", "post /workspaces", "post /invitations", "patch /invitations",
      "post /profiles", "delete /profiles", "post /role_permissions", "post /user_roles", "patch /note_attachments"];
    expect(operations.map((o) => `${o.verb} ${o.path}`).filter((o) => refused.includes(o))).toEqual([]);
  });

  it("says who may call every operation", () => {
    expect(operations.filter((o) => typeof o.op["x-access"] !== "string").map((o) => `${o.verb} ${o.path}`)).toEqual([]);
  });

  it("describes the success body of every database function and edge function", () => {
    const missing = operations
      .filter((o) => o.path.startsWith("/rpc/") || o.path.startsWith("/functions/"))
      .filter((o) => !Object.values(o.op.responses ?? {}).some((r) => r.schema))
      .map((o) => `${o.verb} ${o.path}`);
    expect(missing).toEqual([]);
  });

  it("resolves every $ref", () => {
    const text = JSON.stringify(committed);
    const dangling = [...text.matchAll(/"\$ref":"#\/(\w+)\/([^"]+)"/g)]
      .filter(([, section, name]) => !(name! in ((committed as unknown as Record<string, Record<string, unknown>>)[section!] ?? {})))
      .map(([, section, name]) => `${section}/${name}`);
    expect([...new Set(dangling)]).toEqual([]);
  });

  it("never documents the invitation token hash as readable", () => {
    expect(Object.keys(committed.definitions?.invitations?.properties ?? {})).not.toContain("token_hash");
  });
});
