// Pure CORS rules, shared by every edge function and unit tested in Node (cors.test.ts).
// Only origins in the allow-list are echoed; anything else gets no Allow-Origin, so the browser blocks it.
export const DEFAULT_ALLOWED_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173";

export function parseAllowedOrigins(raw: string | undefined): string[] {
  return (raw ?? DEFAULT_ALLOWED_ORIGINS).split(",").map((o) => o.trim()).filter((o) => o && o !== "*");
}

export function allowOriginFor(origin: string | null, allowed: string[]): string | null {
  return origin && allowed.includes(origin) ? origin : null;
}
