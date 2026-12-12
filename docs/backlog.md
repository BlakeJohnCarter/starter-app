# Backlog

What the template is missing. First audit 2026-12-09; updated 2026-12-12 after PR #3 and its review
([reviews/pr-3-harness-review.md](reviews/pr-3-harness-review.md)). **P0** = bug or broken promise.
**P1** = every product needs it, or it is dangerous to copy wrong. **P2** = add when a real product needs it.

Only add to the template what a real product has needed (`principles.md` §2.10).

## Open

### Owner decisions

| P | Item |
|---|------|
| P0 | GitHub Pro (or public repo) so branch protection and production approval can be enforced |
| P0 | Issue tracker: PR #1 (Linear) or PR #2 (GitHub Issues). Both open, they conflict |
| P1 | Supabase staging + production projects, GitHub environment secrets; Vercel project |

### Harness and context engineering

| P | Item | Why |
|---|------|-----|
| P0 | **Local Supabase in cloud agent sessions** (setup script or cached images) | Root cause of lessons L6 and L8 and most of PR #3's cost |
| P0 | **Harness eval**: 20–30 real tasks run headless, graded by the repo's checks, cost recorded | Keystone from the PR #4 research. Until it runs, harness changes are guesses |
| P1 | **No formatter** (Prettier or Biome) run on write and in `check` | Whitespace churn between agents and humans |
| P1 | CI pushes regenerated `database.types.ts` and `docs/api/` to PR branches | So no agent hand-writes them (L6) |
| P1 | Test gate proves "a test changed", not "a test failed first" or that it relates to the code | Review finding 3 |
| P1 | Lint/semgrep rule: check an `rpc()` result's `error` before its `data` | L7 |
| P1 | `lint-edited-file.sh` passes silently when `jq` is missing | Fail closed (`principles.md` §4.3) |
| P1 | Stale-reference check for backticked paths in `*.md`, skills and comments | Two stale references survived three days |
| P1 | Skills: `new-edge-function`, `new-mcp-tool`, `fix-bug` | Common jobs with no procedure |
| P1 | RLS reviewer subagent (`.claude/agents/`) for migrations | CODEOWNERS is a human, and unenforced |
| P2 | Trim root `CLAUDE.md` back to a map: rules that are now checks become one-line pointers | Grew 73 → 80 lines in PR #3 |
| P2 | Pin `@playwright/mcp` in `.mcp.json` | Supply-chain drift |
| P2 | `docs/product.md` stub for each product's domain context | Template has architecture context only |

### Product basics

| P | Item |
|---|------|
| P1 | Password reset flow |
| P1 | Email confirmation "check your inbox" state after sign-up |
| P1 | Pagination in the example (`listNotes` fetches up to 1,000 rows) |
| P1 | Profile page: set `display_name` |
| P1 | Workspace settings: rename and delete (RLS allows, no UI) |
| P1 | Owners can insert invitations directly over REST, skipping the rate limit (move into a DB function) |
| P1 | One error shape: PostgREST `{code, message}` vs edge `{success, error, code}` |
| P2 | Incoming webhook example (Stripe-style signature check, idempotency) |
| P2 | Magic link / Google sign-in |
| P2 | MCP `update_note` / `delete_note` |
| P2 | Accessibility checks (axe) in Playwright |
| P2 | Development seed with demo users and data |

## Done

| Item | Where |
|------|-------|
| Invite `ilike` wildcard bug → consent-based invitations | PR #3 (ADR 0005) |
| Error boundary, Sentry, JSON logs with request ids | PR #3 |
| Rate limits on edge functions and MCP; CORS allow-list | PR #3 |
| Storage example, audit log, data export, account deletion, privacy page | PR #3 |
| Dependabot, `.nvmrc`, restore runbook (`docs/operations.md`) | PR #3 |
| Stop hook runs unit tests and the test gate; PreToolUse command guard | PR #3 |
| Guard bypasses (refspecs, `+`, `-C`, other `.env` readers); guard no longer needs `jq` | This review |
| Stop-hook test gate blocked the "commit the failing test first" order | This review |
| `ilike` on emails/ids is a semgrep rule with a test, not prose | This review |
| Password rule shared by client and server, drift-tested against config | This review |
| Stale references in `seed.sql` and `mcp/tools.ts`; duplicate step number in `supabase/functions/CLAUDE.md` | This review |
| One entry page for principles (`principles.md`) and a lessons log (`lessons.md`) | This review |
