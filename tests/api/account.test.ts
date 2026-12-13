/** Account lifecycle: export my data (NZ Privacy Act IPP6 access requests) and delete my account. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, check, makeUser, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

describe("export_my_data()", () => {
  it("returns the caller's profile, memberships and the notes they wrote, and nobody else's", async () => {
    await check(world.clients.editor.from("notes").insert({ workspace_id: world.workspaceId, title: "Mine to export" }));
    const { data, error } = await world.clients.editor.rpc("export_my_data");
    expect(error).toBeNull();
    const out = data as { profile: { id: string }; memberships: { workspace_id: string; role: string }[]; notes: { title: string; created_by: string }[] };
    expect(out.profile.id).toBe(world.userIds.editor);
    expect(out.memberships).toEqual([expect.objectContaining({ workspace_id: world.workspaceId, role: "editor" })]);
    expect(out.notes.map((n) => n.title)).toContain("Mine to export");
    expect(out.notes.every((n) => n.created_by === world.userIds.editor)).toBe(true);
  });

  it("leaves out notes and files from workspaces the caller was removed from", async () => {
    const former = await makeUser(world.service, "former");
    await check(world.service.from("workspace_members").insert({ workspace_id: world.workspaceId, user_id: former.id, role: "editor" }));
    const { data: note } = await check(former.client.from("notes").insert({ workspace_id: world.workspaceId, title: "Written before removal" }).select("id").single());
    await check(world.service.from("note_attachments").insert({
      note_id: note!.id, workspace_id: world.workspaceId, object_path: `${world.workspaceId}/${note!.id}/x.txt`,
      file_name: "before-removal.txt", content_type: "text/plain", size_bytes: 1, created_by: former.id,
    }));
    await check(world.service.from("workspace_members").delete().eq("workspace_id", world.workspaceId).eq("user_id", former.id));

    const { data, error } = await former.client.rpc("export_my_data");
    expect(error).toBeNull();
    const out = data as { memberships: unknown[]; notes: { title: string }[]; attachments: { file_name: string }[] };
    expect(out.memberships).toEqual([]);
    expect(out.notes.map((n) => n.title)).not.toContain("Written before removal");
    expect(out.attachments.map((a) => a.file_name)).not.toContain("before-removal.txt");
  });

  it("anon cannot call it", async () => {
    const { error } = await world.clients.anon.rpc("export_my_data");
    expect(error).not.toBeNull();
  });
});

describe("delete_my_account()", () => {
  it("is refused while the caller is the only owner of a workspace that has other members", async () => {
    const { error } = await world.clients.owner.rpc("delete_my_account");
    expect(error?.message).toMatch(/transfer ownership/i);
  });

  it("deletes the user, their solo workspaces and memberships; their notes in shared workspaces stay, unattributed", async () => {
    const leaver = await makeUser(world.service, "leaver");
    const { data: solo } = await check(leaver.client.rpc("create_workspace", { name: "Solo" }));
    await check(world.service.from("workspace_members").insert({ workspace_id: world.workspaceId, user_id: leaver.id, role: "editor" }));
    const { data: note } = await check(leaver.client.from("notes").insert({ workspace_id: world.workspaceId, title: "Left behind" }).select("id").single());

    const { error } = await leaver.client.rpc("delete_my_account");
    expect(error).toBeNull();

    const user = await world.service.auth.admin.getUserById(leaver.id);
    expect(user.data.user).toBeNull();
    expect((await world.service.from("workspaces").select("id").eq("id", solo!)).data).toEqual([]);
    expect((await world.service.from("workspace_members").select("user_id").eq("user_id", leaver.id)).data).toEqual([]);
    const { data: kept } = await world.service.from("notes").select("id, created_by").eq("id", note!.id).single();
    expect(kept).toEqual({ id: note!.id, created_by: null });
  });

  it("anon cannot call it", async () => {
    const { error } = await world.clients.anon.rpc("delete_my_account");
    expect(error).not.toBeNull();
  });
});
