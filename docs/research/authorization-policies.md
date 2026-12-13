# Authorization policies in Node: what teams use, and what this repo needs

December 2026. Question: how do Node teams do Pundit-style authorization (who may do what, checked in code),
and should the starter app bring one in?

## Short answer

This repo already had most of Pundit: one permission matrix in code (`permissions.ts`), seeded into the
database, enforced by RLS, and proven per role over the real API. RLS also does Pundit's `policy_scope`
(list only what you may see) for free. What was missing was the **record-aware** half (rules that depend on
the row, like "you may remove yourself" and "never the last owner") and Pundit's **`verify_authorized`**
(catch the endpoint that forgot to check). Those are added; no library is.

## What Pundit is

A plain class per model, built from `(user, record)`, with one boolean method per action (`update?`).
`authorize(record)` raises when the method says no. `policy_scope` returns the records a user may see.
`verify_authorized` fails an action that never called `authorize`; Pundit's own README says it is a
development aid, not a security mechanism. Source: [Pundit README](https://raw.githubusercontent.com/varvet/pundit/main/README.md).

## Options in Node

| Option | Model | Where policy lives | Fit here |
|--------|-------|--------------------|----------|
| Hand-rolled Pundit-style functions | Any | TypeScript, next to the code | **Chosen.** Zero dependencies, runs in browser and Deno edge functions, easy to test against the database |
| [CASL](https://raw.githubusercontent.com/stalniy/casl/master/README.md) | RBAC + attribute conditions (Mongo-style) | JS rules, isomorphic | Good for a Node/Prisma or Mongoose server. Its conditions would be a second rule language beside SQL with nothing to check they agree |
| [Casbin](https://casbin.apache.org/docs/rbac-with-domains) | ACL/RBAC/ABAC via a model file; "RBAC with domains" fits tenants | Model `.conf` + policy store (adapters) | Duplicates `workspace_members` + `role_permissions` in a second store that must be kept in sync |
| [Cerbos](https://www.cerbos.dev/cerbos-vs-openfga) | Stateless decision point, YAML + CEL policies | Separate service (sidecar) | Strong when many services share policy. A service to run and call for one app whose data is in one Postgres |
| [OpenFGA](https://www.cerbos.dev/cerbos-vs-openfga) / SpiceDB | Zanzibar relationship tuples | Own database | You must write tuples whenever memberships change, with no shared transaction. Worth it for Google-Drive-style nested sharing, not for workspace roles |
| [Oso](https://github.com/osohq/oso) | Polar language | Library (now archived) or Oso Cloud | The open source library is archived and unmaintained; the rest is a hosted service |
| [Supabase RBAC guide](https://supabase.com/docs/guides/database/postgres/custom-claims-and-role-based-access-control-rbac) | `role_permissions` + `authorize()` in RLS, role in the JWT | Postgres | What this repo already does, minus the JWT claim (ADR 0002: roles read live so revocation is immediate) |

## Why not a library

With Supabase, the browser talks to PostgREST directly. Any check in Node or the browser can be skipped by
calling the API with the same token, so **the database must decide**. A policy engine outside Postgres would
be a second source of truth that can drift from RLS. The useful job for code-level policies is to *predict*
the database (show the right buttons, fail early in edge functions) and to be *tested against it*.

If the product later gets a Node server, many services, or nested sharing (folders in folders), revisit:
Cerbos for shared policy across services, OpenFGA for relationship graphs.

## What was built

| Pundit idea | Here |
|-------------|------|
| Policy class per model | `policies.ts`: `policies.note.update(actor)`, `policies.member.remove(actor, member, ctx)` |
| `authorize` | `authorize(allowed, "note.update")` throws `NotAuthorizedError`; edge functions use typed `authorizeCaller()` (asks the database) |
| `policy_scope` | RLS. Nothing to add |
| `verify_authorized` | `npm run security:functions`: every edge function checks its caller and authorizes before the service role |
| Policy specs | `policies.test.ts` (unit), `policy-agreement.test.ts` and `permission-matrix.test.ts` (policy vs real database, every actor) |
