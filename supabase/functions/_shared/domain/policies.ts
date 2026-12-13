/**
 * Record-aware policies, Pundit style: one object per resource, one function per action, each answering
 * "may this actor do this to this record?". Role-only actions delegate to the matrix in permissions.ts;
 * member actions add the rules that depend on the record (leaving, the last owner).
 *
 * These PREDICT what the database will do. They never replace it: RLS policies, triggers and
 * `private.has_permission()` decide. Use them to show or hide controls, and in edge functions to fail early
 * with a clear 403. tests/api/policy-agreement.test.ts and permission-matrix.test.ts fail if a policy and the
 * database disagree, so a rule changed in one place and not the other cannot ship.
 * See docs/decisions/0007-policies-predict-database-decides.md.
 */
import { allows, type Actor, type WorkspaceRole } from "./permissions.ts";

/** A row of `workspace_members`, as much of it as the rules need. */
export interface MemberRecord {
  userId: string;
  role: WorkspaceRole;
}

/** Facts about the workspace a member rule needs. `ownerCount` mirrors `private.keep_one_owner()`. */
export interface MemberContext {
  ownerCount: number;
}

const isLastOwner = (member: MemberRecord, ctx: MemberContext) => member.role === "owner" && ctx.ownerCount <= 1;

export const policies = {
  workspace: {
    read: (actor: Actor) => allows(actor, "workspace.read"),
    update: (actor: Actor) => allows(actor, "workspace.update"),
    delete: (actor: Actor) => allows(actor, "workspace.delete"),
  },
  note: {
    read: (actor: Actor) => allows(actor, "notes.read"),
    create: (actor: Actor) => allows(actor, "notes.create"),
    update: (actor: Actor) => allows(actor, "notes.update"),
    delete: (actor: Actor) => allows(actor, "notes.delete"),
  },
  attachment: {
    read: (actor: Actor) => allows(actor, "attachments.read"),
    create: (actor: Actor) => allows(actor, "attachments.create"),
    delete: (actor: Actor) => allows(actor, "attachments.delete"),
  },
  member: {
    read: (actor: Actor) => allows(actor, "members.read"),
    /** Owners change anyone's role, but never leave the workspace without an owner. */
    changeRole: (actor: Actor, member: MemberRecord, next: WorkspaceRole, ctx: MemberContext) =>
      allows(actor, "members.manage") && !(isLastOwner(member, ctx) && next !== "owner"),
    /** Owners remove anyone; every member may remove themselves (leave). Never the last owner. */
    remove: (actor: Actor, member: MemberRecord, ctx: MemberContext) =>
      (allows(actor, "members.manage") || (actor.role !== null && member.userId === actor.userId)) &&
      !isLastOwner(member, ctx),
  },
} as const;

/** Thrown by `authorize()`. `action` names what was refused, e.g. "member.remove". */
export class NotAuthorizedError extends Error {
  constructor(readonly action: string) {
    super(`Not allowed: ${action}`);
    this.name = "NotAuthorizedError";
  }
}

/** Pundit's `authorize`: `authorize(policies.note.update(actor), "note.update")` throws when refused. */
export function authorize(allowed: boolean, action: string): void {
  if (!allowed) throw new NotAuthorizedError(action);
}
