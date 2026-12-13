/**
 * create_invitation(): the only way to create an invitation. One database call, so replacing a pending
 * invite cannot lose the old one, and the rate limit cannot be skipped by inserting over REST.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, makeUser, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

const hash = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
const rpc = (client: World["clients"]["owner"]) => client.rpc.bind(client) as unknown as Rpc;
const args = (workspaceId: string, email: string) => ({ workspace_id: workspaceId, email, role: "viewer", token_hash: hash() });

describe("create_invitation()", () => {
  it("replaces the pending invite for the same email in one call", async () => {
    const email = `again-${crypto.randomUUID().slice(0, 8)}@test.local`;
    const first = await rpc(world.clients.owner)("create_invitation", args(world.workspaceId, email));
    const second = await rpc(world.clients.owner)("create_invitation", args(world.workspaceId, email));
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    const { data } = await world.service.from("invitations").select("id").eq("workspace_id", world.workspaceId).eq("email", email).is("accepted_at", null);
    expect(data?.map((r) => r.id)).toEqual([second.data]);
  });

  it("is refused for anyone who cannot manage members", async () => {
    for (const actor of ["editor", "viewer", "outsider"] as const) {
      const { error } = await rpc(world.clients[actor])("create_invitation", args(world.workspaceId, `no-${actor}@test.local`));
      expect(error?.code, actor).toBe("42501");
    }
  });

  it("is rate limited per owner (invitations bucket: 20 an hour)", async () => {
    const owner = await makeUser(world.service, "busy-owner");
    const { data: ws } = await owner.client.rpc("create_workspace", { name: "Busy" });
    const codes: (string | undefined)[] = [];
    for (let i = 0; i < 21; i++) {
      const { error } = await rpc(owner.client)("create_invitation", args(ws as string, `n${i}-${crypto.randomUUID().slice(0, 6)}@test.local`));
      codes.push(error?.code);
    }
    expect(codes.slice(0, 20).every((c) => c === undefined)).toBe(true);
    expect(codes[20]).toBe("PT429");
  });

  it("owners cannot insert invitations directly over REST, which would skip the rate limit", async () => {
    const { error } = await world.clients.owner.from("invitations")
      .insert({ workspace_id: world.workspaceId, email: `direct-${crypto.randomUUID().slice(0, 8)}@test.local`, role: "viewer", token_hash: hash() });
    expect(error).not.toBeNull();
  });
});
