// Browsers call edge functions cross-origin. Set ALLOWED_ORIGINS (comma-separated) per environment
// (docs/deploy.md). Never "*". The rules live in domain/cors.ts so they are unit tested.
import { allowOriginFor, parseAllowedOrigins } from "./domain/cors.ts";

export function corsHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, mcp-protocol-version, mcp-session-id",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "x-request-id",
    Vary: "Origin",
  };
  const allowOrigin = allowOriginFor(req.headers.get("Origin"), parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS")));
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  return headers;
}
