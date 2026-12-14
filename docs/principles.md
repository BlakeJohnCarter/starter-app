# How we build software here

**This is the one page to read first.** It says what the starter app is for, the engineering principles
behind it, and how AI agents are set up to follow them. Everything else in `docs/` is detail behind a line
on this page. If a rule here and a rule elsewhere disagree, this page is out of date: fix it in the same PR.

## 1. What the starter app is for (the owner's brief)

A template for Supabase + React products, built from what worked and what hurt in ForeverShared. The
owner asked for:

| Ask | Where it lives | State |
|---|---|---|
| Small components; no 2,000-line pages | ESLint `max-lines` 150 / functions 60 (`eslint.config.js`) | Enforced (lint, hook, CI) |
| Database calls in one place per feature | `no-restricted-imports`: only `features/*/api.ts` | Enforced |
| Roles and a permission matrix, defined once | `permissions.ts` → DB seed, `docs/access-matrix.md`, matrix tests | Enforced (drift test) |
| Role checks in the database, not the token | `private.has_permission()` read live in RLS (ADR 0002) | Enforced |
| Every endpoint tested as every role | `tests/api/permission-matrix.test.ts` | Enforced in CI |
| Swagger / API docs | `docs/api/` generated, CI fails if stale | Enforced |
| AI clients can use the app as the user | MCP server, acts as the caller (ADR 0004) | Built; OAuth for third-party clients not built |
| Test first | `tdd` skill, test gate in CI + Stop hook | Partly enforced: proves a test changed, not that it failed first |
| Pull requests only | PR template, CI, CODEOWNERS | **Not enforced**: branch protection needs GitHub Pro on a private repo (#7) |
| A safe development database | Local Supabase in Docker; staging + production hosted | Local stack is about 5 GB of Docker images; laptop runtime #10, cloud sessions #11 |
| Vercel hosting | `vercel.json` with security headers | Config only; not deployed yet |
| Agents that build it the same way | Sections 3 and 4 below | In place; not yet measured |

## 2. Engineering principles

1. **PostgREST is the API, RLS is the authorization.** Reads and single-table writes go straight to the
   table. Who may do what is decided in Postgres, never in a component (`docs/architecture.md`).
2. **One source of truth, generated everywhere else.** Permissions, types, API docs and the access matrix
   are generated from code and checked for drift. Never hand-edit a generated file.
3. **Act as the caller.** Edge functions and MCP tools forward the user's token. The service role is for
   the one step the caller cannot do, after authorizing as the caller.
4. **Shared rules are shared code.** A rule the browser and the server both need lives in
   `supabase/functions/_shared/domain/`, imported by both.
5. **Test at the layer that proves the behaviour.** Access → HTTP test per role. Screen → Playwright.
   Pure rule → unit test. Write it first and watch it fail for the right reason.
6. **Small, reviewable changes.** One issue per PR. A PR a human cannot review in one sitting is a risk, not
   progress.
7. **Consent and privacy by default.** No one joins a workspace without accepting. Store the least you
   can, log ids not people (`docs/privacy.md`).
8. **Exact identity comparisons.** Emails and ids use `=`, never `like`/`ilike` (semgrep rule).
9. **Errors and refusals are different things.** "The check failed" is a 500; "you may not" is a 403/429.
   Never let one pose as the other.
10. **Build what a product needs, not what a template might need.** New patterns go in when a real product
    needs them (`priority:low` issues, see `docs/issues.md`).

## 3. Context engineering: what an agent knows

Context is the agent's working memory. Every always-loaded line costs attention on every turn.

1. **Main is the memory.** An agent only knows what is on `main` (plus its own branch). Findings left on
   an unmerged branch or in a chat are lost to the next session. Land them in a PR.
2. **Progressive disclosure.** Root `CLAUDE.md` is a short map. Folder `CLAUDE.md` files load when the
   agent works in that folder. Skills load when a task matches. `docs/` is read on demand.
3. **Rules live next to the code they govern** and change in the same PR as that code.
4. **Prose is for why and for judgement.** Anything checkable becomes a lint, semgrep, test or hook rule,
   and the prose line points at it.
5. **Lessons become checks.** A repeated mistake goes in `docs/lessons.md`; when it repeats, it becomes a
   check and leaves the prose.
6. **Docs describe what is true, not what is intended.** Mark anything not yet enforced as such.

## 4. Harness engineering: what an agent can do, and how fast it learns it was wrong

Fastest feedback first: lint on every edit (PostToolUse) → typecheck, unit tests, migration rules and the
test gate before a turn ends (Stop) → a command guard (PreToolUse) → CI on the PR → human review → deploy
approval. Details: `docs/harness.md`.

1. **Fast feedback beats strict gates.** An error 2 seconds after the edit is fixed in place.
2. **An error message is an instruction.** Every check says what to do instead.
3. **Fail closed when a check cannot run.** A hook that cannot find its tool blocks with "run npm ci";
   it does not pass silently.
4. **Guards are guard rails, not security.** Real enforcement is server-side: branch protection, CI,
   GitHub environments.
5. **Test the harness like product code.** Hooks and gates have tests, including the bypasses someone
   else found. The author of a check is the worst person to list its holes.
6. **Measure it.** Until a harness eval runs real tasks and records pass rate and cost, every harness
   change is a guess (`docs/research/` on PR #4).

## 5. How a change flows

Issue → branch → failing test (committed) → smallest fix → `npm run check` → PR (template) → CI green →
review (CODEOWNERS for access and schema) → merge → database deploy to staging → manual promote to production.

## 6. Where things are

| Need | Read |
|---|---|
| The agent rules | [CLAUDE.md](../CLAUDE.md) and the `CLAUDE.md` in each folder |
| How the layers fit | [architecture.md](architecture.md) |
| How the agent setup works | [harness.md](harness.md) |
| What went wrong and what changed | [lessons.md](lessons.md) |
| What's missing | GitHub Issues, see [issues.md](issues.md#reading-the-backlog) |
| Why a decision was made | [decisions/](decisions/) |
| Who can do what | [access-matrix.md](access-matrix.md) |
| Testing, environments, deploy, operations, privacy, MCP | [testing.md](testing.md) · [environments.md](environments.md) · [deploy.md](deploy.md) · [operations.md](operations.md) · [privacy.md](privacy.md) · [mcp.md](mcp.md) |
