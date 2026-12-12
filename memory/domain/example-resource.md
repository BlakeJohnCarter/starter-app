---
id: domain-example-resource
title: Example resource (workspaces, members, notes)
description: The reference resource every new one copies; where each layer lives and the traps when copying it.
zone: domain
version: 1
updated: 2026-12-12
updated_by: agent:claude-code
source: session_01TYcXYvvKTc8AAvvqj9ENnq
tags: [architecture, resource, permissions, example]
---
# Example resource: workspaces → members → notes

Copy this shape for a new resource with `.claude/skills/new-resource/SKILL.md`. This file holds
only what that skill and the nested `CLAUDE.md` files don't: where to look, and what goes wrong.

| Layer | Where |
|-------|-------|
| Permissions (the one list) | `supabase/functions/_shared/domain/permissions.ts` |
| Access proven per role | `tests/api/permission-matrix.test.ts`, `docs/access-matrix.md` |
| Browser data access | `src/features/notes/api.ts` → `queries.ts` → components |
| Shared browser/edge rule | `supabase/functions/_shared/domain/notes.ts` |
| Edge function (outside service) | `supabase/functions/invite-member` |
| AI agents | `supabase/functions/mcp`, acting as the caller (`docs/decisions/0004-mcp-acts-as-caller.md`) |

## Traps

- A permission added in `permissions.ts` without the seed and matrix test passes unit tests and fails `test:api`.
- `npm run docs:matrix:check` fails CI when `docs/access-matrix.md` is not regenerated.
- After any migration: `npm run db:types && npm run docs:api && npm run docs:matrix`, or CI diffs fail.
