/**
 * Pundit's `verify_authorized`, for edge functions: every entry point proves who is calling, and nothing
 * reaches the service role before the caller was authorized (access-matrix rule R8). A static check, so it
 * catches the forgotten call in review time, not in production. The database still has the last word.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkEdgeFunction } from "./edge-authz.ts";

describe("checkEdgeFunction", () => {
  it("accepts a function that authenticates and authorizes with the typed helper", () => {
    const src = [
      "const caller = userClient(req);",
      "if (!(await requireUser(caller))) return fail(401);",
      'if (!(await authorizeCaller(caller, workspaceId, "members.manage"))) return fail(403);',
      "const admin = serviceClient();",
    ].join("\n");
    expect(checkEdgeFunction(src)).toEqual([]);
  });

  it("accepts a service-key-only job (cron)", () => {
    const src = 'if (!safeEqual(req.headers.get("Authorization") ?? "", `Bearer ${key}`)) return fail(403);\nconst admin = serviceClient();';
    expect(checkEdgeFunction(src)).toEqual([]);
  });

  it("flags a function that never checks who is calling", () => {
    expect(checkEdgeFunction("return ok({ hello: 1 });")).toEqual([expect.stringContaining("requireUser")]);
  });

  it("flags the service role used before the caller was authorized", () => {
    const src = [
      "const caller = userClient(req);",
      "await requireUser(caller);",
      "const admin = serviceClient();",
      'await authorizeCaller(caller, ws, "members.manage");',
    ].join("\n");
    expect(checkEdgeFunction(src)).toEqual([expect.stringContaining("serviceClient")]);
  });

  it("flags the untyped rpc('authorize') so a misspelt permission cannot slip through", () => {
    const src = 'await requireUser(caller);\nawait caller.rpc("authorize", { workspace_id: ws, permission: "members.mange" });';
    expect(checkEdgeFunction(src)).toEqual([expect.stringContaining("authorizeCaller")]);
  });

  it("every edge function in this repo passes", () => {
    const dir = "supabase/functions";
    const names = readdirSync(dir).filter((n) => !n.startsWith("_") && !n.includes("."));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(checkEdgeFunction(readFileSync(`${dir}/${name}/index.ts`, "utf8")), name).toEqual([]);
    }
  });
});
