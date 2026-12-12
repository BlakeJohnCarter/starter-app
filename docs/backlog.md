# Backlog

What the template is missing. First audit 2026-12-09; updated 2026-12-12 after PR #3 and its review; open items moved to GitHub Issues #7–#35
([reviews/pr-3-harness-review.md](reviews/pr-3-harness-review.md)). **P0** = bug or broken promise.
**P1** = every product needs it, or it is dangerous to copy wrong. **P2** = add when a real product needs it.

Only add to the template what a real product has needed (`principles.md` §2.10).

## Open: GitHub Issues

The open backlog lives in **GitHub Issues** (https://github.com/BlakeJohnCarter/starter-app/issues), one issue
per item, so there is one list and it can't drift from this file. Milestones: Template, Security, Tech Debt.
Labels: `priority:high` (P0), `priority:medium` (P1), `priority:low` (P2), `harness`, `needs-blake-decision`.

Start with: #7 (branch protection), #10 (local Supabase on the laptop), #11 (Supabase in cloud agent
sessions), #12 (harness eval).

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
