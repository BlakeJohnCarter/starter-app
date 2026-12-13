import { describe, expect, it } from "vitest";
import { allows, can, PERMISSIONS, WORKSPACE_ROLES } from "./permissions.ts";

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

describe("allows()", () => {
  const member = (role: "viewer" | "editor" | "owner") => ({ userId: "u1", role, isAdmin: false });
  const admin = { userId: "a1", role: null, isAdmin: true };
  const outsider = { userId: "o1", role: null, isAdmin: false };

  it("follows the workspace role", () => {
    expect(allows(member("editor"), "notes.update")).toBe(true);
    expect(allows(member("viewer"), "notes.update")).toBe(false);
  });

  it("lets an admin read across workspaces but never write", () => {
    expect(allows(admin, "notes.read")).toBe(true);
    expect(allows(admin, "notes.update")).toBe(false);
    expect(allows(admin, "attachments.read")).toBe(false);
  });

  it("denies an outsider everything", () => {
    for (const permission of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) {
      expect(allows(outsider, permission)).toBe(false);
    }
  });
});
