import { describe, expect, it } from "vitest";
import { can, PERMISSIONS, WORKSPACE_ROLES } from "./permissions.ts";

describe("can()", () => {
  it("denies when there is no role", () => {
    expect(can(null, "notes.read")).toBe(false);
    expect(can(undefined, "notes.read")).toBe(false);
  });

  it("viewers read but never write", () => {
    expect(can("viewer", "notes.read")).toBe(true);
    expect(can("viewer", "notes.create")).toBe(false);
    expect(can("viewer", "members.manage")).toBe(false);
  });

  it("only owners manage members", () => {
    expect(WORKSPACE_ROLES.filter((r) => can(r, "members.manage"))).toEqual(["owner"]);
  });

  it("every permission is granted to owner (no orphan permissions)", () => {
    for (const permission of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) {
      expect(can("owner", permission)).toBe(true);
    }
  });
});
