/** Edge functions over HTTP, per role. Needs `npm run functions:serve` running. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, functionsUrl, publishableKey, serviceClient, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

// Locally, the Supabase CLI's gateway (Kong) runs its `cors` plugin with default settings on /functions/v1/,
// so every response through it says "Access-Control-Allow-Origin: *" whatever the function sent. The hosted
// gateway does not. So the allow-list rules (echo only listed origins, never "*") are unit tested in
// supabase/functions/_shared/domain/cors.test.ts, and docs/deploy.md has a curl check against a hosted project.
describe("CORS", () => {
  it("never reflects an unlisted origin back", async () => {
    const evil = await fetch(functionsUrl("invitations"), { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(evil.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
  });
});

async function invite(token: string | null, body: unknown) {
  const res = await fetch(functionsUrl("invitations"), {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: publishableKey(), Authorization: `Bearer ${token ?? publishableKey()}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as { success?: boolean; code?: string } };
}

async function newUserEmail() {
  const email = `invitee-${crypto.randomUUID().slice(0, 8)}@test.local`;
  await serviceClient().auth.admin.createUser({ email, password: "test-password-123", email_confirm: true });
  return email;
}

describe("POST /functions/v1/invitations", () => {
  it("owner: 201, and a pending invitation is created (membership waits for the invitee)", async () => {
    const email = await newUserEmail();
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email, role: "viewer" });
    expect(res).toMatchObject({ status: 201, body: { success: true } });
    const { data } = await serviceClient().from("invitations").select("id").eq("email", email);
    expect(data).toHaveLength(1);
  });

  it.each(["editor", "viewer", "outsider", "admin"] as const)("%s: 403", async (actor) => {
    const email = await newUserEmail();
    const res = await invite(world.tokens[actor], { workspaceId: world.workspaceId, email, role: "viewer" });
    expect(res).toMatchObject({ status: 403, body: { code: "forbidden" } });
  });

  it("anon: 401", async () => {
    const res = await invite(null, { workspaceId: world.workspaceId, email: "x@test.local", role: "viewer" });
    expect(res.status).toBe(401);
  });

  it("bad input: 400", async () => {
    const res = await invite(world.tokens.owner, { workspaceId: "nope", email: "x", role: "owner" });
    expect(res).toMatchObject({ status: 400, body: { code: "invalid_input" } });
  });

  it("unknown email: 201, the same answer as a known one (no account enumeration)", async () => {
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: "ghost@test.local", role: "viewer" });
    expect(res).toMatchObject({ status: 201, body: { success: true } });
  });

  it("GET: 405, and says which method is allowed", async () => {
    const res = await fetch(functionsUrl("invitations"), { headers: { apikey: publishableKey(), Authorization: `Bearer ${world.tokens.owner}` } });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("every response carries a request id for log correlation", async () => {
    const res = await fetch(functionsUrl("invitations"), { method: "POST", headers: { apikey: publishableKey(), Authorization: `Bearer ${world.tokens.owner}` }, body: "{}" });
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});
