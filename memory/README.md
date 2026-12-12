# Agent memory

Plain Markdown that any agent or tool can read. Git is the version history; `scripts/memory/` adds
the guardrails git doesn't have. Why it's built this way: `docs/decisions/0005-agent-memory-in-git.md`.

**Agents: read `INDEX.md`, then `workflows/memory-protocol.md`. Nothing else by default.**

This sits beside, not on top of, what the starter already has: rules beside the code (nested
`CLAUDE.md`), procedures (`.claude/skills/`) and decisions (`docs/decisions/`). Memory adds product
truth, domain notes, per-session scratchpads, an audited change log and the dreaming loop.

## Layout

| Path | Agents may | Holds |
|------|-----------|-------|
| `core/` | read | Product scope and hard guardrails. Ships empty: see **Adopting the core files** |
| `domain/` | edit with hash check | How each part of the product works, and its traps |
| `workflows/` | edit with hash check | Memory procedures with a `when` trigger |
| `scratch/` | write freely | One scratchpad per session; input to dreaming |
| `log/changes.jsonl` | append via tool | Who changed what, when, from which session, why (`merge=union`) |
| `dreams/proposals/` | run and ingest | Gated memory diffs waiting for a human |
| `schema/` | read | JSON Schemas for frontmatter, ledger lines and proposals |
| `memory.config.json` | read | Zones, limits, lock, guard markers, dream gates, transcript folder |

## Commands

```
npm run memory -- index | search <terms> | read <path> | check <path> --base <h>
npm run memory -- write <path> --base <h|new> --from <file> --actor agent:<name> --reason "…"
npm run memory -- history <path> | rollback <path> --to <h|-1> … | verify | guard --range a..b
npm run dream  -- run | ingest <id> | review <id> | apply <id> <ids> | reject <id> <ids>
```

## Enforcement

| Guardrail | How |
|-----------|-----|
| Versioning, rollback | git + ledger line per write (actor, session, reason, base→new hash) + `rollback` |
| Concurrency | `read` gives a hash → `check` before drafting → `write --base` compare-and-swap under `memory/.lock`; exit 3 = re-read and retry |
| Protected zones | CLI refuses (exit 2); `.claude/settings.json` deny rules; PreToolUse hook `.claude/hooks/memory-guard.mjs`; CI `guard` fails agent-authored commits touching `core/` |
| Human-only apply | `dream apply` needs the human actor flag and a terminal; the hook blocks agents from both |
| Portability | Markdown, flat frontmatter, JSON Schemas, no dependencies; `--runner file` works with any model |

Known limits: the actor flag is self-declared (the hook covers Claude Code only; CI and review cover the rest). The hook fails closed: shell commands that merely *mention* the human flag are blocked too, so agents edit docs with the Edit tool. The hash check protects one checkout; parallel cloud sessions meet as git merge conflicts.

## Adopting the core files (a human, once per product)

1. `cp docs/memory-templates/core/*.md memory/core/` and fill them in for your product.
2. For each file: `npm run memory -- record memory/core/<file> --actor human --reason "adopt core"`.
3. Do the same for the seeded `domain/` and `workflows/` files once you've read them.
4. `npm run memory -- index && npm run memory -- verify` → 0 errors, 0 warnings.
5. Set `dream.transcript_dir_pattern` in `memory.config.json` to your project's folder name.
