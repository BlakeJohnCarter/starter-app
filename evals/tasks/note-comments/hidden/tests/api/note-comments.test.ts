/** Comments on notes: who reads, adds and removes them, and what happens around them. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, check, makeUser, type World } from "./support/actors.ts";

let world: World;
let noteId: string;
beforeAll(async () => {
  world = await buildWorld();
  noteId = (await check(world.service.from("notes")
    .insert({ workspace_id: world.workspaceId, title: "Discussed", created_by: world.userIds.owner }).select("id").single())).data!.id;
});

async function commentBy(author: "owner" | "editor" | "viewer", note = noteId): Promise<string> {
  const { data } = await check(world.service.from("note_comments")
    .insert({ workspace_id: world.workspaceId, note_id: note, body: `From ${author}`, created_by: world.userIds[author] }).select("id").single());
  return data!.id;
}
const exists = async (id: string) => ((await world.service.from("note_comments").select("id").eq("id", id)).data?.length ?? 0) === 1;

describe("adding comments", () => {
  it("lets a viewer comment, and records them as the author", async () => {
    const res = await world.clients.viewer.from("note_comments")
      .insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Looks good" }).select("id, created_by").single();
    expect(res.error).toBeNull();
    expect(res.data!.created_by).toBe(world.userIds.viewer);
  });

  it("does not let anyone comment as someone else", async () => {
    const res = await world.clients.editor.from("note_comments")
      .insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Forged", created_by: world.userIds.owner });
    expect(res.error).not.toBeNull();
  });

  it("does not let an outsider comment", async () => {
    const res = await world.clients.outsider.from("note_comments").insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Hi" });
    expect(res.error).not.toBeNull();
  });

  it("refuses a comment whose workspace is not the note's", async () => {
    const { data: other } = await world.clients.editor.rpc("create_workspace", { name: "Editor's own" });
    const res = await world.clients.editor.from("note_comments").insert({ workspace_id: other!, note_id: noteId, body: "Elsewhere" });
    expect(res.error).not.toBeNull();
  });

  it("refuses a blank comment and one over 2000 characters", async () => {
    const blank = await world.clients.editor.from("note_comments").insert({ workspace_id: world.workspaceId, note_id: noteId, body: "   " });
    const long = await world.clients.editor.from("note_comments").insert({ workspace_id: world.workspaceId, note_id: noteId, body: "x".repeat(2001) });
    expect(blank.error).not.toBeNull();
    expect(long.error).not.toBeNull();
  });
});

describe("reading comments", () => {
  it("shows a note's comments to its workspace and to nobody else", async () => {
    const id = await commentBy("editor");
    for (const actor of ["owner", "editor", "viewer"] as const) {
      expect((await world.clients[actor].from("note_comments").select("id").eq("id", id)).data, actor).toHaveLength(1);
    }
    for (const actor of ["outsider", "admin", "anon"] as const) {
      expect((await world.clients[actor].from("note_comments").select("id").eq("id", id)).data ?? [], actor).toHaveLength(0);
    }
  });
});

describe("changing and removing comments", () => {
  it("never lets a comment be edited, even by its author", async () => {
    const id = await commentBy("viewer");
    await world.clients.viewer.from("note_comments").update({ body: "Changed" }).eq("id", id);
    const { data } = await check(world.service.from("note_comments").select("body").eq("id", id).single());
    expect(data!.body).toBe("From viewer");
  });

  it("lets the author delete their own comment, even as a viewer", async () => {
    const id = await commentBy("viewer");
    expect((await world.clients.viewer.from("note_comments").delete().eq("id", id).select("id")).data).toHaveLength(1);
    expect(await exists(id)).toBe(false);
  });

  it("does not let an editor delete someone else's comment", async () => {
    const id = await commentBy("viewer");
    expect((await world.clients.editor.from("note_comments").delete().eq("id", id).select("id")).data ?? []).toHaveLength(0);
    expect(await exists(id)).toBe(true);
  });

  it("lets the owner delete anyone's comment", async () => {
    const id = await commentBy("viewer");
    expect((await world.clients.owner.from("note_comments").delete().eq("id", id).select("id")).data).toHaveLength(1);
  });

  it("does not let a removed member delete the comment they wrote", async () => {
    const leaver = await makeUser(world.service, "leaver");
    await check(world.service.from("workspace_members").insert({ workspace_id: world.workspaceId, user_id: leaver.id, role: "viewer" }));
    const { data } = await check(world.service.from("note_comments")
      .insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Before I left", created_by: leaver.id }).select("id").single());
    await check(world.service.from("workspace_members").delete().eq("workspace_id", world.workspaceId).eq("user_id", leaver.id));
    await leaver.client.from("note_comments").delete().eq("id", data!.id);
    expect(await exists(data!.id)).toBe(true);
  });

  it("deletes a note's comments with the note", async () => {
    const { data: note } = await check(world.service.from("notes")
      .insert({ workspace_id: world.workspaceId, title: "Short-lived", created_by: world.userIds.owner }).select("id").single());
    const id = await commentBy("editor", note!.id);
    await check(world.service.from("notes").delete().eq("id", note!.id));
    expect(await exists(id)).toBe(false);
  });

  it("keeps a comment when its author deletes their account, with no author", async () => {
    const author = await makeUser(world.service, "author");
    await check(world.service.from("workspace_members").insert({ workspace_id: world.workspaceId, user_id: author.id, role: "viewer" }));
    const { data } = await check(world.service.from("note_comments")
      .insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Still useful", created_by: author.id }).select("id").single());
    const { error } = await world.service.auth.admin.deleteUser(author.id);
    expect(error).toBeNull();
    const { data: kept } = await check(world.service.from("note_comments").select("created_by").eq("id", data!.id).single());
    expect(kept!.created_by).toBeNull();
  });
});
