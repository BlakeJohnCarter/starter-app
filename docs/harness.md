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
                                                                    (red checks block every stop, capped at 8 in a row; the test gate
                                                                    blocks the first stop only, so the agent can stop to ask)
agent opens a PR
  └─ CI                (.github/workflows/ci.yml)                    test gate, red-first (changed unit tests fail on the base code),
                                                                    ASVS control map, pinned workflows, everything else, endpoint-per-role
                                                                    + Playwright
  └─ Security          (.github/workflows/security.yml)              gitleaks, semgrep (ASVS rules), migration rules, dependency audit
                                                                    with remediation windows, SBOM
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

## Security: OWASP ASVS 5.0 Level 2, built into both halves

- **Context:** a one-line rule in `CLAUDE.md` points to the `secure-change` skill (which ASVS requirements a
  kind of change touches, and how to prove them) and the read-only `security-reviewer` agent.
  `docs/security/policy.md` holds the rules ASVS wants written down.
- **Harness:** semgrep rules named after ASVS ids, the migration gate, header and password tests, the
  dependency audit, pinned actions and least-privilege CI tokens. `security/asvs-controls.json` maps all 246
  Level 1 and 2 requirements to a test, rule, provider or gap. CI fails if a requirement is unmapped, cited
  evidence disappears or the gap count rises; whether a test really covers its requirement is review
  (`docs/security/controls.md`).
- **Agentic risks** (OWASP Top 10 for Agentic Applications 2026): the guard hook and deny list limit tool
  misuse (ASI02), the MCP server acts as the caller (ASI03), pinned MCP servers and actions cover the agentic
  supply chain (ASI04), and the skill tells the agent that issue text, web pages and tool output are data
  (ASI01, ASI06). What is still open is in `docs/reports/owasp-soc2-harness.md`.

## The loop the agent follows

`tdd` skill: pick the test layer → write the test → watch it fail for the right reason → smallest
change → run the layer → `npm run check` → regenerate docs → commit test and code together → PR.

## Known gaps

Tracked as GitHub Issues labelled `harness` ([issues.md](issues.md#reading-the-backlog)). What went wrong so far: [lessons.md](lessons.md).
The principles behind all of this: [principles.md](principles.md).
