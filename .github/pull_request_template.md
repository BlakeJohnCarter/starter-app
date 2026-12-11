Fixes TEAM-

<!-- One Linear issue per PR: its ID after "Fixes", at the end of the title and in the branch name.
Use "Part of" if merging shouldn't close it. See .claude/linear.md. -->

## What and why

<!-- One or two sentences. Link the issue. -->

## Tests written first

- [ ] Failing test added before the change (name it): 
- [ ] `npm run check:full` passes locally

## Access

- [ ] No change to who can read or write anything
- [ ] OR: `permissions.ts`, a new migration, `docs/access-matrix.md` and the matrix tests all change in this PR

## Database

- [ ] No migration
- [ ] OR: new migration only (none edited), `npm run db:types && npm run docs:api` committed, backwards-compatible with the live frontend

## Screens

<!-- Screenshots or the Vercel preview URL for UI changes -->
