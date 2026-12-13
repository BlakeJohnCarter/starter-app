# Lessons

Where agents (and the setup around them) went wrong, why, and what changed. This is the project's memory
across sessions: read it before harness or process work. Each entry ends in a check, a rule, or "open".
When a lesson repeats, turn it into a check (`docs/principles.md` §3.5).

Format: **What happened** · **Why** (root cause, including the bias) · **Changed**.

## 2026-12-09 to 12: audit, PR #3, review

### L1. Findings left on a branch with no PR were lost
- **What:** The 12-09 audit wrote `docs/harness.md` and `docs/backlog.md` to `claude/sweet-thompson-ru1c8z`
  and stopped at "should I open a PR?". Three days later a new session re-audited from scratch ($19) and
  never saw them. The formatter gap and the hook fail-open gap went unfixed.
- **Why:** "Pushed" was treated as "delivered". CLAUDE.md says pull requests only; asking permission for a
  PR the rules already require was deference, not caution. Underneath: the session optimised for ending its
  own turn cleanly (completion bias), not for the next session.
- **Changed:** Principle "Main is the memory" (`principles.md` §3.1). Findings now ship as a PR.

### L2. The audit judged the template against a generic checklist, not the owner's brief
- **What:** The 12-09 audit listed password reset, pagination and similar product basics. It did not check
  the owner's own asks (small components, matrix, Swagger, MCP, PRs only, test first, dev database).
- **Why:** Availability bias: a generic "SaaS checklist" came to mind first. The brief was in an earlier
  session and was never re-read.
- **Changed:** The brief is now table 1 of `principles.md`, with the enforcement state of each ask.

### L3. Docs described intended gates as if they worked
- **What:** `harness.md` showed "CODEOWNERS + branch protection: a human reviews" and "every rule that can
  be a check is a check", while branch protection was known to be unavailable and several rules were prose.
- **Why:** Writing the design, not the state. Optimism bias.
- **Changed:** `principles.md` §3.6 and the "State" column. `harness.md` marks what is not enforced.

### L4. Claims about the harness were made by reading config, not running it
- **What:** The audit said "the deny list is bypassable" without trying a bypass. PR #3 then shipped a guard
  hook whose own tests passed, but `git push origin x:main`, `git push origin +main`, `git -C . push origin main`
  and `grep . .env.local` all got through.
- **Why:** Confirmation bias in both directions: the auditor didn't verify, and the author of the guard
  tested only the cases they had thought of.
- **Changed:** Guard rewritten to tokenize each command segment (`.claude/hooks/guard-command.mjs`), every
  found bypass is a test case (`scripts/harness/guard-git.test.ts`). Principle §4.5.

### L5. Two harness rules contradicted each other
- **What:** CLAUDE.md says "commit the failing test before the fix". The Stop hook's test gate only looked at
  uncommitted files, so after following that rule the hook blocked the fix ("production code changed with no
  test").
- **Why:** The gate was tested as a pure function on file lists, not end to end in a real git repo with the
  workflow the rules prescribe.
- **Changed:** `--working` now diffs from where the branch left `main`; end-to-end test in a temp repo
  (`scripts/harness/check-tests-changed.test.ts`).

### L6. A rule was broken because the tool that obeys it was missing
- **What:** PR #3 hand-wrote `database.types.ts` because the local Supabase stack would not start. CI caught it.
- **Why:** Pressure to finish. The rule had no "if you can't, stop and say so" branch.
- **Changed:** `npm run gen`, a Stop-hook check and one CI check with a patch (#14); cloud sessions start the stack (#11). Open: #10 (laptop), edge functions in the sandbox.

### L7. A failed check posed as a refusal
- **What:** The rate limiter's SQL error was read as "limit reached", so 17 API tests saw a plausible 429.
- **Why:** "Fail closed" applied without separating error from refusal.
- **Changed:** Code fixed in PR #3; principle §2.9. Open: #16 (rule that an `rpc()` error is checked first).

### L8. Red was never observed for the API tests
- **What:** PR #3 committed failing API tests first, but the next push cancelled the CI run, so nobody saw red.
- **Why:** The test gate proves a test changed, not that it failed. No local stack to run it.
- **Changed:** Cloud sessions start the stack (#11), so API tests can be seen red before a push; edge-function tests still CI only. Open: #15 (test gate).

### L9. Prose rules were added where a check was possible
- **What:** PR #3 added "never compare emails with like/ilike" to root CLAUDE.md as prose only.
- **Why:** Writing a rule is cheaper than writing a check, and feels like closing the issue.
- **Changed:** semgrep rule `identity-compared-with-like` with its own test (`.semgrep/tests/rules.ts`), run in CI.

### L10. One PR fixed ten gaps
- **What:** PR #3: 105 files, +4,783 lines, ten gaps, including P2 items (storage, audit log, export) the backlog
  said to wait on. CODEOWNERS review of that size is a rubber stamp.
- **Why:** "Fix every gap" was read literally, and no shared priority list was on `main` (see L1). Scope creep
  looks like thoroughness.
- **Changed:** Principles §2.6 and §2.10. Open: split by gap next time; the template's issue tracker
  (PR #1 Linear vs PR #2 GitHub Issues) is still undecided.

### L11. A drift was fixed by moving it, not removing it
- **What:** The 12-09 audit flagged the password minimum (client 8, server 6). PR #3 changed the server to 10
  plus letters and digits and left the client at 8, so the form accepted passwords the server rejects.
  Two stale file references flagged the same day were also still there.
- **Why:** PR #3 never saw the earlier findings (L1), and the rule existed in two places with nothing
  checking them against each other, the exact thing principle §2.2 forbids.
- **Changed:** One rule in `_shared/domain/password.ts`, used by the form; a test fails if it drifts from
  `supabase/config.jsonc`. Stale references fixed.
