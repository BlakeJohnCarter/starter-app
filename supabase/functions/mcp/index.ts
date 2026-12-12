// Remote MCP server (Streamable HTTP, stateless). URL: <project>/functions/v1/mcp
// Auth: the caller's Supabase access token as a Bearer token. The client acts AS that user,
// so RLS is the only authorization. See docs/mcp.md (incl. OAuth for third-party clients).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { fail, withHandler } from "../_shared/http.ts";
import { registerTools } from "../_shared/mcp/tools.ts";
import { requireUser, userClient } from "../_shared/supabase.ts";

/** Requests per user per minute. An agent in a loop should hit this, not the database. */
const MCP_PER_MINUTE = 120;

Deno.serve(withHandler("mcp", async (req) => {
  const db = userClient(req);
  if (!(await requireUser(db))) {
    const res = fail(401, "Send your access token as: Authorization: Bearer <token>", "unauthenticated");
    res.headers.set("WWW-Authenticate", 'Bearer realm="mcp"');
    return res;
  }

  const { data: allowed, error: rateError } = await db.rpc("consume_rate_limit", { bucket: "mcp", max_hits: MCP_PER_MINUTE, window_seconds: 60 });
  if (rateError) throw new Error(`rate limit check failed: ${rateError.message}`); // 500, not a fake 429
  if (!allowed) return fail(429, "Too many requests. Slow down.", "rate_limited");

  const server = new McpServer({ name: "starter-app", version: "0.1.0" });
  registerTools(server, db);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return await transport.handleRequest(req);
}));
