import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Permission } from "./domain/permissions.ts";

const url = () => Deno.env.get("SUPABASE_URL")!;

/**
 * A client that acts AS THE CALLER: their JWT is forwarded, so RLS decides.
 * Use this for anything the caller could do themselves. Default choice.
 */
export function userClient(req: Request): SupabaseClient {
  return createClient(url(), Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
}

/**
 * Bypasses RLS. Only for steps the caller cannot do (look up a user by email, send mail)
 * and ONLY after the caller's permission was checked with authorizeCaller().
 */
export function serviceClient(): SupabaseClient {
  return createClient(url(), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
}

export async function requireUser(client: SupabaseClient) {
  const { data, error } = await client.auth.getUser();
  return error || !data.user ? null : data.user;
}

/**
 * Asks the DATABASE whether the caller holds `permission` in `workspaceId` (`public.authorize()`, which reads
 * membership live). Typed, so a misspelt permission does not compile. `npm run security:functions` rejects
 * a raw rpc("authorize") and any serviceClient() reached before this call.
 */
export async function authorizeCaller(caller: SupabaseClient, workspaceId: string, permission: Permission): Promise<boolean> {
  const { data, error } = await caller.rpc("authorize", { workspace_id: workspaceId, permission });
  return !error && data === true;
}
