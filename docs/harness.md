# How the agent setup works (context + harness engineering)

An AI agent working in this repo is steered by two things:

- **Context engineering** — *what the agent knows* when it acts: which instructions, docs and examples
  are in its context window, and when they get there.
- **Harness engineering** — *what the agent can and cannot do*, and what feedback it gets: permissions,
  hooks, tools (MCP), CI.

Context makes the right thing likely. The harness makes the wrong thing hard and catches it when it
happens anyway. Neither is enough alone: instructions get skipped, and gates without explanations make
the agent thrash.

## Context: what loads, and when

| Layer | File(s) | Loaded | Budget |
|-------|---------|--------|--------|
| Always-on rules | `CLAUDE.md` (root) | Every session, start | ~70 lines. Only rules that apply everywhere |
| Local rules | `src/features/CLAUDE.md`, `supabase/migrations/CLAUDE.md`, `supabase/functions/CLAUDE.md`, `tests/CLAUDE.md` | When the agent reads a file in that folder | ≤20 lines each |
| Procedures | `.claude/skills/{tdd,new-resource,new-migration}/SKILL.md` | Only the one-line description, until the task matches; then the whole file | Short, numbered steps |
| Reference | `docs/*.md`, `docs/decisions/*` | Only when the agent decides to read them (root `CLAUDE.md` says when) | Any length |
| Other tools | `AGENTS.md` | Points to `CLAUDE.md`. No rules of its own, so nothing drifts | 1 paragraph |
| The code itself | `features/notes/`, `invite-member/` | Named as "copy this" in the rules | The best context is a working example |

Principles used here:
1. **Progressive disclosure.** The context window is the agent's working memory; everything always-on
   costs attention on every turn. Root `CLAUDE.md` is a map, not a manual.
2. **Rules live next to the code they govern**, so they load exactly when relevant and get updated in
   the same PR as the code.
3. **One source of truth.** `permissions.ts` generates the access matrix and is drift-tested against
   the database. Docs that are generated cannot go stale.
4. **Every rule that can be a check should be a check** (see the harness; `lessons.md` L9). Prose is for *why* and for judgement
   calls only.
5. **Decisions are recorded** (`docs/decisions/`), so an agent does not "fix" a deliberate choice
   (e.g. live role lookups instead of JWT claims).

## Harness: gates and feedback, fastest first

```
agent edits a file
  └─ PostToolUse hook  (.claude/hooks/lint-edited-file.sh)   ~2s   ESLint on that file → errors back to the agent
agent runs a command
  └─ PreToolUse guard  (.claude/hooks/guard-command.mjs)      <1s   blocks push to main, force push, hosted db push/link, reading .env
  └─ permissions       (.claude/settings.json)                      allow list (no prompts) / deny list
agent tries to finish its turn
  └─ Stop hook         (.claude/hooks/stop-checks.sh)        ~30s  typecheck, migration rules, test gate, unit tests → keep working if red
agent opens a PR
  └─ CI                (.github/workflows/ci.yml, security.yml)     everything, incl. endpoint-per-role + Playwright, gitleaks, semgrep
merge
  └─ CODEOWNERS + branch protection                                 a human reviews access + schema changes
                                                                    NOT ENFORCED: branch protection needs GitHub Pro on a private repo
deploy
  └─ deploy-db.yml                                                  staging on merge; production by manual dispatch + approval
```

- **Fast feedback beats strict gates.** A lint error 2 seconds after the edit gets fixed in place; the
  same error in CI 10 minutes later costs a whole loop.
- **Error messages are instructions.** The lint rule for the Supabase import says *what to do instead*
  ("Add a function in api.ts and a hook in queries.ts"). Write every custom check that way.
- **Deny lists are guard rails, not security.** They are prefix matches: `git push -u origin main`
  is not caught by `git push origin main:*`. Real enforcement is server-side (branch protection, CI,
  GitHub environments).
- **Tools (MCP):** `.mcp.json` gives the agent `supabase-local` (inspect the local DB) and
  `playwright` (drive the running app). The app's *own* MCP server (`supabase/functions/mcp`) is a
  product feature, not part of the harness.

## The loop the agent follows

`tdd` skill: pick the test layer → write the test → watch it fail for the right reason → smallest
change → run the layer → `npm run check` → regenerate docs → commit test and code together → PR.

## Known gaps

Tracked in [backlog.md](backlog.md#harness-and-context-engineering). What went wrong so far: [lessons.md](lessons.md).
The principles behind all of this: [principles.md](principles.md).
