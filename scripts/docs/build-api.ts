/**
 * Builds docs/api/openapi.json (Swagger 2.0) and docs/api/index.html (Swagger UI).
 *   - REST: fetched from the LOCAL PostgREST, so it is exactly what the migrations produce.
 *   - Edge functions: described here, request bodies generated from the shared zod schemas.
 *   - Each path gets "x-permissions": who may call it, from permissions.ts.
 * Run after every migration: `npm run docs:api`. CI fails if the committed file is stale.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { inviteInputSchema } from "../../supabase/functions/_shared/domain/notes.ts";
import { ADMIN_PERMISSIONS, PERMISSIONS, type Permission } from "../../supabase/functions/_shared/domain/permissions.ts";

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
type Operation = { description?: string; security?: unknown; "x-permissions"?: unknown; [key: string]: unknown };
type Spec = { paths: Record<string, Record<string, Operation>>; [key: string]: unknown };
const spec = (await res.json()) as Spec;

// Which permission guards which verb on which resource. Keep in step with the RLS policies.
const resourcePermissions: Record<string, Partial<Record<string, Permission>>> = {
  "/workspaces": { get: "workspace.read", patch: "workspace.update", delete: "workspace.delete" },
  "/workspace_members": { get: "members.read", post: "members.manage", patch: "members.manage", delete: "members.manage" },
  "/notes": { get: "notes.read", post: "notes.create", patch: "notes.update", delete: "notes.delete" },
};
const who = (p: Permission) => [...PERMISSIONS[p], ...(ADMIN_PERMISSIONS.includes(p) ? ["admin"] : [])];

for (const [path, verbs] of Object.entries(spec.paths)) {
  for (const [verb, op] of Object.entries(verbs)) {
    const permission = resourcePermissions[path]?.[verb];
    if (permission) {
      op["x-permissions"] = { permission, roles: who(permission) };
      op.description = `${op.description ?? ""}\n\nRequires **${permission}**: ${who(permission).join(", ")}.`.trim();
    }
    op.security = [{ apikey: [], bearer: [] }];
  }
  if (verbs.post && path.startsWith("/rpc/")) verbs.post.description ??= "Database function. Callable by signed-in users.";
}

Object.assign(spec, {
  host: "<project-ref>.supabase.co",
  basePath: "/rest/v1",
  schemes: ["https"],
  info: { title: "Starter App API", version: "0.1.0", description: "PostgREST is the API; RLS is the authorization. See docs/access-matrix.md." },
  securityDefinitions: {
    apikey: { type: "apiKey", in: "header", name: "apikey", description: "Publishable key" },
    bearer: { type: "apiKey", in: "header", name: "Authorization", description: "Bearer <user access token>" },
  },
});

const schema = (s: z.ZodType) => z.toJSONSchema(s, { target: "draft-4" });
spec.paths["/functions/v1/invitations"] = {
  post: {
    tags: ["Edge functions"],
    summary: "Invite someone to a workspace by email",
    description: "Absolute path (not under /rest/v1). Requires **members.manage**: owner. Creates a pending invitation and emails a single-use link; the invitee joins with rpc/accept_invitation. Answers the same whether or not the email has an account. Rate limited: 20 per owner per hour.",
    "x-permissions": { permission: "members.manage", roles: who("members.manage") },
    security: [{ apikey: [], bearer: [] }],
    parameters: [{ in: "body", name: "body", required: true, schema: schema(inviteInputSchema) }],
    responses: { 201: { description: "Invitation created" }, 400: { description: "Invalid input" }, 401: { description: "Not signed in" }, 403: { description: "Not an owner" }, 405: { description: "Not POST" }, 409: { description: "Already a member" }, 429: { description: "Rate limited" } },
  },
};
spec.paths["/functions/v1/mcp"] = {
  post: {
    tags: ["Edge functions"],
    summary: "MCP server (Streamable HTTP, JSON-RPC). See docs/mcp.md",
    description: "Tools act as the caller; RLS applies. 401 with WWW-Authenticate when no token. Rate limited: 120 requests per user per minute.",
    security: [{ bearer: [] }],
    parameters: [{ in: "body", name: "body", required: true, schema: { type: "object", description: "JSON-RPC 2.0 message" } }],
    responses: { 200: { description: "JSON-RPC response" }, 401: { description: "No or invalid token" }, 429: { description: "Rate limited" } },
  },
};
spec.paths["/functions/v1/attachments-cleanup"] = {
  post: {
    tags: ["Edge functions"],
    summary: "Remove storage objects whose attachment rows were deleted (scheduled job)",
    description: "Service role only: send the service role key as the bearer token. Empties storage_deletion_queue in batches of 100. See docs/operations.md.",
    security: [{ bearer: [] }],
    responses: { 200: { description: "Batch removed" }, 403: { description: "Not the service role" } },
  },
};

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
console.log(`docs/api/openapi.json: ${Object.keys(spec.paths).length} paths`);
