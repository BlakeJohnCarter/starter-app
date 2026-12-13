/**
 * Invitations: membership needs the invitee's consent. An owner creates an invitation; only the person
 * holding the emailed token AND signed in with that exact email can turn it into a membership.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, functionsUrl, makeUser, publishableKey, seedInvitation, serviceClient, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

async function invite(token: string, body: unknown) {
  const res = await fetch(functionsUrl("invitations"), {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: publishableKey(), Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const isMember = async (userId: string) =>
  ((await world.service.from("workspace_members").select("user_id").eq("workspace_id", world.workspaceId).eq("user_id", userId)).data?.length ?? 0) === 1;

describe("inviting does not add anyone by itself", () => {
  it("an invite to an existing account creates a pending invitation, not a membership", async () => {
    const invitee = await makeUser(world.service, "invitee");
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: invitee.email, role: "viewer" });
    expect(res.status).toBe(201);
    expect(await isMember(invitee.id)).toBe(false);
    const { data } = await world.service.from("invitations").select("email, accepted_at").eq("workspace_id", world.workspaceId).eq("email", invitee.email);
    expect(data).toEqual([{ email: invitee.email, accepted_at: null }]);
  });

  it("answers the same for an email with no account, so it reveals nothing", async () => {
    const known = await makeUser(world.service, "known");
    const a = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: known.email, role: "viewer" });
    const b = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: `nobody-${crypto.randomUUID().slice(0, 8)}@test.local`, role: "viewer" });
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(Object.keys(a.body).sort()).toEqual(Object.keys(b.body).sort());
  });

  it("treats _ in an email literally: a look-alike pattern never matches another account", async () => {
    const id = crypto.randomUUID().slice(0, 8);
    const victim = await makeUser(world.service, `abcd${id}`);
    const pattern = victim.email.replace("abcd", "ab_d");
    await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: pattern, role: "viewer" });
    expect(await isMember(victim.id)).toBe(false);
    const { data } = await world.service.from("invitations").select("email").eq("email", victim.email);
    expect(data).toEqual([]);
  });

  it("stores emails lower-cased", async () => {
    const email = `MiXeD-${crypto.randomUUID().slice(0, 8)}@Test.Local`;
    await invite(world.tokens.owner, { workspaceId: world.workspaceId, email, role: "viewer" });
    const { data } = await world.service.from("invitations").select("email").eq("email", email.toLowerCase());
    expect(data).toHaveLength(1);
  });

  it("an owner cannot add a member directly over REST any more", async () => {
    const stranger = await makeUser(world.service, "stranger");
    const { error } = await world.clients.owner.from("workspace_members").insert({ workspace_id: world.workspaceId, user_id: stranger.id, role: "viewer" });
    expect(error).not.toBeNull();
    expect(await isMember(stranger.id)).toBe(false);
  });

  it("re-inviting an existing member answers 409", async () => {
    const { data: editor } = await world.service.from("profiles").select("email").eq("id", world.userIds.editor).single();
    const res = await invite(world.tokens.owner, { workspaceId: world.workspaceId, email: editor!.email, role: "viewer" });
    expect(res).toMatchObject({ status: 409, body: { code: "already_member" } });
  });
});

describe("accept_invitation()", () => {
  it("joins the workspace with the invited role when token and email both match", async () => {
    const invitee = await makeUser(world.service, "joiner");
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: invitee.email, role: "editor", invitedBy: world.userIds.owner });
    const { data, error } = await invitee.client.rpc("accept_invitation", { invitation_id: inv.id, token: inv.token });
    expect(error).toBeNull();
    expect(data).toBe(world.workspaceId);
    const { data: row } = await world.service.from("workspace_members").select("role").eq("workspace_id", world.workspaceId).eq("user_id", invitee.id).single();
    expect(row?.role).toBe("editor");
  });

  it("refuses a wrong token", async () => {
    const invitee = await makeUser(world.service, "wrongtoken");
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: invitee.email, role: "viewer", invitedBy: world.userIds.owner });
    const { error } = await invitee.client.rpc("accept_invitation", { invitation_id: inv.id, token: "x".repeat(64) });
    expect(error).not.toBeNull();
    expect(await isMember(invitee.id)).toBe(false);
  });

  it("refuses someone signed in with a different email, even with the right token", async () => {
    const invitee = await makeUser(world.service, "meant");
    const thief = await makeUser(world.service, "thief");
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: invitee.email, role: "viewer", invitedBy: world.userIds.owner });
    const { error } = await thief.client.rpc("accept_invitation", { invitation_id: inv.id, token: inv.token });
    expect(error).not.toBeNull();
    expect(await isMember(thief.id)).toBe(false);
  });

  it("refuses an expired invitation", async () => {
    const invitee = await makeUser(world.service, "late");
    const inv = await seedInvitation(world.service, {
      workspaceId: world.workspaceId, email: invitee.email, role: "viewer", invitedBy: world.userIds.owner, expiresAt: "2020-01-01T00:00:00Z",
    });
    const { error } = await invitee.client.rpc("accept_invitation", { invitation_id: inv.id, token: inv.token });
    expect(error).not.toBeNull();
  });

  it("can be used once", async () => {
    const invitee = await makeUser(world.service, "once");
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: invitee.email, role: "viewer", invitedBy: world.userIds.owner });
    await invitee.client.rpc("accept_invitation", { invitation_id: inv.id, token: inv.token });
    await world.service.from("workspace_members").delete().eq("workspace_id", world.workspaceId).eq("user_id", invitee.id);
    const again = await invitee.client.rpc("accept_invitation", { invitation_id: inv.id, token: inv.token });
    expect(again.error).not.toBeNull();
  });

  it("anon cannot call it", async () => {
    const { error } = await world.clients.anon.rpc("accept_invitation", { invitation_id: crypto.randomUUID(), token: "x".repeat(64) });
    expect(error).not.toBeNull();
  });
});

describe("get_invitation()", () => {
  it("shows the workspace name only to someone holding the token", async () => {
    const invitee = await makeUser(world.service, "peek");
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: invitee.email, role: "viewer", invitedBy: world.userIds.owner });
    const good = await invitee.client.rpc("get_invitation", { invitation_id: inv.id, token: inv.token });
    expect(good.data).toEqual([expect.objectContaining({ workspace_name: "Test workspace", role: "viewer", email: invitee.email })]);
    const bad = await invitee.client.rpc("get_invitation", { invitation_id: inv.id, token: "x".repeat(64) });
    expect(bad.data ?? []).toEqual([]);
  });
});

describe("reading and revoking invitations", () => {
  it("owners see pending invitations; editors, viewers and outsiders do not", async () => {
    await seedInvitation(world.service, { workspaceId: world.workspaceId, email: `pending-${crypto.randomUUID().slice(0, 8)}@test.local`, role: "viewer", invitedBy: world.userIds.owner });
    const counts = await Promise.all((["owner", "editor", "viewer", "outsider"] as const).map(async (a) =>
      (await world.clients[a].from("invitations").select("id").eq("workspace_id", world.workspaceId)).data?.length ?? 0));
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts.slice(1)).toEqual([0, 0, 0]);
  });

  it("the token hash is never readable over the API, not even by the owner", async () => {
    const { error } = await world.clients.owner.from("invitations").select("token_hash").limit(1);
    expect(error).not.toBeNull();
  });

  it("owners can revoke; editors cannot", async () => {
    const a = await seedInvitation(world.service, { workspaceId: world.workspaceId, email: `rev-${crypto.randomUUID().slice(0, 8)}@test.local`, role: "viewer", invitedBy: world.userIds.owner });
    const byEditor = await world.clients.editor.from("invitations").delete().eq("id", a.id).select("id");
    expect(byEditor.data ?? []).toHaveLength(0);
    const byOwner = await world.clients.owner.from("invitations").delete().eq("id", a.id).select("id");
    expect(byOwner.data).toHaveLength(1);
  });
});

describe("audit log", () => {
  it("records who changed a member's role", async () => {
    await world.clients.owner.from("workspace_members").update({ role: "editor" }).eq("workspace_id", world.workspaceId).eq("user_id", world.userIds.viewer);
    const { data } = await serviceClient().from("audit_log").select("actor_id, action, table_name")
      .eq("table_name", "workspace_members").eq("action", "UPDATE").eq("actor_id", world.userIds.owner);
    expect(data?.length).toBeGreaterThan(0);
  });

  it("keeps neither the invitee's email nor the token hash", async () => {
    const email = `audit-${crypto.randomUUID().slice(0, 8)}@test.local`;
    const inv = await seedInvitation(world.service, { workspaceId: world.workspaceId, email, role: "viewer", invitedBy: world.userIds.owner });
    const { data } = await serviceClient().from("audit_log").select("old_row, new_row").eq("table_name", "invitations");
    const rows = JSON.stringify(data);
    expect(rows).toContain(inv.id);
    expect(rows).not.toContain(email);
    expect(rows).not.toContain("token_hash");
  });
});
