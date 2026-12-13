/** Rules that are not a single matrix cell: invariants, anon access, drift between code and DB. */
import { beforeAll, describe, expect, it } from "vitest";
import { PERMISSIONS } from "../../supabase/functions/_shared/domain/permissions.ts";
import { buildWorld, check, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

describe("role_permissions in the database", () => {
  it("matches permissions.ts exactly (no drift)", async () => {
    const { data } = await check(world.service.from("role_permissions").select("role, permission"));
    const fromDb = data!.map((r) => `${r.role}:${r.permission}`).sort();
    const fromCode = Object.entries(PERMISSIONS).flatMap(([p, roles]) => roles.map((r) => `${r}:${p}`)).sort();
    expect(fromDb).toEqual(fromCode);
  });
});

describe("anon", () => {
  it("cannot create a workspace", async () => {
    const { error } = await world.clients.anon.rpc("create_workspace", { name: "x" });
    expect(error).not.toBeNull();
  });
  it("cannot read any table", async () => {
    for (const table of ["notes", "workspaces", "workspace_members", "profiles", "user_roles", "invitations", "note_attachments"] as const) {
      const { data, error } = await world.clients.anon.from(table).select("*").limit(1);
      expect(error ?? data?.length === 0, table).toBeTruthy();
    }
  });
});

describe("workspace invariants", () => {
  it("the last owner cannot leave", async () => {
    const res = await world.clients.owner.from("workspace_members").delete()
      .eq("workspace_id", world.workspaceId).eq("user_id", world.userIds.owner);
    expect(res.error?.message).toMatch(/at least one owner/);
  });
  it("an owner cannot demote themselves when they are the last owner", async () => {
    const res = await world.clients.owner.from("workspace_members").update({ role: "editor" })
      .eq("workspace_id", world.workspaceId).eq("user_id", world.userIds.owner);
    expect(res.error?.message).toMatch(/at least one owner/);
  });
  it("a viewer can leave on their own", async () => {
    const res = await world.clients.viewer.from("workspace_members").delete()
      .eq("workspace_id", world.workspaceId).eq("user_id", world.userIds.viewer).select("user_id");
    expect(res.data).toHaveLength(1);
  });
});

describe("profiles", () => {
  it("co-members see each other; outsiders see only themselves", async () => {
    const asEditor = await world.clients.editor.from("profiles").select("id").eq("id", world.userIds.owner);
    expect(asEditor.data).toHaveLength(1);
    const asOutsider = await world.clients.outsider.from("profiles").select("id").eq("id", world.userIds.owner);
    expect(asOutsider.data).toHaveLength(0);
  });
});

describe("authorize()", () => {
  it("answers only about the caller", async () => {
    const owner = await world.clients.owner.rpc("authorize", { workspace_id: world.workspaceId, permission: "members.manage" });
    const editor = await world.clients.editor.rpc("authorize", { workspace_id: world.workspaceId, permission: "members.manage" });
    expect([owner.data, editor.data]).toEqual([true, false]);
  });
});
