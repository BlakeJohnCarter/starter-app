/** Seeds users and a workspace through the local Supabase admin API, one fresh set per test. */
import { execFileSync } from "node:child_process";
import { test as base, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as Record<string, string>;
if (!status.API_URL?.startsWith("http://127.0.0.1")) throw new Error("E2E only runs against local Supabase");

const service = createClient(status.API_URL, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
export const PASSWORD = "test-password-123";

export async function createUser(label: string) {
  const email = `${label}-${crypto.randomUUID().slice(0, 8)}@test.local`;
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  return { id: data.user.id, email };
}

export async function seedWorkspace(name: string, members: { id: string; role: "owner" | "editor" | "viewer" }[]) {
  const owner = members.find((m) => m.role === "owner")!;
  const { data, error } = await service.from("workspaces").insert({ name, created_by: owner.id }).select("id").single();
  if (error) throw error;
  await service.from("workspace_members").insert(members.map((m) => ({ workspace_id: data.id, user_id: m.id, role: m.role })));
  await service.from("notes").insert({ workspace_id: data.id, title: "Seeded note", body: "Hello", created_by: owner.id });
  return data.id as string;
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Workspaces" }).waitFor();
}

/** A pending invitation with a known token (the real token only ever travels by email). */
export async function seedInvitation(workspaceId: string, email: string, invitedBy: string, role: "viewer" | "editor" = "viewer") {
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const token_hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data, error } = await service.from("invitations")
    .insert({ workspace_id: workspaceId, email: email.toLowerCase(), role, invited_by: invitedBy, token_hash }).select("id").single();
  if (error) throw error;
  return { id: data.id as string, token };
}

/** The REST endpoint and public key the app itself uses, for tests that act through the app's session. */
export const rest = { url: `${status.API_URL}/rest/v1`, key: (status.PUBLISHABLE_KEY ?? status.ANON_KEY)! };

/** Reads a note straight from the database, bypassing RLS, to check what really changed. */
export async function readNote(workspaceId: string) {
  const { data, error } = await service.from("notes").select("id, title").eq("workspace_id", workspaceId).limit(1).single();
  if (error) throw error;
  return data;
}

export const test = base;
export { expect } from "@playwright/test";
