/**
 * Test actors: one signed-in client per role, plus anon. Created fresh per test file
 * through the Auth admin API (unique emails, so runs never collide).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { inject } from "vitest";
import type { WorkspaceRole } from "../../../supabase/functions/_shared/domain/permissions.ts";
import type { Database } from "../../../src/lib/database.types.ts";

export type Db = SupabaseClient<Database>;
export const ACTORS = ["owner", "editor", "viewer", "outsider", "admin", "anon"] as const;
export type Actor = (typeof ACTORS)[number];

export interface World {
  service: Db;
  clients: Record<Actor, Db>;
  userIds: Record<Exclude<Actor, "anon">, string>;
  tokens: Record<Exclude<Actor, "anon">, string>;
  workspaceId: string;
  roleOf: (actor: Actor) => WorkspaceRole | null;
}

const PASSWORD = "test-password-123";
const cfg = () => inject("supabase");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const serviceClient = (): Db => createClient<Database>(cfg().url, cfg().secretKey, opts);
export const anonClient = (): Db => createClient<Database>(cfg().url, cfg().publishableKey, opts);
export const functionsUrl = (name: string) => `${cfg().url}/functions/v1/${name}`;
export const publishableKey = () => cfg().publishableKey;

async function makeUser(service: Db, label: string) {
  const email = `${label}-${crypto.randomUUID().slice(0, 8)}@test.local`;
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  const client = anonClient();
  const session = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (session.error) throw session.error;
  return { id: data.user.id, email, client, token: session.data.session.access_token };
}

export async function buildWorld(): Promise<World> {
  const service = serviceClient();
  const users = Object.fromEntries(
    await Promise.all((["owner", "editor", "viewer", "outsider", "admin"] as const).map(async (a) => [a, await makeUser(service, a)])),
  ) as Record<Exclude<Actor, "anon">, Awaited<ReturnType<typeof makeUser>>>;

  const { data: workspaceId, error } = await users.owner.client.rpc("create_workspace", { name: "Test workspace" });
  if (error) throw error;
  await check(service.from("workspace_members").insert([
    { workspace_id: workspaceId, user_id: users.editor.id, role: "editor" },
    { workspace_id: workspaceId, user_id: users.viewer.id, role: "viewer" },
  ]));
  await check(service.from("user_roles").insert({ user_id: users.admin.id, role: "admin" }));

  const roles: Partial<Record<Actor, WorkspaceRole>> = { owner: "owner", editor: "editor", viewer: "viewer" };
  const pick = <K extends keyof (typeof users)["owner"]>(k: K) =>
    Object.fromEntries(Object.entries(users).map(([a, u]) => [a, u[k]]));
  return {
    service,
    clients: { ...(pick("client") as Record<Exclude<Actor, "anon">, Db>), anon: anonClient() },
    userIds: pick("id") as World["userIds"],
    tokens: pick("token") as World["tokens"],
    workspaceId,
    roleOf: (actor) => roles[actor] ?? null,
  };
}

export async function check<T extends { error: { message: string } | null }>(p: PromiseLike<T>): Promise<T> {
  const res = await p;
  if (res.error) throw new Error(res.error.message);
  return res;
}
