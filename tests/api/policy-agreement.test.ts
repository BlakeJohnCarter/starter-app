/**
 * The record-aware policies in policies.ts must say exactly what the database does. The browser asks the
 * policy (to show or hide a control); the database decides. This file runs every member rule as every
 * actor against every kind of member, through the real REST API, and fails on any disagreement.
 * Role-only rules are proven the same way by permission-matrix.test.ts.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor as PolicyActor, WorkspaceRole } from "../../supabase/functions/_shared/domain/permissions.ts";
import { policies } from "../../supabase/functions/_shared/domain/policies.ts";
import { ACTORS, buildWorld, check, type Actor, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

const MEMBERS = ["owner", "editor", "viewer"] as const;
type Member = (typeof MEMBERS)[number];
/** The role each target is moved to: away from where they are, so a change is always attempted. */
const NEXT_ROLE: Record<Member, WorkspaceRole> = { owner: "editor", editor: "viewer", viewer: "editor" };

function asPolicyActor(actor: Actor): PolicyActor {
  return { userId: actor === "anon" ? "" : world.userIds[actor], role: world.roleOf(actor), isAdmin: actor === "admin" };
}

/** A fresh workspace with exactly one owner, one editor and one viewer, so the last-owner rule is live. */
async function freshWorkspace(): Promise<string> {
  const { data } = await check(
    world.service.from("workspaces").insert({ name: "Agreement", created_by: world.userIds.owner }).select("id").single(),
  );
  await check(world.service.from("workspace_members").insert(
    MEMBERS.map((m) => ({ workspace_id: data!.id, user_id: world.userIds[m], role: m })),
  ));
  return data!.id;
}

const target = (m: Member) => ({ userId: world.userIds[m], role: m });

describe.each(ACTORS.map((a) => [a]))("as %s", (actor) => {
  it.each(MEMBERS.map((m) => [m]))("member.remove(%s) matches the database", async (member) => {
    const ws = await freshWorkspace();
    const predicted = policies.member.remove(asPolicyActor(actor), target(member), { ownerCount: 1 });
    const res = await world.clients[actor].from("workspace_members").delete()
      .eq("workspace_id", ws).eq("user_id", world.userIds[member]).select("user_id");
    const actual = !res.error && res.data?.length === 1;
    expect(actual, `policy said ${predicted}, database said ${actual}`).toBe(predicted);
  });

  it.each(MEMBERS.map((m) => [m]))("member.changeRole(%s) matches the database", async (member) => {
    const ws = await freshWorkspace();
    const next = NEXT_ROLE[member];
    const predicted = policies.member.changeRole(asPolicyActor(actor), target(member), next, { ownerCount: 1 });
    const res = await world.clients[actor].from("workspace_members").update({ role: next })
      .eq("workspace_id", ws).eq("user_id", world.userIds[member]).select("role");
    const actual = !res.error && res.data?.length === 1;
    expect(actual, `policy said ${predicted}, database said ${actual}`).toBe(predicted);
  });
});
