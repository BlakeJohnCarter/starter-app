// Browsers call edge functions cross-origin. Only origins in ALLOWED_ORIGINS (comma-separated)
// are echoed back; anything else gets no Allow-Origin header, so the browser blocks it.
// Defaults to the local dev server. Set it per environment (docs/deploy.md). Never "*".
const DEFAULT_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173";

export function allowedOrigins(): string[] {
  return (Deno.env.get("ALLOWED_ORIGINS") ?? DEFAULT_ORIGINS).split(",").map((o) => o.trim()).filter((o) => o && o !== "*");
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, mcp-protocol-version, mcp-session-id",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "x-request-id",
    Vary: "Origin",
  };
  if (origin && allowedOrigins().includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
