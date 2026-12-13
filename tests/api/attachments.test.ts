/**
 * File storage: private bucket `attachments`, objects at <workspace_id>/<note_id>/<id>-<name>.
 * Access is decided from the PATH (workspace + note), never from a row a user can edit, so a
 * user cannot point a record at another workspace's file and get it signed or deleted.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, check, functionsUrl, publishableKey, serviceRoleJwt, type Db, type World } from "./support/actors.ts";

let world: World;
let noteId: string;
beforeAll(async () => {
  world = await buildWorld();
  noteId = await newNote(world.workspaceId);
});

async function newNote(workspaceId: string) {
  const { data } = await check(world.service.from("notes").insert({ workspace_id: workspaceId, title: "With files", created_by: world.userIds.owner }).select("id").single());
  return data!.id as string;
}

const pathFor = (ws: string, note: string, name = "a.txt") => `${ws}/${note}/${crypto.randomUUID()}-${name}`;
const file = () => new Blob(["hello"], { type: "text/plain" });
const upload = (db: Db, path: string, upsert = false) => db.storage.from("attachments").upload(path, file(), { contentType: "text/plain", upsert });

async function seedObject(path: string) {
  await check(upload(world.service, path));
  return path;
}

describe("upload", () => {
  it("editors and owners can upload into a note of their workspace", async () => {
    for (const actor of ["editor", "owner"] as const) {
      const { error } = await upload(world.clients[actor], pathFor(world.workspaceId, noteId));
      expect(error, actor).toBeNull();
    }
  });

  it.each(["viewer", "outsider", "admin", "anon"] as const)("%s cannot upload", async (actor) => {
    const { error } = await upload(world.clients[actor], pathFor(world.workspaceId, noteId));
    expect(error).not.toBeNull();
  });

  it("nobody can upload outside the <workspace>/<note>/ shape", async () => {
    for (const path of [`legacy/${crypto.randomUUID()}.txt`, `${world.workspaceId}/${crypto.randomUUID()}.txt`, `${world.workspaceId}/not-a-uuid/x.txt`]) {
      const { error } = await upload(world.clients.owner, path);
      expect(error, path).not.toBeNull();
    }
  });

  it("an editor elsewhere cannot upload into this workspace's note via their own workspace id", async () => {
    const { data: theirWs } = await world.clients.outsider.rpc("create_workspace", { name: "Outsider's" });
    const { error } = await upload(world.clients.outsider, pathFor(theirWs!, noteId));
    expect(error).not.toBeNull();
  });

  it("existing files cannot be overwritten", async () => {
    const path = await seedObject(pathFor(world.workspaceId, noteId));
    const { error } = await upload(world.clients.owner, path, true);
    expect(error).not.toBeNull();
  });
});

describe("download", () => {
  it("every role in the workspace can read; outsiders and anon cannot", async () => {
    const path = await seedObject(pathFor(world.workspaceId, noteId));
    for (const actor of ["owner", "editor", "viewer"] as const) {
      const { error } = await world.clients[actor].storage.from("attachments").createSignedUrl(path, 60);
      expect(error, actor).toBeNull();
    }
    for (const actor of ["outsider", "anon", "admin"] as const) {
      const { data } = await world.clients[actor].storage.from("attachments").download(path);
      expect(data, actor).toBeNull();
    }
  });

  it("the bucket is private: no public URL works", async () => {
    const { data: bucket } = await world.service.storage.getBucket("attachments");
    expect(bucket?.public).toBe(false);
  });
});

describe("note_attachments rows", () => {
  it("an editor records an upload; the path must match the row's workspace and note", async () => {
    const path = await seedObject(pathFor(world.workspaceId, noteId));
    const ok = await world.clients.editor.from("note_attachments").insert({
      workspace_id: world.workspaceId, note_id: noteId, object_path: path, file_name: "a.txt", content_type: "text/plain", size_bytes: 5,
    }).select("id");
    expect(ok.error).toBeNull();

    const otherNote = await newNote(world.workspaceId);
    const mismatch = await world.clients.editor.from("note_attachments").insert({
      workspace_id: world.workspaceId, note_id: otherNote, object_path: pathFor(world.workspaceId, noteId), file_name: "a.txt", content_type: "text/plain", size_bytes: 5,
    });
    expect(mismatch.error).not.toBeNull();
  });

  it("object_path can never be changed after insert", async () => {
    const path = await seedObject(pathFor(world.workspaceId, noteId));
    const { data } = await check(world.clients.owner.from("note_attachments").insert({
      workspace_id: world.workspaceId, note_id: noteId, object_path: path, file_name: "a.txt", content_type: "text/plain", size_bytes: 5,
    }).select("id").single());
    const { error } = await world.clients.owner.from("note_attachments").update({ object_path: pathFor(world.workspaceId, noteId) } as never).eq("id", data!.id);
    expect(error).not.toBeNull();
  });
});

describe("cleanup", () => {
  it("deleting a note queues its files, and the cleanup job removes them from storage", async () => {
    const note = await newNote(world.workspaceId);
    const path = await seedObject(pathFor(world.workspaceId, note));
    await check(world.service.from("note_attachments").insert({
      workspace_id: world.workspaceId, note_id: note, object_path: path, file_name: "a.txt", content_type: "text/plain", size_bytes: 5, created_by: world.userIds.owner,
    }));
    await check(world.clients.owner.from("notes").delete().eq("id", note));

    const { data: queued } = await world.service.from("storage_deletion_queue").select("object_path").eq("object_path", path);
    expect(queued).toHaveLength(1);

    const res = await fetch(functionsUrl("attachments-cleanup"), { method: "POST", headers: { Authorization: `Bearer ${serviceRoleJwt()}`, apikey: publishableKey() } });
    expect(res.status).toBe(200);
    const { data: still } = await world.service.storage.from("attachments").download(path);
    expect(still).toBeNull();
  });

  it("only the service role may run the cleanup job", async () => {
    const res = await fetch(functionsUrl("attachments-cleanup"), { method: "POST", headers: { Authorization: `Bearer ${world.tokens.owner}`, apikey: publishableKey() } });
    expect(res.status).toBe(403);
  });

  it("users cannot delete storage objects directly (rows are the source of truth)", async () => {
    const path = await seedObject(pathFor(world.workspaceId, noteId));
    await world.clients.owner.storage.from("attachments").remove([path]);
    const { data } = await world.service.storage.from("attachments").download(path);
    expect(data).not.toBeNull();
  });
});
