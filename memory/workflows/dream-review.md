---
id: wf-dream-review
title: Run and review a dream
description: The weekly consolidation pass. Agents may run and ingest; only a human applies.
when: Weekly, or after a run of sessions that went badly.
zone: workflows
version: 1
updated: 2026-12-12
updated_by: agent:claude-code
source: session_01TYcXYvvKTc8AAvvqj9ENnq
tags: [dreaming, consolidation, review, memory]
---
# Run and review a dream

Run it where Claude Code keeps session transcripts (`~/.claude/projects/`), usually your own machine.
Set `dream.transcript_dir_pattern` in `memory/memory.config.json` to match this project's folder name.
Cloud sessions keep no transcripts, so their scratchpads are the only evidence from them.

1. `npm run dream -- run` (last 7 days, headless `claude -p` with no tools).
   Without the Claude CLI: `npm run dream -- run --runner file`, paste the prompt it names into any
   model, save the reply as the `response.txt` it names, then `npm run dream -- ingest <id>`.
2. Read `memory/dreams/proposals/<id>.md`. For each proposal ask:
   - Is it really recurring (≥ 2 sessions), or one bad day?
   - Would this sentence have changed what the agent did?
   - Does it make a loaded file longer without earning it? Prefer the prune proposals.
3. Apply the ones you accept with `npm run dream -- apply <id> <proposal-ids>` and the human actor
   flag (`npm run dream` prints usage). A **conflict** means the file moved since the dream; it
   re-drafts next time. Reject the rest with `npm run dream -- reject <id> <ids> --note "…"`.
4. `npm run memory -- index && npm run memory -- verify`.
5. Commit `memory/` with the trailer `Memory-Approved-By: human`. Delete scratchpads the dream covered.

Rollback: `npm run memory -- history <path>`, then `npm run memory -- rollback <path> --to -1`
with the human actor flag and a reason, or `git revert` the commit.
