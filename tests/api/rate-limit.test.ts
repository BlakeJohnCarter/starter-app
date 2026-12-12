/** consume_rate_limit(): a fixed-window counter per caller, used by edge functions and the MCP server. */
import { beforeAll, describe, expect, it } from "vitest";
import { buildWorld, type World } from "./support/actors.ts";

let world: World;
beforeAll(async () => {
  world = await buildWorld();
});

describe("consume_rate_limit()", () => {
  it("allows up to the limit in a window, then refuses", async () => {
    const bucket = `test-${crypto.randomUUID().slice(0, 8)}`;
    const results = [];
    for (let i = 0; i < 3; i++) {
      const { data, error } = await world.clients.editor.rpc("consume_rate_limit", { bucket, max_hits: 2, window_seconds: 60 });
      expect(error).toBeNull();
      results.push(data);
    }
    expect(results).toEqual([true, true, false]);
  });

  it("counts each caller separately", async () => {
    const bucket = `test-${crypto.randomUUID().slice(0, 8)}`;
    await world.clients.editor.rpc("consume_rate_limit", { bucket, max_hits: 1, window_seconds: 60 });
    const other = await world.clients.viewer.rpc("consume_rate_limit", { bucket, max_hits: 1, window_seconds: 60 });
    expect(other.data).toBe(true);
  });

  it("anon cannot call it", async () => {
    const { error } = await world.clients.anon.rpc("consume_rate_limit", { bucket: "x", max_hits: 1, window_seconds: 60 });
    expect(error).not.toBeNull();
  });

  it("the counters themselves are not readable over the API", async () => {
    const { error } = await world.clients.editor.from("rate_limits" as never).select("*").limit(1);
    expect(error).not.toBeNull();
  });
});
