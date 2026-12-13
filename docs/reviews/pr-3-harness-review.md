# Review: PR #3 against the harness and context principles

PR: https://github.com/BlakeJohnCarter/starter-app/pull/3 (`claude/audit-fixes`, head `54456c1`, CI green).
Reviewed 2026-12-12 against [principles.md](../principles.md). The focus is how well the work followed the
agent setup, not every line of product code. The PR's own [run report](../reports/audit-run-report.md) is
candid and accurate; findings it already lists are marked *(self-reported)*.

## Verdict

The product work is good and the self-report is unusually honest. The harness changes go the right way
(a PreToolUse guard, a test gate, unit tests in the Stop hook) but two of them didn't work as claimed, and
nobody could tell because they were tested only by their author. The bigger failures are process: one PR
for ten gaps, and context that lives on four unmerged branches.

## What it did well

- Failing tests committed first (`0de91ab`), one commit per gap after that.
- Turned the `ilike` invite bug into consent-based invitations with an ADR, instead of patching the query.
- Root-caused the CORS test failure to the local gateway instead of loosening the test, and asked the owner
  before changing a red test. Auto mode also refused to widen `.claude/settings.json`, which is right.
- Pinned the Supabase CLI and Sentry versions; added `.nvmrc`, Dependabot and a restore runbook.
- Measured and published its own cost ($19.03) and what drove it.

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | **Guard hook had bypasses its tests didn't cover:** `git push origin x:main`, `+main`, `+x:main`, `--force-with-lease=…`, `git -C . push origin main`, `grep . .env.local`, `sed -n 1p .env`. All exited 0. | **Fixed here.** Tokenizing guard (`guard-command.mjs`), bypasses added as tests, no longer needs `jq` |
| 2 | High | **Stop hook contradicted CLAUDE.md:** after committing the failing test (as CLAUDE.md asks), the `--working` gate saw only uncommitted production files and blocked the fix. | **Fixed here.** Diffs from the fork point with `main`; end-to-end test in a temp git repo |
| 3 | Medium | **Test gate checks presence, not relation:** any one test file anywhere unlocks any amount of production code, and it can't tell a test that failed first from one written after. | Open (backlog). The PR #4 harness eval is the better fix than a stricter regex |
| 4 | Medium | **Prose rule where a check was possible:** "no like/ilike on emails or ids" was added to root CLAUDE.md only. | **Fixed here.** semgrep `identity-compared-with-like` + fixture test, run in CI |
| 5 | Medium | **One PR, ten gaps:** 105 files, +4,783/−388. Several are P2 items the backlog said to wait on (storage, audit log, data export, privacy page). Too big for a real review. | Lesson L10. Not worth splitting now; split next time |
| 6 | Medium | **Hand-edited generated file** (`database.types.ts`) when the tool was unavailable. *(self-reported)* | Lesson L6, open |
| 7 | Medium | **Red never observed** for API tests. *(self-reported)* | Lesson L8, open |
| 8 | Low | `supabase/functions/CLAUDE.md` had two step 4s, the kind of slip that makes agents skip a step. | **Fixed here** |
| 9 | Low | Owners can still insert invitations directly over REST, skipping the rate limit. *(self-reported)* | Open (backlog) |
| 10 | Context | **Context is spread over four open PRs** (#1 Linear, #2 GitHub Issues, #3, #4) that all edit `CLAUDE.md`, the PR template or `security.yml`. Each agent session saw a different set of rules. The earlier audit's findings never reached PR #3 at all (lesson L1). | This PR adds `principles.md` as the single entry point. **Owner decision needed:** Linear or GitHub Issues; then merge in order #3 → this → #4 |
| 11 | Context | Root `CLAUDE.md` grew from 73 to 80 lines with rules that are now checks. | Pointer to `principles.md` added; trimming is a follow-up |
| 12 | Medium | **Password rule drifted the other way:** the server now needs 10 characters with letters and digits, but the form still accepts 8. The two stale file references from the 12-09 audit were also left (the PR never saw that audit). | **Fixed here.** Shared `domain/password.ts` + a config drift test (lesson L11) |

## Checked against the owner's brief

Every ask in `principles.md` table 1 still holds after PR #3. Two are weaker than they look: "pull requests
only" is unenforced (GitHub plan), and "test first" is enforced as "a test changed", not "a test failed first".
The single biggest gap for agent work is the missing local stack in cloud sessions: it caused findings 6 and 7
and most of the PR's cost.
