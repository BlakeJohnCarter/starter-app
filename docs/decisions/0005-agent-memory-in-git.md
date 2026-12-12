# 0005 — Agent memory lives in git, and agents only propose changes to what matters

**Status:** proposed · **From:** ForeverShared's memory system (its `docs/memory-system/README.md`).

Agent memory is Markdown with flat frontmatter in `memory/`, versioned by git. Writes go through
`npm run memory`: a compare-and-swap hash check, zone permissions and an append-only ledger (actor,
session, reason, hashes). Product truth (`memory/core/`) is human-only. A weekly "dreaming" pass reads
transcripts and scratchpads and proposes diffs; code gates them (evidence must exist, a recurring
mistake needs ≥ 2 sessions, edits must match exactly), and only a human applies them.

**Why:** a solo builder needs no memory service, database or embeddings for a few dozen files; git
already gives history, review and revert, and Markdown is readable by every agent and editor.

**Consequence:** memory is reviewed in the same PRs as code. It must earn its place. If dreaming's
acceptance rate stays under 30% for four runs, stop dreaming and keep scratchpads and hand edits.
