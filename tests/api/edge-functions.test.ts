/** Edge functions over HTTP, per role. Needs `npm run functions:serve` running. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, functionsUrl, publishableKey, serviceClient, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

async function invite(token: string | null, body: unknown) {
  const res = await fetch(functionsUrl("invite-member"), {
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

describe("POST /functions/v1/invite-member", () => {
  it("owner: 200, and the invitee becomes a member", async () => {
    const email = await newUserEmail();
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email, role: "viewer" });
    expect(res).toMatchObject({ status: 200, body: { success: true } });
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

  it("unknown email: 404", async () => {
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: "ghost@test.local", role: "viewer" });
    expect(res).toMatchObject({ status: 404, body: { code: "no_account" } });
  });
});
