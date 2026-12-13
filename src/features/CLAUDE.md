# Feature slices

Every feature folder has the same shape. Copy `notes/` when starting a new one (or use the
`new-resource` skill).

| File | Does | May import |
|------|------|-----------|
| `api.ts` | Every Supabase call for this resource. Plain async functions, typed by `database.types.ts`, errors through `unwrap()` | `@/lib/supabase`, `@domain/*` |
| `queries.ts` | A key factory (`noteKeys`) + `useX` / `useXMutation` hooks. Mutations invalidate by key | `./api`, React Query |
| `components/` | Presentational pieces. Props in, callbacks out. ≤150 lines each | `../queries` hooks only when they own a slice of data; types from `../api` |
| `<Name>Page.tsx` / `<Name>Panel.tsx` | Composition: wire hooks to components | `./queries`, `./components`, other features' `index.ts` |
| `index.ts` | The public surface. Other features import only this | — |

Rules:
- Permission checks in the UI use `can(role, "x.y")` from `@domain/permissions.ts`, or `policies.<resource>.<action>(actor, record)`
  from `@domain/policies.ts` when the answer depends on the row (e.g. the last owner). Courtesy only: the database decides.
- Forms: react-hook-form + the zod schema from `@domain/*` (same schema the server uses).
- Ids for form fields come from `useId()` — two forms on one page must not share ids.
- New query keys go in the feature's key factory; never inline array keys in components.
- Write the e2e or unit test before the component (see root `CLAUDE.md`).
