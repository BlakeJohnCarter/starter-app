---
id: core-guardrails
title: Hard guardrails
description: The never-do list for agents. Pointers to the documents that own each rule, not copies.
zone: core
version: 1
updated: 2026-12-12
updated_by: human
tags: [rules, safety, testing, access]
review_by: 2027-03-12
---
# Hard guardrails

> Template: review it, then copy it to `memory/core/guardrails.md`. Agents never write `memory/core/`.

The root `CLAUDE.md` (**Hard rules**) and the `CLAUDE.md` files beside the code own these rules. If
this file disagrees with them, those files win and the disagreement is a bug.

## Data and environments

- Tests and scripts only ever point at `127.0.0.1`, never a hosted project (`docs/environments.md`).
- Agents never run `supabase db push` or `supabase link`; deploys go through CI (`docs/deploy.md`).
- No secrets, customer data or personal details in a commit, PR, log or memory file.

## Shipping

- Test first (`.claude/skills/tdd/SKILL.md`). Never skip or weaken a test to get green.
- Pull requests only; never push to `main`. A human merges.
- Access changes update `permissions.ts`, the seed, the tests and `docs/access-matrix.md` together.
- Never hand-edit `src/lib/database.types.ts` or `docs/api/`.

## Memory itself

- Agents never edit `memory/core/` or `memory/log/`. They propose in their scratchpad.
- Agents never apply dream proposals. A human decides.
- A choice with lasting effect is a new `docs/decisions/NNNN-*.md`, not a memory file.
