import { corsHeaders } from "./cors.ts";

/** Every edge function answers { success, error?, ...data } with a real HTTP status. */
export function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export const ok = (data: Record<string, unknown> = {}) => json(200, { success: true, ...data });
export const fail = (status: number, error: string, code?: string) =>
  json(status, { success: false, error, ...(code ? { code } : {}) });

export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: corsHeaders }) : null;
}
