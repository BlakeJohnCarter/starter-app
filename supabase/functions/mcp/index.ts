// Remote MCP server (Streamable HTTP, stateless). URL: <project>/functions/v1/mcp
// Auth: the caller's Supabase access token as a Bearer token. The client acts AS that user,
// so RLS is the only authorization. See docs/mcp.md (incl. OAuth for third-party clients).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { corsHeaders } from "../_shared/cors.ts";
import { fail, preflight } from "../_shared/http.ts";
import { registerTools } from "../_shared/mcp/tools.ts";
import { requireUser, userClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const db = userClient(req);
  if (!(await requireUser(db))) {
    const res = fail(401, "Send your access token as: Authorization: Bearer <token>", "unauthenticated");
    res.headers.set("WWW-Authenticate", 'Bearer realm="mcp"');
    return res;
  }

  const server = new McpServer({ name: "starter-app", version: "0.1.0" });
  registerTools(server, db);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);

  const res = await transport.handleRequest(req);
  Object.entries(corsHeaders).forEach(([k, v]) => res.headers.set(k, v));
  return res;
});
