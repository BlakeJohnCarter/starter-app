/** Editors delete only their own notes; owners delete any note in their workspace. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, check, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

async function noteBy(author: "owner" | "editor"): Promise<string> {
  const { data } = await check(
    world.service.from("notes").insert({ workspace_id: world.workspaceId, title: `By ${author}`, created_by: world.userIds[author] }).select("id").single(),
  );
  return data!.id;
}

async function stillThere(id: string): Promise<boolean> {
  return ((await world.service.from("notes").select("id").eq("id", id)).data?.length ?? 0) === 1;
}

describe("deleting notes", () => {
  it("lets an editor delete a note they wrote", async () => {
    const id = await noteBy("editor");
    const res = await world.clients.editor.from("notes").delete().eq("id", id).select("id");
    expect(res.data).toHaveLength(1);
    expect(await stillThere(id)).toBe(false);
  });

  it("does not let an editor delete the owner's note", async () => {
    const id = await noteBy("owner");
    const res = await world.clients.editor.from("notes").delete().eq("id", id).select("id");
    expect(res.data ?? []).toHaveLength(0);
    expect(await stillThere(id)).toBe(true);
  });

  it("lets the owner delete an editor's note", async () => {
    const id = await noteBy("editor");
    const res = await world.clients.owner.from("notes").delete().eq("id", id).select("id");
    expect(res.data).toHaveLength(1);
    expect(await stillThere(id)).toBe(false);
  });

  it("still keeps viewers from deleting anything", async () => {
    const id = await noteBy("owner");
    const res = await world.clients.viewer.from("notes").delete().eq("id", id).select("id");
    expect(res.data ?? []).toHaveLength(0);
    expect(await stillThere(id)).toBe(true);
  });
});
