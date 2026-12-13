import { corsHeaders } from "./cors.ts";

/** Every edge function answers { success, error?, ...data } with a real HTTP status. */
export function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } });
}

export const ok = (data: Record<string, unknown> = {}) => json(200, { success: true, ...data });
/** 201: a resource was created. */
export const created = (data: Record<string, unknown> = {}) => json(201, { success: true, ...data });
/** 405 with the Allow header HTTP requires, e.g. methodNotAllowed("POST"). */
export const methodNotAllowed = (allow: string) =>
  json(405, { success: false, error: "Method not allowed", code: "method_not_allowed" }, { Allow: allow });
export const fail = (status: number, error: string, code?: string) =>
  json(status, { success: false, error, ...(code ? { code } : {}) });

/** One JSON line per event, so logs can be searched by request id in the Supabase dashboard. */
export function log(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}) {
  console[level === "info" ? "log" : level](JSON.stringify({ level, event, ...fields, at: new Date().toISOString() }));
}

export interface RequestContext {
  requestId: string;
}

/**
 * Wrap every edge function in this. It answers CORS preflight, stamps x-request-id, nosniff and
 * (unless the handler chose one) Cache-Control: no-store on every response, logs one line per request (no bodies, no tokens), and turns a thrown error into a
 * 500 with the request id instead of a stack trace.
 */
export function withHandler(name: string, handler: (req: Request, ctx: RequestContext) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const started = Date.now();
    let res: Response;
    if (req.method === "OPTIONS") {
      res = new Response("ok");
    } else {
      try {
        res = await handler(req, { requestId });
      } catch (error) {
        log("error", "unhandled", { fn: name, requestId, message: error instanceof Error ? error.message : String(error) });
        res = json(500, { success: false, error: "Something went wrong", code: "internal", requestId });
      }
    }
    // Responses from libraries can have immutable headers; copy into a fresh Response.
    const headers = new Headers(res.headers);
    Object.entries(corsHeaders(req)).forEach(([k, v]) => headers.set(k, v));
    headers.set("x-request-id", requestId);
    // ASVS V3.4.4 and V14.3.2 on every response, the preflight and handler-built ones included.
    headers.set("X-Content-Type-Options", "nosniff");
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
    log("info", "request", { fn: name, requestId, method: req.method, status: res.status, ms: Date.now() - started });
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  };
}

/** Constant-time string comparison for secrets. */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
