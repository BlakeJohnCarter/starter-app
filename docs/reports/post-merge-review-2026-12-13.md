# Post-merge review and harness retro, 13 Dec 2026

Checked at `main` 699aeb2, after #3, #5, #36, #37, #4, #38 and #2 merged. Nothing has been deployed.

## 1. Main and the open PRs

`main` is green. CI on 699aeb2 ran every job: checks, 147 endpoint tests per role, 11 Playwright tests, security.
`npm run check` also passes locally (ASVS map: 246 L2 requirements, 25 gaps).

The three `[skip ci]` merges (#3, #5, #36) skipped CI and Security on those merge commits only. Each PR head was
green, and the final merge commit ran everything, so no code reached `main` untested. The real problem is the
reason for the workaround: `deploy-db.yml` runs on any push to `main` touching `supabase/**`, with no secrets yet.

| PR | What | Verdict |
|----|------|---------|
| #44 | upload-artifact 4 → 7 | Safe to merge |
| #45 | supabase/setup-cli 1 → 3 | Safe to merge (CLI stays pinned at 3.6.0) |
| #46 | gitleaks-action 2 → 3 | Safe to merge (runtime change only) |
| #47 | setup-node 4 → 7 | Safe to merge |
| #48 | checkout 4 → 7 | Safe to merge (no `pull_request_target` here) |
| #49 | @hookform/resolvers, @playwright/test minors | Safe after Dependabot rebases and CI is green again |
| #50 | TypeScript 6 → 7 | Close. `typescript-eslint` doesn't accept TS 7 yet, `npm ci` fails |
| #6 | Agent memory | Needs work. 4 conflicts, ADR number 0005 already taken, tag-pinned actions fail `security:workflows` |

The five action bumps matter more than they look: GitHub removed Node 20 from hosted runners in September 2026,
and main's CI log warns that v4 actions are being forced onto Node 24. Each PR has a comment review with detail.

## 2. Did the harness and context engineering work?

**Partly. Review caught what the gates missed, and the gates mostly caught stale files.**

What worked:

- **Independent review.** The review session found the rate limit reset and the export leak in #3, and the
  import-error and string-match holes in #36's new gates. No gate caught any of them.
- **Test-first in review rounds.** Every review fix landed as a test commit, then a fix commit (484e740 → 3e1dde9,
  8247c9e → 3b4fbd4, 9636be4 → f98d9a2).
- **Self-correction.** `docs/lessons.md` records ten honest lessons, each with a change or an open issue.
- **SHA-pinned actions** made the Dependabot PRs quick to review.

Where it was bypassed or fought:

- **#3 was built before most of the harness existed.** The red-first gate, security-reviewer agent and
  secure-change skill arrived in #36, after #3's code. So no PR today was built under the full harness end to end.
- **#3 hand-wrote `database.types.ts`** because the stack wouldn't start (lesson L6), and red was never observed
  for its API tests (L8).
- **One PR fixed ten gaps** (#3: 105 files, +4,783 lines, L10). That size is why review found so much.
- **Generated files drove most red CI.** #3 had 18 CI runs, 11 red. 8 of the 11 were "types not up to date" or
  "Swagger not up to date". CI checks them one at a time, so each fix cost two pushes.

Where threads stopped early or needed nudging:

- The audit thread stopped mid-push. The review thread pushed #3's last API doc regen (73b29da) for it.
- Two threads worked on #3 at once, and the coordinator had to tell one not to merge.
- Stacking #3 → #5 → #36 → #37 across different threads meant the merge thread resolved conflicts and fixed
  5 ASVS evidence entries that #3 broke.

Context drift found today:

- Root `CLAUDE.md` is 89 lines against its own ~70-line budget in `docs/harness.md` (#21).
- `docs/harness.md` still points agents at `invite-member/`, which is now `invitations/`.
- Issue #29 (REST insert skips the rate limit) is fixed on main (no insert grant, `create_invitation()`, test in
  `tests/api/create-invitation.test.ts`) but still open. The atomic invite replace is done too.

## 3. Tokens and cost

**Tokens were not minimised.** About **$110** across the sessions that built today's PRs, from each session's own
usage record. Coordinator and chat costs aren't included.

| Work | Cost | Cache reads | Output | CI runs |
|------|------|-------------|--------|---------|
| #3 audit fixes (audit, build, review round) | $37.10 | 98.0M | 246k | 18 (11 red) |
| Review of 7 PRs, #37, #38, #5 fixes, merges | $24.21 | 68.2M | 167k | 4 |
| #36 OWASP ASVS map and gates | $22.58 | 67.6M | 209k | 3 |
| #4 harness research | $11.40 | 21.6M | 100k | 3 |
| #5 harness fixes (session also answered other questions) | $8.72 | 14.1M | 67k | 4 |
| #6 agent memory (shared with ForeverShared work) | ≤ $5.99 | 6.3M | 80k | 1 |
| #2 GitHub Issues | not found | | | 5 |

Biggest sources of waste, ranked:

1. **Re-reading a huge context.** Sessions ran at 250k to 374k tokens of context, and cache reads are about 98% of
   all tokens. Estimate (using standard cache-read pricing ratios, not billed figures): re-reading context is about
   55% to 75% of each session's cost. The audit session lived 21 hours across 15 restarts.
2. **CI round trips for generated files.** 8 of #3's 11 red runs. Each waited minutes with 300k+ tokens loaded.
3. **Tests the sandbox can't run.** The edge runtime can't fetch npm modules through the proxy, so 23 edge-function
   tests only run in CI.
4. **Two threads on one branch, and stacked PRs across threads.** Duplicate pushes, conflict resolution, rework.
5. **Top model at high effort for mechanical steps** like waiting on CI, merging and regenerating files.

Changes that would cut them:

- One session per PR, ended on merge. Hand off through the working notes, which already exist.
- CI regenerates types and Swagger in one step and fails once with the combined diff as an artifact (#14). Agents
  run `npm run stack`, `db:types` and `docs:api` in the sandbox, where Docker does work (#11).
- Cache Deno/npm modules for the edge runtime in the sandbox, so `test:api` runs fully before pushing.
- One owner per branch. No stacking across threads. Merge small PRs the same day.
- Read CI logs with `grep`, or in a subagent, never whole.

## 4. Overall state

**Grade: B-.** The code, the per-role endpoint tests and the security map are a strong base. It has never run
outside CI, and nothing measures whether the harness makes agents better or cheaper.

Next actions, keystone first:

1. **Keystone: make the agent loop self-sufficient (#11, #14).** Stack in the sandbox, generated files in one CI
   step, edge tests runnable locally. It removes the biggest measured waste, and without it the eval below would
   mostly measure waiting on CI.
2. **Harness eval with per-task cost (#12).** Start with 5 real tasks. Record pass or fail, red CI runs and cost
   from the session usage record. Today's $110 is the first baseline.
3. **Deploy staging once (#9), then gate the workflows.** Make `deploy-db.yml` and `schema-drift.yml` skip
   cleanly while secrets are missing. As it stands, the weekly drift check will fail on Monday morning and the next
   `supabase/**` merge will turn `main` red. Then set hosted auth settings and schedule the purge jobs per
   environment.
4. **Clear the PR queue.** Merge #44 to #48 and #49. Close #50 and add a Dependabot ignore for TypeScript majors.
   Decide on #6.
5. **Board and context hygiene.** Close #29. Trim `CLAUDE.md` (#21). Fix the `invite-member/` reference. Branch
   protection (#7) needs GitHub Pro or a public repo, which is your call.
