/**
 * Pure helpers behind `npm run docs:api` (scripts/docs/build-api.ts). Tested in openapi.test.ts.
 *
 * PostgREST's own spec lists every table with every verb, whatever the grants say. These helpers cut it
 * down to what the `authenticated` role really holds, then say who may call each operation. Anything
 * left undocumented throws, so a new table or function can't ship without a line here.
 */
import { ADMIN_PERMISSIONS, PERMISSIONS, type Permission } from "../../supabase/functions/_shared/domain/permissions.ts";

export type Schema = Record<string, unknown>;
export type Operation = {
  description?: string;
  responses?: Record<string, { description?: string; schema?: unknown }>;
  "x-access"?: string;
  "x-permissions"?: { permission: Permission; roles: string[] };
  [key: string]: unknown;
};
export type Spec = {
  paths: Record<string, Record<string, Operation>>;
  definitions?: Record<string, { properties?: Record<string, unknown>; required?: string[]; [key: string]: unknown }>;
  parameters?: Record<string, unknown>;
  [key: string]: unknown;
};

/** One row of the privilege query in build-api.ts: what `authenticated` may do with one column. */
export interface ColumnPrivilege {
  table: string;
  column: string;
  select: boolean;
  insert: boolean;
  update: boolean;
}
export type TableGrants = { get: boolean; post: boolean; patch: boolean; delete: boolean; columns: string[] };

const VERBS = ["get", "post", "patch", "delete", "put", "head"] as const;

/** Column privileges -> which verbs PostgREST will accept on each table, and which columns are visible. */
export function grantsFrom(columns: ColumnPrivilege[], deletable: string[]): Record<string, TableGrants> {
  const grants: Record<string, TableGrants> = {};
  for (const c of columns) {
    const g = (grants[`/${c.table}`] ??= { get: false, post: false, patch: false, delete: deletable.includes(c.table), columns: [] });
    g.get ||= c.select;
    g.post ||= c.insert;
    g.patch ||= c.update;
    if (c.select || c.insert || c.update) g.columns.push(c.column);
  }
  return grants;
}

/**
 * Removes operations the role can't call, then the definitions, columns and parameters only they used.
 * Returns what it removed ("verb /path"), so build-api.ts can print it.
 */
export function pruneToGrants(spec: Spec, grants: Record<string, TableGrants>, executable: string[]): string[] {
  const removed: string[] = [];
  const allowed = (path: string, verb: string) => {
    if (path === "/") return true;
    if (path.startsWith("/rpc/")) return executable.includes(path.slice(5));
    const g = grants[path];
    if (!g) throw new Error(`No privilege data for ${path}. Is it in the public schema? Check the query in build-api.ts.`);
    return verb in g && g[verb as keyof TableGrants] === true;
  };
  for (const [path, verbs] of Object.entries(spec.paths)) {
    for (const verb of Object.keys(verbs).filter((v) => (VERBS as readonly string[]).includes(v))) {
      if (!allowed(path, verb)) {
        delete verbs[verb];
        removed.push(`${verb} ${path}`);
      }
    }
    if (!Object.keys(verbs).some((v) => (VERBS as readonly string[]).includes(v))) delete spec.paths[path];
  }

  const tableOf = (name: string) => name.replace(/^body\./, "").replace(/^rowFilter\./, "").split(".")[0]!;
  const visible = (table: string) => grants[`/${table}`]?.columns ?? [];
  for (const [table, def] of Object.entries(spec.definitions ?? {})) {
    if (!spec.paths[`/${table}`]) {
      delete spec.definitions![table];
      continue;
    }
    for (const column of Object.keys(def.properties ?? {})) {
      if (!visible(table).includes(column)) delete def.properties![column];
    }
    if (def.required) def.required = def.required.filter((c) => visible(table).includes(c));
  }
  for (const name of Object.keys(spec.parameters ?? {})) {
    if (!name.startsWith("body.") && !name.startsWith("rowFilter.")) continue;
    const table = tableOf(name);
    const column = name.startsWith("rowFilter.") ? name.split(".")[2]! : null;
    if (!spec.paths[`/${table}`] || (column && !visible(table).includes(column))) delete spec.parameters![name];
  }
  // Operations point at shared parameters by $ref; drop the refs whose parameter just went.
  const known = (ref: unknown) => typeof ref !== "string" || !ref.startsWith("#/parameters/") || ref.slice(13) in (spec.parameters ?? {});
  for (const verbs of Object.values(spec.paths)) {
    for (const op of Object.values(verbs)) {
      if (Array.isArray(op.parameters)) op.parameters = op.parameters.filter((p: { $ref?: unknown }) => known(p.$ref));
    }
  }
  return removed;
}

const who = (p: Permission) => [...PERMISSIONS[p], ...(ADMIN_PERMISSIONS.includes(p) ? ["admin"] : [])];
type Access = { permission: Permission; also?: string } | { who: string };

/** Who may call each REST operation. Keep in step with the RLS policies and grants in supabase/migrations. */
export const TABLE_ACCESS: Record<string, Partial<Record<string, Access>>> = {
  "/": { get: { who: "Any signed-in user." } },
  "/workspaces": {
    get: { permission: "workspace.read" },
    patch: { permission: "workspace.update", also: "Only `name` can change." },
    delete: { permission: "workspace.delete" },
  },
  "/my_workspaces": { get: { who: "Any signed-in user; returns only their own memberships." } },
  "/workspace_members": {
    get: { permission: "members.read" },
    patch: { permission: "members.manage", also: "Only `role` can change. A workspace always keeps one owner." },
    delete: { permission: "members.manage", also: "Any member may also remove themselves (leave). A workspace always keeps one owner." },
  },
  "/invitations": {
    get: { permission: "members.manage", also: "`token_hash` is never readable." },
    delete: { permission: "members.manage", also: "Revokes a pending invitation." },
  },
  "/notes": {
    get: { permission: "notes.read" },
    post: { permission: "notes.create", also: "`created_by` must be the caller." },
    patch: { permission: "notes.update", also: "Only `title` and `body` can change." },
    delete: { permission: "notes.delete" },
  },
  "/note_attachments": {
    get: { permission: "attachments.read" },
    post: { permission: "attachments.create", also: "Upload the file to the private `attachments` bucket first (ADR 0006)." },
    delete: { permission: "attachments.delete", also: "The stored file is queued and removed by attachments-cleanup." },
  },
  "/profiles": {
    get: { who: "Any signed-in user: their own profile and those of people they share a workspace with. App admins read all." },
    patch: { who: "Any signed-in user, on their own profile. Only `display_name` can change." },
  },
  "/user_roles": { get: { who: "Any signed-in user; returns only their own app roles." } },
  "/role_permissions": { get: { who: "Any signed-in user. The permission matrix is not secret." } },
};

const uuid = { type: "string", format: "uuid" };
type Rpc = { who: string; returns: Schema };
/** Database functions: who may call them and what they return. Keep in step with supabase/migrations. */
export const RPC_ACCESS: Record<string, Rpc> = {
  create_workspace: { who: "Any signed-in user. Creates the workspace and makes the caller its owner, together.", returns: uuid },
  authorize: { who: "Any signed-in user. Answers whether the caller holds a permission in a workspace.", returns: { type: "boolean" } },
  get_invitation: {
    who: "The invited person (signed in with the invited email) holding the link's id and token. Same empty answer for every failure.",
    returns: {
      type: "array",
      items: {
        type: "object",
        properties: { workspace_name: { type: "string" }, role: { type: "string", enum: ["viewer", "editor"] }, email: { type: "string" }, expires_at: { type: "string", format: "date-time" } },
      },
    },
  },
  accept_invitation: {
    who: "The invited person (signed in with the invited email) holding the link's id and token. Single use. Returns the workspace id.",
    returns: uuid,
  },
  create_invitation: {
    who: "Requires **members.manage**: owner. Rate limited (20 per hour). Prefer the invitations edge function, which also emails the link.",
    returns: uuid,
  },
  consume_rate_limit: { who: "Any signed-in user; counts against the caller's own bucket. Used by other functions.", returns: { type: "boolean" } },
  export_my_data: {
    who: "Any signed-in user; returns only their own data. Notes and files only from workspaces they can still read.",
    returns: {
      type: "object",
      properties: {
        exported_at: { type: "string", format: "date-time" },
        profile: { type: "object" },
        app_roles: { type: "array", items: { type: "string" } },
        memberships: { type: "array", items: { type: "object" } },
        notes: { type: "array", items: { type: "object" } },
        attachments: { type: "array", items: { type: "object" } },
      },
    },
  },
  delete_my_account: {
    who: "Any signed-in user, on their own account. Refused while they are the only owner of a workspace that has other members.",
    returns: { type: "null" },
  },
};

const sentence = (a: Access) => ("permission" in a ? `Requires **${a.permission}**: ${who(a.permission).join(", ")}.${a.also ? ` ${a.also}` : ""}` : a.who);

/** Adds x-access to every operation (x-permissions where a matrix permission applies) and RPC response schemas. */
export function annotate(spec: Spec): void {
  const missing: string[] = [];
  for (const [path, verbs] of Object.entries(spec.paths)) {
    if (path.startsWith("/functions/")) continue; // described in build-api.ts with their own access
    for (const [verb, op] of Object.entries(verbs)) {
      if (!(VERBS as readonly string[]).includes(verb)) continue;
      const rpc = path.startsWith("/rpc/") ? RPC_ACCESS[path.slice(5)] : undefined;
      const access = rpc ? { who: rpc.who } : TABLE_ACCESS[path]?.[verb];
      if (!access) {
        missing.push(`${verb} ${path}`);
        continue;
      }
      if ("permission" in access) op["x-permissions"] = { permission: access.permission, roles: who(access.permission) };
      op["x-access"] = sentence(access);
      op.description = op.description ? `${op.description}\n\n${sentence(access)}` : sentence(access);
      if (rpc) op.responses = { ...op.responses, 200: { description: "OK", schema: rpc.returns } };
    }
  }
  if (missing.length) {
    throw new Error(`Say who may call ${missing.join(", ")}: add it to TABLE_ACCESS or RPC_ACCESS in scripts/docs/openapi.ts.`);
  }
}
