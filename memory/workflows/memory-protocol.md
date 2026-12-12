---
id: wf-memory-protocol
title: Memory protocol
description: How an agent finds, reads and changes memory safely.
when: At the start of any non-trivial task, and before changing any file in memory/.
zone: workflows
version: 1
updated: 2026-12-12
updated_by: agent:claude-code
source: session_01TYcXYvvKTc8AAvvqj9ENnq
tags: [memory, protocol, concurrency, scratchpad]
---
# Memory protocol

## Find (progressive disclosure)

1. Read `memory/INDEX.md` only. One line per file.
2. `npm run memory -- search <task words>` ranks files. Open the 1–3 that match, not the folder.
3. Coding procedures are skills (`.claude/skills/`); rules beside code are in nested `CLAUDE.md` files.

## Scratchpad (every non-trivial session)

Copy `memory/scratch/TEMPLATE.md` to `memory/scratch/<YYYY-MM-DD>-<topic>.md`. Fill **Lessons**
and **Surprises** before you finish. Dreaming reads these. No secrets or customer data.

## Change a durable file (domain/, workflows/)

1. `npm run memory -- read <path>` → note the `hash` (check 1, before drafting).
2. Draft the full new file to a temp file. Keep the frontmatter; the tool stamps version and author.
3. `npm run memory -- check <path> --base <hash>` right before writing. Exit 3 = it moved:
   re-read, re-apply your change to the new text, repeat. Give up after 3 tries and say so.
4. `npm run memory -- write <path> --base <hash> --from <tmp> --actor agent:<name> --reason "<why>"`
   (check 2: compare-and-swap under a lock). Exit 3 again = same as above.
5. `npm run memory -- index` if the title, description or `when` changed. Commit both.

Exit 2 = refused: `core/` is human-only. Write the proposal in your scratchpad under
**Proposed memory changes**. Edit memory docs with the Edit tool: the PreToolUse hook blocks shell
commands that name the human actor flag or write to `core/` or `log/`, even in quoted text.

## What belongs where

- A rule that would have prevented a mistake → the domain file read for that task, or the skill.
- A one-off fact about this task → scratchpad only.
- A choice with lasting effect → `docs/decisions/NNNN-*.md` (status: proposed).
