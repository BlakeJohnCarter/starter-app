/**
 * The pure helpers behind `npm run docs:api` (scripts/docs/openapi.ts): keep only what the signed-in role
 * may call, and say who may call each operation. api-spec.test.ts checks the committed result.
 */
import { describe, expect, it } from "vitest";
import { annotate, grantsFrom, pruneToGrants, type ColumnPrivilege, type Spec } from "./openapi.ts";

const col = (table: string, column: string, p: Partial<ColumnPrivilege> = {}): ColumnPrivilege => ({
  table, column, select: false, insert: false, update: false, ...p,
});

describe("grantsFrom", () => {
  it("maps column privileges to verbs, and table delete to delete", () => {
    const grants = grantsFrom(
      [col("notes", "id", { select: true }), col("notes", "title", { select: true, insert: true, update: true }), col("audit_log", "id")],
      ["notes"],
    );
    expect(grants["/notes"]).toEqual({ get: true, post: true, patch: true, delete: true, columns: ["id", "title"] });
    expect(grants["/audit_log"]).toEqual({ get: false, post: false, patch: false, delete: false, columns: [] });
  });
});

const spec = (): Spec => ({
  paths: {
    "/": { get: { responses: { 200: { description: "OK" } } } },
    "/notes": {
      get: { parameters: [{ $ref: "#/parameters/rowFilter.notes.id" }, { $ref: "#/parameters/rowFilter.notes.secret" }], responses: {} },
      post: { responses: {} },
      delete: { responses: {} },
    },
    "/audit_log": { get: { responses: {} } },
    "/rpc/create_workspace": { post: { responses: {} } },
    "/rpc/internal_only": { post: { responses: {} } },
  },
  definitions: {
    notes: { properties: { id: {}, secret: {} } },
    audit_log: { properties: { id: {} } },
  },
  parameters: {
    "rowFilter.notes.id": {}, "rowFilter.notes.secret": {}, "body.notes": {}, "rowFilter.audit_log.id": {}, "body.audit_log": {}, select: {},
  },
});

describe("pruneToGrants", () => {
  const grants = {
    "/notes": { get: true, post: false, patch: false, delete: true, columns: ["id"] },
    "/audit_log": { get: false, post: false, patch: false, delete: false, columns: [] },
  };

  it("drops operations, paths, definitions and parameters the role cannot use", () => {
    const s = spec();
    const removed = pruneToGrants(s, grants, ["create_workspace"]);
    expect(Object.keys(s.paths)).toEqual(["/", "/notes", "/rpc/create_workspace"]);
    expect(Object.keys(s.paths["/notes"]!)).toEqual(["get", "delete"]);
    expect(Object.keys(s.definitions!)).toEqual(["notes"]);
    expect(Object.keys(s.definitions!.notes!.properties!)).toEqual(["id"]);
    expect(Object.keys(s.parameters!)).toEqual(["rowFilter.notes.id", "body.notes", "select"]);
    expect(s.paths["/notes"]!.get!.parameters).toEqual([{ $ref: "#/parameters/rowFilter.notes.id" }]);
    expect(removed).toEqual(["post /notes", "get /audit_log", "post /rpc/internal_only"]);
  });

  it("fails loudly on a table it has no privilege data for, instead of guessing", () => {
    const s = spec();
    s.paths["/mystery"] = { get: { responses: {} } };
    expect(() => pruneToGrants(s, grants, ["create_workspace"])).toThrow(/mystery/);
  });
});

describe("annotate", () => {
  it("tags every operation with who may call it and keeps x-permissions for matrix permissions", () => {
    const s: Spec = { paths: { "/notes": { delete: { responses: {} } }, "/rpc/create_workspace": { post: { responses: {} } } } };
    annotate(s);
    const del = s.paths["/notes"]!.delete!;
    expect(del["x-permissions"]).toEqual({ permission: "notes.delete", roles: ["editor", "owner"] });
    expect(del["x-access"]).toMatch(/notes\.delete/);
    expect(s.paths["/rpc/create_workspace"]!.post!.responses?.[200]?.schema).toEqual({ type: "string", format: "uuid" });
  });

  it("refuses an operation nobody has documented, and says where to document it", () => {
    const s: Spec = { paths: { "/rpc/new_thing": { post: { responses: {} } } } };
    expect(() => annotate(s)).toThrow(/scripts\/docs\/openapi\.ts/);
  });
});
