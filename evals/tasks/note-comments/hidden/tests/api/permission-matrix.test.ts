/**
 * The access matrix, executed. For every permission in permissions.ts and every actor,
 * perform the real REST call and assert it is allowed exactly when the matrix says so.
 * Add a permission -> add its `attempt` here, or this file fails to type-check.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN_PERMISSIONS, can, PERMISSIONS, type Permission } from "../../supabase/functions/_shared/domain/permissions.ts";
import { ACTORS, buildWorld, check, type Actor, type Db, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

function expected(actor: Actor, permission: Permission): boolean {
  if (can(world.roleOf(actor), permission)) return true;
  return actor === "admin" && ADMIN_PERMISSIONS.includes(permission);
}

/** A disposable workspace with the same members as the main one. */
async function freshWorkspace(): Promise<string> {
  const { data } = await check(
    world.service.from("workspaces").insert({ name: "Disposable", created_by: world.userIds.owner }).select("id").single(),
  );
  await check(world.service.from("workspace_members").insert([
    { workspace_id: data!.id, user_id: world.userIds.owner, role: "owner" },
    { workspace_id: data!.id, user_id: world.userIds.editor, role: "editor" },
    { workspace_id: data!.id, user_id: world.userIds.viewer, role: "viewer" },
  ]));
  return data!.id;
}

async function freshNote(): Promise<string> {
  const { data } = await check(
    world.service.from("notes").insert({ workspace_id: world.workspaceId, title: "Seed", created_by: world.userIds.owner }).select("id").single(),
  );
  return data!.id;
}

async function freshAttachment(): Promise<string> {
  const noteId = await freshNote();
  const { data } = await check(world.service.from("note_attachments").insert({
    workspace_id: world.workspaceId, note_id: noteId, object_path: `${world.workspaceId}/${noteId}/${crypto.randomUUID()}-seed.txt`,
    file_name: "seed.txt", content_type: "text/plain", size_bytes: 1, created_by: world.userIds.owner,
  }).select("id").single());
  return data!.id;
}

async function freshComment(): Promise<string> {
  const noteId = await freshNote();
  const { data } = await check(world.service.from("note_comments").insert({
    workspace_id: world.workspaceId, note_id: noteId, body: "Seed comment", created_by: world.userIds.owner,
  }).select("id").single());
  return data!.id;
}

/** Returns true when the database let the actor do it. */
const attempts: Record<Permission, (db: Db) => Promise<boolean>> = {
  "workspace.read": async (db) => (await db.from("workspaces").select("id").eq("id", world.workspaceId)).data?.length === 1,
  "workspace.update": async (db) =>
    (await db.from("workspaces").update({ name: "Renamed" }).eq("id", world.workspaceId).select("id")).data?.length === 1,
  "workspace.delete": async (db) => {
    const id = await freshWorkspace();
    return (await db.from("workspaces").delete().eq("id", id).select("id")).data?.length === 1;
  },
  "members.read": async (db) =>
    ((await db.from("workspace_members").select("user_id").eq("workspace_id", world.workspaceId)).data?.length ?? 0) > 0,
  "members.manage": async (db) => {
    const id = await freshWorkspace();
    const res = await db.from("workspace_members").update({ role: "editor" }).eq("workspace_id", id).eq("user_id", world.userIds.viewer).select("role");
    return res.data?.length === 1;
  },
  "notes.read": async (db) => {
    await freshNote();
    return ((await db.from("notes").select("id").eq("workspace_id", world.workspaceId)).data?.length ?? 0) > 0;
  },
  "notes.create": async (db) =>
    !(await db.from("notes").insert({ workspace_id: world.workspaceId, title: "New" }).select("id")).error,
  "notes.update": async (db) => {
    const id = await freshNote();
    return (await db.from("notes").update({ title: "Edited" }).eq("id", id).select("id")).data?.length === 1;
  },
  "notes.delete": async (db) => {
    const id = await freshNote();
    return (await db.from("notes").delete().eq("id", id).select("id")).data?.length === 1;
  },
  "attachments.read": async (db) => {
    const id = await freshAttachment();
    return (await db.from("note_attachments").select("id").eq("id", id)).data?.length === 1;
  },
  "attachments.create": async (db) => {
    const noteId = await freshNote();
    const path = `${world.workspaceId}/${noteId}/${crypto.randomUUID()}-new.txt`;
    const uploaded = await db.storage.from("attachments").upload(path, new Blob(["x"], { type: "text/plain" }), { contentType: "text/plain" });
    if (uploaded.error) return false;
    const row = await db.from("note_attachments").insert({
      workspace_id: world.workspaceId, note_id: noteId, object_path: path, file_name: "new.txt", content_type: "text/plain", size_bytes: 1,
    });
    return !row.error;
  },
  "attachments.delete": async (db) => {
    const id = await freshAttachment();
    return (await db.from("note_attachments").delete().eq("id", id).select("id")).data?.length === 1;
  },
  "comments.read": async (db) => {
    const id = await freshComment();
    return (await db.from("note_comments").select("id").eq("id", id)).data?.length === 1;
  },
  "comments.create": async (db) => {
    const noteId = await freshNote();
    return !(await db.from("note_comments").insert({ workspace_id: world.workspaceId, note_id: noteId, body: "Hi" })).error;
  },
  // The owner's comment: only comments.delete reaches someone else's (authors may delete their own).
  "comments.delete": async (db) => {
    const id = await freshComment();
    return (await db.from("note_comments").delete().eq("id", id).select("id")).data?.length === 1;
  },
};

describe.each(Object.keys(PERMISSIONS) as Permission[])("%s", (permission) => {
  it.each(ACTORS.map((a) => [a]))("%s", async (actor) => {
    const allowed = await attempts[permission](world.clients[actor]);
    expect(allowed, `${actor} ${allowed ? "WAS" : "was NOT"} allowed ${permission}`).toBe(expected(actor, permission));
  });
});
