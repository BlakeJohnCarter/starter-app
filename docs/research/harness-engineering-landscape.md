# Harness and context engineering: what the major builders publish, and how the starter app compares

Written 12 December 2026. Scope: what Anthropic, OpenAI, Google, Cursor, Cognition, GitHub and Manus have
published themselves about how they build agent harnesses and manage context, compared with this repo's
harness on `main` and on the open audit branch (`claude/audit-fixes`, draft PR #3).

Sources are primary: the companies' own engineering blogs and product docs. Every claim about a company
links to its source and gives the publication date. Lines marked **(inference)** are this report's
reading, not something the source says. Lines marked **(opinion)** are judgement calls.

## Status (updated 13 Dec 2026)

This is a dated snapshot. Some ranked changes below are already in open draft PRs, not yet merged to `main`:

| Ranked item | Status |
|---|---|
| 1. Harness eval with cost tracking (keystone) | Not started |
| 2. Stop hook keeps blocking | In draft PR #36 (loop guard removed, relies on Claude Code's cap) |
| 3. Prove red before green | In draft PR #36 (`scripts/harness/red-first.ts`, unit tests only) |
| 4. Prose rules into checks | `ilike` rule in draft PR #5 (Semgrep). Colours, logging and the access-change bundle not checked yet |
| 5. Reviewer agent | Partly: draft PR #36 adds a security reviewer. It has Bash, so it is not read-only by its tool list |
| 6 to 11 | Not started |

Check the PRs before starting any of these. Without item 1, nothing shows whether #5 and #36 made agents
better or only slower.

## Summary

- The field has converged on one idea: **the model is not the product, the loop around it is.** Anthropic
  and OpenAI both now publish "harness" posts, and both say most agent failures are fixed by changing
  the environment (tools, docs, checks), not the prompt.
- Five practices show up at almost every lab: a **short entry file that points elsewhere**, **progressive
  disclosure** of everything else, **deterministic checks the agent cannot talk its way past**, a
  **separate reviewer** with a clean context, and **state kept in files** rather than in the context window.
- The starter app already does the first three well, better than most repos. Hooks, a CI test gate,
  generated docs with staleness checks and nested `CLAUDE.md` files are exactly what the labs recommend.
- It falls short in four places: it has **no way to measure whether a harness change helps** (no evals,
  no cost tracking), the **Stop hook only blocks once**, the **test-first gate proves a test changed, not
  that it failed first**, and there is **no reviewer agent or plan/progress file** for multi-session work.
- **Keystone action:** add a small harness eval (20 to 30 real tasks, run headless, graded by the repo's
  own checks, with tokens and cost recorded per task). Every other change on the list below is a guess
  until that exists.

## What each company does

### Anthropic

Anthropic has published the most, across its engineering blog and the Claude Code docs.

- **Context is a budget.** "Effective context engineering for AI agents" (29 Sep 2025) defines the job as
  finding "the smallest set of high-signal tokens that maximize the likelihood of your desired outcome".
  It recommends system prompts at the "right altitude" (not hard-coded if/else, not vague), a few canonical
  examples instead of long rule lists, just-in-time retrieval by file path and grep, and three long-horizon
  techniques: compaction, structured note-taking, and sub-agents that return a 1,000 to 2,000 token summary.
  [source](https://anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- **Long tasks need files, not memory.** "Effective harnesses for long-running agents" (26 Nov 2025) splits
  work into an initializer agent and a coding agent. The initializer writes `init.sh`, a
  `claude-progress.txt` log, a first git commit, and a JSON feature list where every feature starts as
  failing. Coding agents may only flip the `passes` field. JSON was chosen because the model was "less likely
  to improperly alter" it. Agents marked features done after unit tests or curl checks until they were told
  to test through a browser like a user.
  [source](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Separate the maker from the checker.** "Harness design for long-running application development"
  (24 Mar 2026) uses a planner, a generator and an evaluator that clicks through the running app with
  Playwright. The generator and evaluator agree a "sprint contract" (what done means and how it will be
  checked) before coding. The author found an untuned evaluator would spot real bugs and then "talk itself
  into approving the work". Cost: a solo run was 20 minutes and $9; the full harness was 6 hours and $200
  on the same prompt. The central lesson: "every component in a harness encodes an assumption about what
  the model can't do on its own", so components should be removed one at a time when models improve.
  [source](https://anthropic.com/engineering/harness-design-long-running-apps)
- **Harness parts go stale.** "Scaling Managed Agents" (8 Apr 2026) keeps the session as an append-only event
  log outside the harness, treats sandboxes as disposable, and keeps credentials out of anything generated
  code can reach. Context resets that helped one model generation "had become dead weight" on the next.
  [source](https://anthropic.com/engineering/managed-agents)
- **Tests must be near perfect and terse.** "Building a C compiler with a team of parallel Claudes"
  (5 Feb 2026): 16 agents, about 2,000 sessions, about 2 billion input and 140 million output tokens,
  just under $20,000. Lessons: "the task verifier [must be] nearly perfect, otherwise Claude will solve the
  wrong problem"; test output should be short with detail in log files and `ERROR` on one greppable line;
  a `--fast` flag runs a deterministic random sample because the model "can't tell time".
  [source](https://www.anthropic.com/research/building-c-compiler)
- **Measure every harness change.** "Demystifying evals for AI agents" (9 Jan 2026) says "20-50 simple tasks
  drawn from real failures is a great start", recommends grading the outcome rather than the path, and
  insists on reading transcripts.
  [source](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
  The April 2026 Claude Code postmortem (23 Apr 2026) shows why: a system prompt line meant to cut verbosity
  and a context-clearing bug both degraded coding quality, and internal evals missed it at first. Anthropic
  now runs "a broad suite of per-model evals for every system prompt change".
  [source](https://www.anthropic.com/research/april-23-postmortem)
- **Tools are prompts.** "Writing effective tools for agents" (11 Sep 2025): fewer, well-scoped tools,
  namespaced names, human-readable return fields, pagination and truncation with sensible defaults, and
  error messages that say what to fix. [source](https://www.anthropic.com/research/writing-tools-for-agents)
  "Code execution with MCP" (4 Nov 2025) reports one workflow dropping from 150,000 to 2,000 tokens by
  exposing MCP servers as code APIs. [source](https://www.anthropic.com/research/code-execution-with-mcp)
- **Skills are progressive disclosure.** Only a skill's name and description load at startup; the body and
  linked files load when needed. Skill authoring should start from evaluation of real tasks (16 Oct 2025).
  [source](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills)
- **Memory should stay small and be checked.** "The components of agent memory" (6 Nov 2026) found that
  telling the agent what memory is for beats prescriptive rules, that a lean set of notes beat 413 files in
  one test, and that an offline pass checking notes against transcripts fixes wrong notes. It notes Claude
  Code loads only the first 200 lines or 25 KB of `MEMORY.md`.
  [source](https://www.anthropic.com/research/components-of-agent-memory)
- **Containment is layered, and the deterministic layer matters most.** "How we contain Claude across
  products" (25 May 2026): OS sandbox, egress limits, credentials kept outside, narrow permissions. Users
  approved about 93% of permission prompts, so prompts are a weak control.
  [source](https://www.anthropic.com/research/how-we-contain-claude)
  Auto mode's classifier still lets about 17% of real overeager actions through (25 Mar 2026), which the
  post calls "the honest number". [source](https://www.anthropic.com/research/claude-code-auto-mode)
- **Claude Code's own guidance** (current docs, undated page): keep `CLAUDE.md` to what Claude "couldn't work
  out from the code itself"; stay under about 200 lines; "if you keep adding emphasis to a `CLAUDE.md` line
  and Claude still misses it, that's a sign the line belongs in a hook"; use a Stop hook to enforce checks;
  use a fresh read-only subagent for review; and stop describing "architecture and file layout in
  `CLAUDE.md`" because "Claude reads the repo itself". It also warns that hooks should be few, since each
  one "will occasionally fire when it shouldn't". [source](https://code.claude.com/docs/en/best-practices)

### OpenAI

- **"Harness engineering: leveraging Codex in an agent-first world"** (11 Feb 2026, Ryan Lopopolo). A team
  of three, later seven, built a product with no hand-written code: about one million lines and 1,500 merged
  PRs in five months. [source](https://openai.com/index/harness-engineering)
  - One big `AGENTS.md` failed: context is scarce, "too much guidance becomes non-guidance", it rots, and it
    can't be verified. The current file is about 100 lines and works as a table of contents: "give Codex a
    map, not a 1,000-page instruction manual."
  - `docs/` is the system of record: design docs with verification status, `exec-plans/active` and
    `exec-plans/completed` with progress and decision logs, a `tech-debt-tracker.md`, a `QUALITY_SCORE.md`
    grading each area, and `generated/` docs such as the schema.
  - Architecture is enforced by custom linters and structural tests whose error messages carry the fix
    instructions, so the lint output itself teaches the agent.
  - Agent legibility: every git worktree can boot its own app, the agent drives a browser through Chrome
    DevTools, and each worktree gets a local logs, metrics and traces stack the agent can query.
  - Entropy is handled continuously: "golden principles" are written into the repo, and background agents
    scan for drift and open small refactor PRs. A doc-gardening agent fixes stale docs.
  - "When the agent struggles, the fix is usually a missing tool, guardrail, or document."
- **"Unrolling the Codex agent loop"** (23 Jan 2026, Michael Bolin). Codex concatenates `AGENTS.md` files
  from the repo root down to the working directory, more specific last, capped at 32 KiB by default.
  Prompt caching needs an exact prefix match, so Codex appends changes rather than editing earlier messages,
  and inconsistent MCP tool ordering once caused cache misses.
  [source](https://openai.com/index/unrolling-the-codex-agent-loop)

### Google

- **Agent Development Kit** (4 Dec 2025, Hangfei Lin): "Context is a compiled view over a richer stateful
  system." State is tiered into working context, session event log, long-term memory and artifacts. Large
  data is held as named artifacts and loaded by reference. Each sub-agent "sees the minimum context
  required", and a stable instruction prefix keeps the prompt cache valid.
  [source](https://developers.googleblog.com/architecting-efficient-context-aware-multi-agent-framework-for-production/)
- **Gemini CLI** loads `GEMINI.md` from global, project and subdirectory levels, the subdirectory ones only
  when a tool touches that folder. The filename is configurable and can be set to `AGENTS.md`. `/memory show`
  prints exactly what the model receives. [source](https://geminicli.com/docs/cli/gemini-md/)

### Cursor

- **"Dynamic context discovery"** (6 Jan 2026, Jediah Katz): give less up front and let the agent pull.
  Long tool output goes to files instead of being truncated; chat history is kept as a file so detail lost
  in summarisation can be recovered; MCP tool descriptions sit in folders and are read on demand. That last
  change "reduced total agent tokens by 46.9%" in runs that used an MCP tool.
  [source](https://cursor.com/blog/dynamic-context-discovery)
- **"Towards self-driving codebases"** (5 Feb 2026, Wilson Lin): hundreds of agents ran for a week at about
  1,000 commits an hour. Flat self-coordination with locks failed ("20 agents would slow to the throughput of
  1-3"); recursive planners handing tasks to workers worked. Demanding perfect commits serialised everything;
  accepting a small, constant error rate plus cleanup passes did not. Prompt lessons: "Constraints are more
  effective than instructions" and concrete numbers beat vague ones.
  [source](https://cursor.com/blog/self-driving-codebases)

### Cognition (Devin)

- **"Don't Build Multi-Agents"** (12 Jun 2025, Walden Yan): share full traces, not messages, because
  "actions carry implicit decisions, and conflicting decisions carry bad results". Prefer one linear agent.
  [source](https://cognition.com/blog/dont-build-multi-agents)
- **"Multi-Agents: What's Actually Working"** (22 Apr 2026): the narrower class that works is many agents
  adding intelligence while only one writes. Review loops with a clean-context reviewer catch about two
  bugs per PR in Devin Review; read-only search subagents are common; parallel-writer swarms still lack real
  adoption. [source](https://cognition.com/blog/multi-agents-working)

### GitHub

- **"How to write a great agents.md"** (19 Nov 2025, Matt Nigh), from over 2,500 repos: put commands early,
  show one real code snippet rather than paragraphs, state the stack with versions, and give three-tier
  boundaries (always, ask first, never). Narrow specialist agents beat "You are a helpful coding assistant".
  [source](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/)
- The Agentic AI Foundation's guide (13 Aug 2026) adds a test for every line: "ask whether knowing it would
  change what the agent does". It notes research is mixed and that one study found context files raised
  steps and cost without improving success overall.
  [source](https://aaif.io/blog/writing-an-effective-agents-md)

### Manus

- **"Context Engineering for AI Agents: Lessons from Building Manus"** (18 Jul 2025, Yichao Ji). Input to
  output is about 100:1, so cache hit rate is "the single most important metric for a production-stage AI
  agent"; cached input costs a tenth of uncached. Keep the prefix stable and context append-only, mask tools
  instead of removing them, use the file system as memory, keep a `todo.md` that the agent rewrites to keep
  goals in recent attention, and keep failed actions in context because "erasing failure removes evidence".
  [source](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)

## Patterns that recur

| Pattern | Who says it | What it means for a repo |
|---|---|---|
| Short entry file as a map | OpenAI, Claude Code docs, GitHub, AAIF, Gemini CLI | Under about 100 to 200 lines. Commands, gotchas, decisions not visible in code. Links out. |
| Progressive disclosure | Anthropic (skills, context), Cursor, Google, OpenAI | Nested context files, skills, docs read on demand, tool output in files. |
| Deterministic enforcement over instructions | Claude Code docs, OpenAI, Cursor ("constraints beat instructions") | Hooks, lints and CI for rules with no exceptions. Error messages that say how to fix. |
| A near-perfect verifier | Anthropic (C compiler, long-running), OpenAI | Tests and checks the agent can run, with terse output and logs in files. |
| Test like a user | Anthropic (both harness posts), OpenAI (browser, observability) | Browser automation and local logs the agent can read. |
| Separate reviewer with clean context | Anthropic (evaluator), Cognition, Claude Code docs | A read-only reviewer agent before PR. |
| State in files, not context | Anthropic (progress file, feature JSON), OpenAI (exec plans), Manus (todo.md), Google (artifacts) | Plans and progress checked into the repo. |
| Measure harness changes | Anthropic (evals, postmortem, skills), Cursor (A/B), Manus (cache rate) | A fixed task set, pass rate, tokens and cost per task. |
| Prune as models improve | Anthropic (harness design, managed agents, Claude Code docs) | Remove rules and components that stop being load-bearing. |
| Continuous cleanup | OpenAI (doc gardening, golden principles), Cursor (cleanup passes) | Scheduled agents that fix drift in small PRs. |
| Single writer, many readers | Cognition, Cursor | Parallel agents for search and review; one agent writes a given change. |

## Where the starter app matches

These are already in place. Items marked (PR #3) exist only on the audit branch until it merges.

1. **Short root file with nested, lazily loaded files.** Root `CLAUDE.md` is about 5 KB (roughly 1,200
   tokens **(inference: 4 characters per token)**). Folder-level `CLAUDE.md` files in `src/features/`,
   `supabase/functions/`, `supabase/migrations/` and `tests/` load only when work happens there. This is the
   OpenAI "map" and the Gemini CLI "JIT" pattern.
2. **One source of truth across tools.** `AGENTS.md` points to `CLAUDE.md` instead of copying it. This
   avoids the drift the AAIF guide warns about.
3. **Deterministic gates.** A PostToolUse hook lints each edited file. A Stop hook blocks on typecheck and
   migration rules, and (PR #3) also on the test gate and unit tests. (PR #3) A PreToolUse hook blocks force
   pushes, pushes to `main`, hosted Supabase commands and `.env` reads. CI repeats the checks. This is the Claude Code docs'
   "deterministic" column done properly.
4. **Lint rules that encode architecture.** Restricted imports, file and function size limits and no fetching
   in effects are lint errors, the same move as OpenAI's custom linters.
5. **Generated docs with staleness checks.** Swagger and the access matrix are generated and CI fails when
   they are stale. Links in Markdown are checked. This matches OpenAI's `generated/` folder and doc linting.
6. **Decisions recorded in the repo.** ADRs in `docs/decisions/`. The repo is the system of record.
7. **Skills for procedures.** `tdd`, `new-resource` and `new-migration` are small (about 1.2 to 1.8 KB) and
   load on demand, as the skills post recommends.
8. **Verification as a user.** Playwright specs, a Playwright MCP server (pinned to a version in PR #3), and
   a per-role endpoint test matrix. This is the strongest part of the harness and is better than what most
   published examples show **(opinion)**.

## Where it falls short

Ordered by how much each gap matters **(opinion)**.

1. **No way to tell if the harness works.** There is no eval set, no record of pass rates, and no token or
   cost tracking per task. Anthropic's postmortem shows that even a one-line prompt change can quietly hurt
   quality. Without measurement, the rules in `CLAUDE.md` and the hooks are untested beliefs, and nobody can
   answer "what did that PR cost?" from the repo.
2. **The Stop hook only blocks once.** `stop-checks.sh` exits 0 whenever `stop_hook_active` is true. That flag
   is set when the agent is already continuing because of a Stop hook. So if the first fix attempt still
   fails typecheck or tests, the second stop is allowed through. The Claude Code best practices page says:
   "If the hook blocks eight stops in a row with no tool call between them, Claude Code overrides the next
   block and ends the turn" (read 12 Dec 2026). The cap is documented. That the repo's own guard is then
   unnecessary is this report's **(inference)**.
3. **The test-first gate is easy to satisfy.** (PR #3) `scripts/harness/tests-changed.ts` passes if any test file
   changed anywhere in the diff. An unrelated one-line test edit unlocks any production change. It also
   cannot tell whether the test failed before the fix. `docs/testing.md` says this openly.
4. **Some hard rules are still prose.** In `CLAUDE.md`, "Compare emails or ids with `like`/`ilike`", "Hard-code
   colours", "Log request bodies, tokens or emails" and "Change access without updating permissions.ts, the
   seed, the tests and docs/access-matrix.md" are not enforced by a lint or CI check. The audit found a real
   `ilike` bug, so this is not theoretical. The Claude Code docs' test applies: a rule with no exceptions
   belongs in a hook or lint.
5. **`CLAUDE.md` describes what the code already shows.** The Layout block and parts of "Where each job goes"
   restate the folder tree, which current Claude Code guidance says to drop. The "non-negotiable" heading and
   the ❌ markers are the emphasis style the same docs now say causes over-application **(opinion; the docs
   address ALL CAPS and IMPORTANT, not emoji)**.
6. **No independent reviewer.** There is no `.claude/agents/` reviewer with read-only tools. Anthropic and
   Cognition both report that a clean-context reviewer catches bugs the author misses.
7. **No plan or progress files for multi-session work.** There is nothing like OpenAI's `exec-plans/` or
   Anthropic's progress log and feature list. Long tasks (like the audit itself) keep their plan in a chat
   thread, which the next session or agent cannot see. GitHub Issues hold backlog, but not in-flight state.
8. **Lint feedback misses shell edits.** The PostToolUse hook only fires on Edit and Write. Files changed by
   `sed`, scripts or codegen are not linted until CI, and the Stop hook does not run eslint.
9. **The agent cannot see the app's logs.** Sentry covers production. Locally, edge function and database
   logs are in the Supabase CLI output, not in files the agent is told to read. OpenAI's agents query logs and
   traces per worktree. There is also no single "boot everything and smoke test" command like Anthropic's
   `init.sh`; the stack takes three commands in two terminals.
10. **The app's own MCP tools are token-heavy.** `list_notes` returns full bodies for up to 50 notes as
    pretty-printed JSON, tool names are not namespaced, and most failures pass the raw database error message
    straight to the agent. Anthropic's tool-writing post recommends concise defaults, pagination and
    errors that say what to do next.
11. **No containment beyond deny rules and a guard hook.** `.claude/settings.json` does not turn on the
    Claude Code sandbox or limit network egress. Anthropic's containment post ranks environment boundaries
    above permission rules and classifiers. The audit thread notes that auto mode blocked its attempt to
    change the allow-list, so settings changes need Blake's hand.
12. **No scheduled cleanup.** Nothing checks that docs still describe the code (the link checker only checks
    that paths exist). OpenAI runs a doc-gardening agent for this.

## Ranked changes worth adopting

Each item names the source practice. Effort is a rough guess **(opinion)**.

1. **Keystone: a harness eval with cost tracking.** Add `evals/tasks/` with 20 to 30 tasks taken from real
   work on this repo (add a resource, fix the `ilike` bug from a failing test, add a permission, add an MCP
   tool). Run each with `claude -p` in a fresh worktree, grade with the repo's own checks (`npm run check`,
   the test gate, the task's own tests), and write pass/fail, turns, tokens and dollar cost to a results file.
   Run it before and after any change to `CLAUDE.md`, skills or hooks. Source: Anthropic evals post,
   postmortem, skills post; Cursor's A/B testing. Effort: one to two days. **(inference: headless mode's JSON
   output reports usage and cost; check the current headless docs before building on that.)**
2. **Make the Stop hook keep blocking.** Replace the `stop_hook_active` early exit with a small retry counter
   (for example, allow the stop after three failed attempts and print why), or remove it and rely on Claude
   Code's built-in cap. Add eslint on changed files to the same hook. Source: Claude Code best practices.
   Effort: an hour.
3. **Prove red before green.** Strengthen the CI test gate: run the PR's new or changed tests against the
   base branch's production code and require at least one to fail. That is the actual definition of
   test-first, and it cannot be satisfied by touching an unrelated test. Keep the `no-test-needed` label as
   the escape hatch. Source: Anthropic's "nearly perfect verifier" and long-running harness posts. Effort:
   half a day to a day.
4. **Turn the remaining prose rules into checks, with fix instructions in the message.** Add the
   `like`/`ilike` ban to `check-migrations.mjs` and an eslint rule for supabase-js `.ilike` on id or email
   columns; a lint rule against hex and rgb colours outside `src/index.css`; a CI check that a change to
   `permissions.ts` also changes the seed, `permission-matrix.test.ts` and `docs/access-matrix.md`. Then delete
   those lines from `CLAUDE.md` or reduce them to a pointer. Source: OpenAI custom linters, Claude Code docs.
   Effort: a day.
5. **Add a read-only reviewer agent.** `.claude/agents/reviewer.md` with `tools: Read, Grep, Glob`, a brief
   that reviews the diff against `CLAUDE.md`, the access matrix and the PR description, and reports only
   correctness gaps. Run it before opening a PR. Source: Anthropic evaluator, Cognition review loops, Claude
   Code docs. Effort: an hour to write, then tune from its transcripts.
6. **Trim `CLAUDE.md`.** Drop the Layout block, keep the commands table, the test table and gotchas. Replace
   "non-negotiable" and ❌ with plain sentences, and mark which rules are enforced (and by what) so the agent
   knows which ones it may weigh. Re-run the eval from item 1 before and after. Source: Claude Code docs,
   OpenAI, AAIF. Effort: an hour.
7. **Add plan and progress files.** `docs/plans/active/` and `docs/plans/completed/`, one file per multi-session
   piece of work, with goal, acceptance checks, a progress log and decisions. For big builds, a JSON checklist
   where only a `passes` field may change. Source: OpenAI exec plans, Anthropic long-running harness, Manus
   `todo.md`. Effort: an hour for the template.
8. **One-command boot and readable local logs.** An `npm run stack` (or `init.sh`) that starts Supabase, serves
   functions with output written to `logs/functions.log`, writes `.env.local` and runs a smoke test. Tell the
   agent in `CLAUDE.md` where the logs are. Source: Anthropic `init.sh`, OpenAI per-worktree observability,
   Cursor terminal output as files. Effort: half a day.
9. **Tighten the app's MCP tools.** Namespace names (`notes_list`, `notes_get`), return title and id by default
   with an option for full bodies, add a `limit`/cursor, and map common database errors to messages that say
   what to do. Source: Anthropic tool-writing post. Effort: half a day, test-first in `tests/api/mcp.test.ts`.
10. **Turn on the sandbox and egress limits in project settings.** Needs Blake to apply it, since auto mode
    blocks agents from loosening or changing permissions. Source: Anthropic containment post. Effort: an hour
    plus testing that `npm`, Docker and Supabase still work inside it.
11. **Schedule a doc-gardening run.** A weekly routine that compares `docs/` and the `CLAUDE.md` files against
    the code and opens a small PR for drift. Source: OpenAI. Effort: an hour to set up once the eval exists to
    check it does not make things worse.

Not recommended for this repo **(opinion)**: multi-agent writer swarms, a planner/generator/evaluator
pipeline for everyday changes, or context resets. The sources show these pay off on multi-hour autonomous
builds (and cost 20 times more in Anthropic's example), not on PR-sized work in a template.

## Cost: what the labs report

The numbers the labs publish give a sense of scale for budgeting agent work.

| Run | Duration | Cost | Source |
|---|---|---|---|
| Solo agent, game maker app | 20 min | $9 | [Anthropic, 24 Mar 2026](https://anthropic.com/engineering/harness-design-long-running-apps) |
| Full three-agent harness, same prompt | 6 hr | $200 | same |
| Three-agent harness, music app | 3 hr 50 min | $124.70 | same |
| 16 parallel agents, C compiler | 2 weeks | just under $20,000 (about 2B input, 140M output tokens) | [Anthropic, 5 Feb 2026](https://www.anthropic.com/research/building-c-compiler) |
| Lazy MCP tool loading | n/a | 46.9% fewer agent tokens | [Cursor, 6 Jan 2026](https://cursor.com/blog/dynamic-context-discovery) |
| MCP as code APIs | n/a | 150,000 to 2,000 tokens on one workflow | [Anthropic, 4 Nov 2025](https://www.anthropic.com/research/code-execution-with-mcp) |
| Cached vs uncached input | n/a | 10 times cheaper cached | [Manus, 18 Jul 2025](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) |

Two takeaways **(inference)**. First, input tokens dominate agent cost, so the size of what loads every turn
(root `CLAUDE.md`, skill descriptions, MCP tool lists, tool output) matters more than output length. This
repo's always-loaded context is small, which is good. Second, the cheapest saving is a stable prefix: avoid
editing `CLAUDE.md` or switching MCP servers mid-session, because both invalidate the prompt cache.

This report does not measure the token spend of the PR #3 audit run. Item 1 above is how that number becomes
routine instead of a one-off estimate.

## Sources

Anthropic
- [Effective context engineering for AI agents](https://anthropic.com/engineering/effective-context-engineering-for-ai-agents), 29 Sep 2025
- [Writing effective tools for agents](https://www.anthropic.com/research/writing-tools-for-agents), 11 Sep 2025
- [Equipping agents for the real world with Agent Skills](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills), 16 Oct 2025
- [Code execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp), 4 Nov 2025
- [Effective harnesses for long-running agents](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents), 26 Nov 2025
- [Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), 9 Jan 2026
- [Building a C compiler with a team of parallel Claudes](https://www.anthropic.com/research/building-c-compiler), 5 Feb 2026
- [Harness design for long-running application development](https://anthropic.com/engineering/harness-design-long-running-apps), 24 Mar 2026
- [How we built Claude Code auto mode](https://www.anthropic.com/research/claude-code-auto-mode), 25 Mar 2026
- [Scaling Managed Agents](https://anthropic.com/engineering/managed-agents), 8 Apr 2026
- [An update on recent Claude Code quality reports](https://www.anthropic.com/research/april-23-postmortem), 23 Apr 2026
- [How we contain Claude across products](https://www.anthropic.com/research/how-we-contain-claude), 25 May 2026
- [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory), 6 Nov 2026
- [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices), current docs, read 12 Dec 2026

OpenAI
- [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop), 23 Jan 2026
- [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering), 11 Feb 2026

Google
- [Architecting efficient context-aware multi-agent framework for production](https://developers.googleblog.com/architecting-efficient-context-aware-multi-agent-framework-for-production/), 4 Dec 2025
- [Provide context with GEMINI.md files](https://geminicli.com/docs/cli/gemini-md/), current docs, read 12 Dec 2026

Others
- [Cursor: Dynamic context discovery](https://cursor.com/blog/dynamic-context-discovery), 6 Jan 2026
- [Cursor: Towards self-driving codebases](https://cursor.com/blog/self-driving-codebases), 5 Feb 2026
- [Cognition: Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents), 12 Jun 2025
- [Cognition: Multi-Agents: What's Actually Working](https://cognition.com/blog/multi-agents-working), 22 Apr 2026
- [GitHub: How to write a great agents.md](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/), 19 Nov 2025
- [Agentic AI Foundation: Writing an effective AGENTS.md](https://aaif.io/blog/writing-an-effective-agents-md), 13 Aug 2026
- [Manus: Context Engineering for AI Agents](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus), 18 Jul 2025
