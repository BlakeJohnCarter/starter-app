/**
 * Builds docs/api/openapi.json (Swagger 2.0) and docs/api/index.html (Swagger UI).
 *   - REST: fetched from the LOCAL PostgREST, so it is exactly what the migrations produce, then cut down
 *     to the operations the `authenticated` role holds a grant for (PostgREST lists every verb on every table).
 *   - Edge functions: described here, request bodies generated from the shared zod schemas.
 *   - Every operation gets "x-access" (who may call it) and, where the matrix applies, "x-permissions".
 *     The rules live in scripts/docs/openapi.ts; an undocumented table or function fails the build.
 * Run after every migration: `npm run docs:api`. CI fails if the committed file is stale.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { inviteInputSchema } from "../../supabase/functions/_shared/domain/notes.ts";
import { ADMIN_PERMISSIONS, PERMISSIONS, type Permission } from "../../supabase/functions/_shared/domain/permissions.ts";
import { annotate, grantsFrom, pruneToGrants, type ColumnPrivilege, type Operation, type Spec } from "./openapi.ts";

const status = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as Record<string, string>;
// Describe the API as a SIGNED-IN USER sees it (not the service role): a throwaway user.
const admin = createClient(status.API_URL!, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const email = `openapi-${Date.now()}@docs.local`;
const created = await admin.auth.admin.createUser({ email, password: "docs-password-123", email_confirm: true });
if (created.error) throw created.error;
const user = createClient(status.API_URL!, status.PUBLISHABLE_KEY!, { auth: { persistSession: false } });
const { data: signIn, error } = await user.auth.signInWithPassword({ email, password: "docs-password-123" });
if (error) throw error;
const res = await fetch(`${status.API_URL}/rest/v1/`, {
  headers: { apikey: status.PUBLISHABLE_KEY!, Authorization: `Bearer ${signIn.session.access_token}`, Accept: "application/openapi+json" },
});
await admin.auth.admin.deleteUser(created.data.user.id);
if (!res.ok) throw new Error(`PostgREST returned ${res.status}`);
const spec = (await res.json()) as Spec;

// What the signed-in role may really do, read from the local database's grants (column-level included).
const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(readFileSync("supabase/config.jsonc", "utf8"))?.[1];
if (!projectId) throw new Error("No project_id in supabase/config.jsonc");
const PRIVILEGES_SQL = `select json_build_object(
  'columns', (select coalesce(json_agg(json_build_object('table', c.relname, 'column', a.attname,
      'select', has_column_privilege('authenticated', c.oid, a.attnum, 'SELECT'),
      'insert', has_column_privilege('authenticated', c.oid, a.attnum, 'INSERT'),
      'update', has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')) order by c.relname, a.attnum), '[]')
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p') and a.attnum > 0 and not a.attisdropped),
  'deletable', (select coalesce(json_agg(c.relname), '[]') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'p') and has_table_privilege('authenticated', c.oid, 'DELETE')),
  'executable', (select coalesce(json_agg(p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE')))`;
const privileges = JSON.parse(
  execFileSync("docker", ["exec", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-At", "-c", PRIVILEGES_SQL], { encoding: "utf8" }),
) as { columns: ColumnPrivilege[]; deletable: string[]; executable: string[] };
const removed = pruneToGrants(spec, grantsFrom(privileges.columns, privileges.deletable), privileges.executable);
annotate(spec);
for (const verbs of Object.values(spec.paths)) for (const op of Object.values(verbs)) op.security = [{ apikey: [], bearer: [] }];

Object.assign(spec, {
  host: "<project-ref>.supabase.co",
  basePath: "/rest/v1",
  schemes: ["https"],
  info: { title: "Starter App API", version: "0.1.0", description: "PostgREST is the API; RLS is the authorization. See docs/access-matrix.md. Lists only what a signed-in user holds a grant for; `x-access` on each operation says who may call it. File bytes go through Supabase Storage (`/storage/v1`, private bucket `attachments`, policies in docs/decisions/0006-storage-paths.md), which is Supabase's own API and not listed here." },
  securityDefinitions: {
    apikey: { type: "apiKey", in: "header", name: "apikey", description: "Publishable key" },
    bearer: { type: "apiKey", in: "header", name: "Authorization", description: "Bearer <user access token>" },
  },
});

const schema = (s: z.ZodType) => z.toJSONSchema(s, { target: "draft-4" });
const who = (p: Permission) => [...PERMISSIONS[p], ...(ADMIN_PERMISSIONS.includes(p) ? ["admin"] : [])];
// Every edge function answers JSON from _shared/http.ts: { success: true, ... } or { success: false, error, code }.
const failure = { type: "object", required: ["success", "error"], properties: { success: { type: "boolean", enum: [false] }, error: { type: "string" }, code: { type: "string" }, requestId: { type: "string" } } };
const fails = (codes: Record<number, string>) =>
  Object.fromEntries(Object.entries(codes).map(([status, description]) => [status, { description, schema: failure }]));
// Like annotate() does for REST, the access sentence also goes in the description, which Swagger UI shows.
const edge = (op: Operation): Record<string, Operation> => ({
  post: { tags: ["Edge functions"], ...op, description: `${op.description}\n\n${op["x-access"]}` },
});

spec.paths["/functions/v1/invitations"] = edge({
  summary: "Invite someone to a workspace by email",
  description: "Absolute path (not under /rest/v1). Creates a pending invitation and emails a single-use link; the invitee joins with rpc/accept_invitation. Answers the same whether or not the email has an account. Rate limited: 20 per owner per hour.",
  "x-access": `Requires **members.manage**: ${who("members.manage").join(", ")}.`,
  "x-permissions": { permission: "members.manage", roles: who("members.manage") },
  security: [{ apikey: [], bearer: [] }],
  parameters: [{ in: "body", name: "body", required: true, schema: schema(inviteInputSchema) }],
  responses: {
    201: {
      description: "Invitation created",
      schema: { type: "object", properties: { success: { type: "boolean", enum: [true] }, invited: { type: "boolean" }, emailed: { type: "boolean", description: "False when no email provider is configured (local)" }, expiresInDays: { type: "integer" } } },
    },
    ...fails({ 400: "Invalid input", 401: "Not signed in", 403: "Not an owner", 405: "Not POST", 409: "Already a member", 429: "Rate limited", 500: "Unexpected error (logged with requestId)" }),
  },
});
spec.paths["/functions/v1/mcp"] = edge({
  summary: "MCP server (Streamable HTTP, JSON-RPC). See docs/mcp.md",
  description: "Tools act as the caller; RLS applies. 401 with WWW-Authenticate when no token. Rate limited: 120 requests per user per minute.",
  "x-access": "Any signed-in user; each tool is limited by the same permissions as the REST call it makes.",
  security: [{ bearer: [] }],
  parameters: [{ in: "body", name: "body", required: true, schema: { type: "object", description: "JSON-RPC 2.0 message" } }],
  responses: {
    200: { description: "JSON-RPC response", schema: { type: "object", required: ["jsonrpc"], properties: { jsonrpc: { type: "string", enum: ["2.0"] }, id: {}, result: { type: "object" }, error: { type: "object" } } } },
    ...fails({ 401: "No or invalid token", 429: "Rate limited" }),
  },
});
spec.paths["/functions/v1/attachments-cleanup"] = edge({
  summary: "Remove storage objects whose attachment rows were deleted (scheduled job)",
  description: "Empties storage_deletion_queue in batches of 100. See docs/operations.md.",
  "x-access": "Service role only: send the service role key as the bearer token.",
  security: [{ bearer: [] }],
  responses: {
    200: { description: "Batch removed", schema: { type: "object", properties: { success: { type: "boolean", enum: [true] }, removed: { type: "integer" } } } },
    ...fails({ 403: "Not the service role", 405: "Not POST" }),
  },
});

mkdirSync("docs/api", { recursive: true });
writeFileSync("docs/api/openapi.json", `${JSON.stringify(spec, null, 2)}\n`);
writeFileSync(
  "docs/api/index.html",
  `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Starter App API</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" /></head>
<body><div id="swagger"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: "./openapi.json", dom_id: "#swagger" });</script>
</body></html>
`,
);
console.log(`docs/api/openapi.json: ${Object.keys(spec.paths).length} paths. Left out (no grant for signed-in users): ${removed.length} operations.`);
