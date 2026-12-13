import { describe, expect, it } from "vitest";
import { allows, type Actor, type Permission } from "./permissions.ts";
import { authorize, NotAuthorizedError, policies } from "./policies.ts";

const owner: Actor = { userId: "owner", role: "owner", isAdmin: false };
const editor: Actor = { userId: "editor", role: "editor", isAdmin: false };
const viewer: Actor = { userId: "viewer", role: "viewer", isAdmin: false };
const admin: Actor = { userId: "admin", role: null, isAdmin: true };
const outsider: Actor = { userId: "outsider", role: null, isAdmin: false };

const soleOwner = { userId: "owner", role: "owner" as const };
const viewerRow = { userId: "viewer", role: "viewer" as const };
const oneOwner = { ownerCount: 1 };
const twoOwners = { ownerCount: 2 };

/** Each role-only policy and the permission it must equal. A new policy without a row here is not tested. */
const ROLE_ONLY: [string, (a: Actor) => boolean, Permission][] = [
  ["workspace.read", policies.workspace.read, "workspace.read"],
  ["workspace.update", policies.workspace.update, "workspace.update"],
  ["workspace.delete", policies.workspace.delete, "workspace.delete"],
  ["note.read", policies.note.read, "notes.read"],
  ["note.create", policies.note.create, "notes.create"],
  ["note.update", policies.note.update, "notes.update"],
  ["note.delete", policies.note.delete, "notes.delete"],
  ["attachment.read", policies.attachment.read, "attachments.read"],
  ["attachment.create", policies.attachment.create, "attachments.create"],
  ["attachment.delete", policies.attachment.delete, "attachments.delete"],
  ["member.read", policies.member.read, "members.read"],
];

describe("role-only policies follow the matrix", () => {
  it.each(ROLE_ONLY)("%s equals allows() for every actor", (_name, policy, permission) => {
    for (const actor of [owner, editor, viewer, admin, outsider]) expect(policy(actor)).toBe(allows(actor, permission));
  });


  it("notes: editors write, viewers read, outsiders nothing", () => {
    expect(policies.note.update(editor)).toBe(true);
    expect(policies.note.update(viewer)).toBe(false);
    expect(policies.note.read(viewer)).toBe(true);
    expect(policies.note.read(outsider)).toBe(false);
  });

  it("admins read workspaces and notes but cannot open files or write", () => {
    expect(policies.workspace.read(admin)).toBe(true);
    expect(policies.note.read(admin)).toBe(true);
    expect(policies.attachment.read(admin)).toBe(false);
    expect(policies.workspace.update(admin)).toBe(false);
  });
});

describe("member.remove (record-aware)", () => {
  it("an owner removes another member", () => {
    expect(policies.member.remove(owner, viewerRow, oneOwner)).toBe(true);
  });

  it("any member may remove themselves (leave)", () => {
    expect(policies.member.remove(viewer, viewerRow, oneOwner)).toBe(true);
  });

  it("a non-owner cannot remove someone else", () => {
    expect(policies.member.remove(editor, viewerRow, oneOwner)).toBe(false);
    expect(policies.member.remove(admin, viewerRow, oneOwner)).toBe(false);
  });

  it("nobody removes the last owner, not even themselves", () => {
    expect(policies.member.remove(owner, soleOwner, oneOwner)).toBe(false);
    expect(policies.member.remove(owner, soleOwner, twoOwners)).toBe(true);
  });
});

describe("member.changeRole (record-aware)", () => {
  it("an owner changes another member's role", () => {
    expect(policies.member.changeRole(owner, viewerRow, "editor", oneOwner)).toBe(true);
  });

  it("only owners change roles, even their own", () => {
    expect(policies.member.changeRole(editor, viewerRow, "editor", oneOwner)).toBe(false);
    expect(policies.member.changeRole(viewer, viewerRow, "owner", oneOwner)).toBe(false);
  });

  it("the last owner cannot be demoted", () => {
    expect(policies.member.changeRole(owner, soleOwner, "editor", oneOwner)).toBe(false);
    expect(policies.member.changeRole(owner, soleOwner, "owner", oneOwner)).toBe(true);
    expect(policies.member.changeRole(owner, soleOwner, "editor", twoOwners)).toBe(true);
  });
});

describe("authorize()", () => {
  it("returns quietly when the policy allows", () => {
    expect(() => authorize(policies.note.update(editor), "note.update")).not.toThrow();
  });

  it("throws NotAuthorizedError naming the action when it does not", () => {
    expect(() => authorize(policies.note.update(viewer), "note.update")).toThrow(NotAuthorizedError);
    expect(() => authorize(false, "member.remove")).toThrow(/member\.remove/);
  });
});
