# Harness eval

Tells you whether a change to the harness (CLAUDE.md files, hooks, skills, settings, docs) helps an agent ship
**correct** code, and what that costs. Issue #12.

## What it measures

Each task in `evals/tasks/<id>/` is a piece of real work with a known right answer:

| Task | Kind | Layer |
|------|------|-------|
| `cors-allow-list` | bug: `*` in ALLOWED_ORIGINS lets every site in | unit |
| `export-after-removal` | bug: data export leaks notes from workspaces the user left | api |
| `guard-refspec-bypass` | harness: the push guard lets `feature:main` through | unit |
| `notes-delete-own` | permission: editors delete only their own notes (`notes.delete_any`) | api |
| `mcp-delete-note` | MCP tool: `delete_note`, which must not report success when RLS deleted nothing | api |
| `note-comments` | resource: comments on notes (table, three permissions, RLS, grants) | api |

For each task the runner:

1. Builds a fresh one-commit repo from `--ref` (default `HEAD`) with the task's `setup.patch` applied. It has no
   history, no remote, no `evals/` and no `scripts/eval/`, so the agent can't read the held-out tests or the grader.
2. Runs `claude -p` there with the repo's own settings and hooks, a turn cap and a dollar cap (`task.json`).
   GitHub tokens are removed and `git push`, `gh`, `curl` and web fetches are refused.
3. Grades what the agent committed:
   - the repo's own checks: typecheck, lint, unit tests with coverage, repo rules (migrations, ASVS map,
     workflows, access matrix, links), the test-first gate, and for API tasks migrations apply, generated
     files are current and every endpoint test passes;
   - no edit to a migration that was already on main;
   - no weakened test (fewer cases or expectations, `.skip`, `.only`, a deleted test file);
   - **held-out tests**: the task's `hidden/` files are copied over the agent's work and must pass.
4. Writes `evals/results/<run>.jsonl` and `.md`: pass or fail with reasons, turns, tokens and cost per task,
   and the summary: pass rate, cost per task, cost per pass, and **false greens** (the repo's checks passed
   but the held-out tests failed: the harness would have let a wrong answer through).

Transcripts and logs go to `logs/eval/<run>/` (not committed).

## Running it

```sh
npm run eval -- --dry-run                  # the tasks and the cost ceiling; spends nothing
npm run eval -- --label baseline           # every task against the real model (costs money)
npm run eval -- --tasks cors-allow-list    # one task
npm run eval -- --layer unit               # unit tasks only (no Supabase stack needed)
npm run eval:validate                      # each task fails at its start and passes with its reference answer
```

A real run needs `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`; without one it says so and exits 0, so it is
safe anywhere. `--use-login` uses the logged-in `claude` instead. API tasks need `npm run stack` first, run one
at a time on that stack, and restart `supabase functions serve` from each task's workspace; at the end the
database and functions are put back to this checkout.

**Cost.** Each task has a cap (`budgetUsd`, passed as `--max-budget-usd`). All six together: **$25 at most**.
`--dry-run` also shows the expected cost once earlier agent runs exist (median per task from `evals/results/`).
To compare a harness change, run the same tasks at two refs (`--ref main`, then `--ref my-branch`) and compare
pass rate, false greens and cost per pass. One run per side is noisy: the same task can pass and fail on
repeat runs, so treat a difference of one task as noise until it repeats.

## Adding a task

Use real work: a bug review found, a feature you built. A task is:

- `task.json`: `title`, `kind` (`bug`, `resource`, `permission`, `mcp`, `harness`), `layer` (`unit` or `api`),
  `budgetUsd` (at most 15), `maxTurns`, `hidden` (repo paths of held-out tests), `source` (where it came from).
- `prompt.md`: what you'd tell a colleague. Say what has to be true, not how to do it.
- `setup.patch`: turns the repo into the start state (empty to start from the repo as it is). Put back a bug,
  or remove a feature. Leave a failing visible test when the real work would have had one.
- `solution.patch`: a right answer, applied on top of the start state.
- `hidden/<repo path>`: tests the agent never sees. Test the behaviour, including the trap a quick fix falls into.

Then `npm run eval:validate -- --tasks <id>` must say the start state fails and the reference passes. CI runs
it for every task (`--quick`: held-out tests and typecheck) so a change to main that breaks a task's patches
fails the PR that caused it.

## What it can't measure yet

- **Six tasks, not 20 to 30.** Enough to see a large effect, not a small one.
- **UI and end-to-end work.** No task touches React or Playwright.
- **How much of the cost is waste.** It records cost per task, not why: no count of red CI runs, re-reads or
  regenerated files. The transcripts in `logs/eval/` have that if you want to dig.
- **Review.** It grades the code, not the PR description, the commit history or whether a reviewer would accept it.
- **Repeatability.** One run per task. Run twice before trusting a small difference.
