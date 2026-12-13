/**
 * The permission matrix: the ONE source of truth for who may do what.
 *
 * Read by:
 *  - the browser (`@domain/permissions`) to show or hide controls (courtesy only),
 *  - edge functions and the MCP server (same file, Deno import),
 *  - `npm run docs:matrix`, which writes docs/access-matrix.md,
 *  - a test that fails if the `role_permissions` seed in the migrations drifts from it.
 *
 * The database is the authority: RLS policies call `private.has_permission()`,
 * which reads the seeded `role_permissions` table. Change this file and the seed together.
 */

/** Roles a user holds inside ONE workspace (row in `workspace_members`). */
export const WORKSPACE_ROLES = ["viewer", "editor", "owner"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

/** App-wide roles (row in `user_roles`). Kept tiny on purpose. */
export const APP_ROLES = ["admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const PERMISSIONS = {
  "workspace.read": ["viewer", "editor", "owner"],
  "workspace.update": ["owner"],
  "workspace.delete": ["owner"],
  "members.read": ["viewer", "editor", "owner"],
  "members.manage": ["owner"],
  "notes.read": ["viewer", "editor", "owner"],
  "notes.create": ["editor", "owner"],
  "notes.update": ["editor", "owner"],
  "notes.delete": ["editor", "owner"],
  "attachments.read": ["viewer", "editor", "owner"],
  "attachments.create": ["editor", "owner"],
  "attachments.delete": ["editor", "owner"],
} as const satisfies Record<string, readonly WorkspaceRole[]>;

export type Permission = keyof typeof PERMISSIONS;

/**
 * What an app admin may do across every workspace. Admins are support staff:
 * they can read, not write. Least privilege; add here deliberately. They cannot open
 * users' files (no attachments.read): support needs metadata, not the contents.
 */
export const ADMIN_PERMISSIONS: readonly Permission[] = ["workspace.read", "members.read", "notes.read"];

export function can(role: WorkspaceRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly WorkspaceRole[]).includes(role);
}

export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
  return typeof value === "string" && (WORKSPACE_ROLES as readonly string[]).includes(value);
}

/** Who is asking, as the policies see them. `role` is their role in the workspace in question, if any. */
export interface Actor {
  userId: string;
  role: WorkspaceRole | null;
  isAdmin: boolean;
}

/**
 * The full role rule, members and admins together: exactly what `private.has_permission()` OR
 * `private.admin_can()` answer in the database. permission-matrix.test.ts proves they agree.
 */
export function allows(actor: Actor, permission: Permission): boolean {
  return can(actor.role, permission) || (actor.isAdmin && ADMIN_PERMISSIONS.includes(permission));
}
