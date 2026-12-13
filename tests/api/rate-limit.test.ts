/**
 * consume_rate_limit(bucket): a fixed-window counter per caller, used by edge functions and the MCP server.
 * Limits live server-side in rate_limit_buckets. The caller names a bucket and nothing else, so a
 * caller cannot pick a tiny window to reset a real counter or invent buckets to grow the table.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildWorld, type World } from "./support/actors.ts";

let world: World;
// A bucket only this file uses. A one-day window: a run only flakes if it straddles UTC midnight.
const bucket = `test-${crypto.randomUUID().slice(0, 8)}`;
// Typed loosely so the test is written before the generated types know these names.
const table = (name: string) => world.service.from(name as never) as unknown as ReturnType<World["service"]["from"]>;

beforeAll(async () => {
  world = await buildWorld();
  const { error } = await table("rate_limit_buckets").insert({ bucket, max_hits: 2, window_seconds: 86400 } as never);
  if (error) throw error;
});

afterAll(async () => {
  await table("rate_limits").delete().eq("bucket" as never, bucket as never);
  await table("rate_limit_buckets").delete().eq("bucket" as never, bucket as never);
});

const consume = (actor: "editor" | "viewer" | "anon", args: Record<string, unknown>) =>
  world.clients[actor].rpc("consume_rate_limit" as never, args as never) as unknown as Promise<{ data: boolean | null; error: unknown }>;

describe("consume_rate_limit()", () => {
  it("allows up to the bucket's limit in a window, then refuses", async () => {
    const results = [];
    for (let i = 0; i < 3; i++) {
      const { data, error } = await consume("editor", { bucket });
      expect(error).toBeNull();
      results.push(data);
    }
    expect(results).toEqual([true, true, false]);
  });

  it("counts each caller separately", async () => {
    const { data } = await consume("viewer", { bucket });
    expect(data).toBe(true);
  });

  it("does not let the caller choose the limit or the window", async () => {
    // The reviewed exploit: a 1-second window trimmed the caller's real hourly row.
    const { error } = await consume("editor", { bucket, max_hits: 1000, window_seconds: 1 });
    expect(error).not.toBeNull();
    const after = await consume("editor", { bucket });
    expect(after.data).toBe(false);
  });

  it("refuses a bucket that is not configured", async () => {
    const { error } = await consume("editor", { bucket: `made-up-${crypto.randomUUID()}` });
    expect(error).not.toBeNull();
  });

  it("ships the buckets the edge functions use", async () => {
    const { data } = await table("rate_limit_buckets").select("bucket").in("bucket" as never, ["invitations", "mcp"] as never);
    expect((data as { bucket: string }[] | null)?.map((r) => r.bucket).sort()).toEqual(["invitations", "mcp"]);
  });

  it("anon cannot call it", async () => {
    const { error } = await consume("anon", { bucket });
    expect(error).not.toBeNull();
  });

  it("neither the counters nor the limits are readable or writable over the API", async () => {
    const counters = await world.clients.editor.from("rate_limits" as never).select("*").limit(1);
    expect(counters.error).not.toBeNull();
    const limits = await world.clients.editor.from("rate_limit_buckets" as never).select("*").limit(1);
    expect(limits.error).not.toBeNull();
    const raise = await world.clients.editor.from("rate_limit_buckets" as never).update({ max_hits: 1_000_000 } as never).eq("bucket" as never, "invitations" as never);
    expect(raise.error).not.toBeNull();
  });
});
