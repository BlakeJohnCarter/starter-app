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

export const test = base;
export { expect } from "@playwright/test";
