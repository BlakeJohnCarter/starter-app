# Backlog

What the template is missing, from the audit of 2026-12-09. **P0** = bug or broken promise, fix now.
**P1** = every product needs it, or it is dangerous to copy wrong. **P2** = add when a real product needs it.

Rule of thumb: only add to the template what you have needed in a real product. Everything else is a guess.

## Bugs

| P | Item | Where |
|---|------|-------|
| P0 | Invite matches with `ilike`, so `_` and `%` are wildcards: inviting `john_smith@x.com` can add `johnxsmith@x.com`. Two matches → wrong "no account" | `supabase/functions/invite-member/index.ts` |
| P0 | `profiles.email` only set on sign-up; stale after an email change. Add an `after update of email` trigger | migration |
| P0 | Password minimum is 8 in the client, 6 on the server (`minimum_password_length`). Server wins | `supabase/config.jsonc` |
| P0 | Stale references: `seed.sql` → `tests/api/support/users.ts`, `tools.ts` → `tools.test.ts`. Neither exists | comments |
| P1 | Invite response leaks whether an email has an account (404 vs 200) | `invite-member` |

## Enforcement

| P | Item |
|---|------|
| P0 | Branch protection is unavailable on a free private repo (GitHub 403). Upgrade to Pro, or accept "PRs only" is a convention |
| P0 | Production approval (environment required reviewers) likely also needs a paid plan for private repos — verify |
| P1 | Supabase staging + production projects and GitHub environment secrets (deploy job fails at `supabase link`) |
| P1 | Vercel project with Preview → staging, Production → production |

## Product basics

| P | Item |
|---|------|
| P1 | Password reset flow |
| P1 | Email confirmation: "check your inbox" state after sign-up (hosted projects confirm by default) |
| P1 | Route `errorElement` / error boundary — a render error shows a blank page today |
| P1 | Pagination in the example (`listNotes` fetches every row; whatever is copied will grow) |
| P1 | Profile page: set `display_name` (column + grant exist, no UI) |
| P1 | Workspace settings: rename and delete (RLS allows, no UI) |
| P2 | Magic link / Google sign-in |
| P2 | Account deletion |
| P2 | Invite people without an account (pending invitations + accept link) |
| P2 | MCP `update_note` / `delete_note` tools |

## Patterns the template should show once

| P | Item |
|---|------|
| P1 | Incoming webhook (e.g. Stripe): signature check, `verify_jwt: false`, idempotency, service role. Most dangerous to get wrong |
| P1 | Error tracking (Sentry or similar) in browser and edge functions |
| P1 | Rate limiting on edge functions and MCP |
| P2 | File uploads: Storage buckets with RLS by workspace |
| P2 | Background / scheduled jobs (pg_cron or queues) |
| P2 | Audit log (role changes, deletes) |
| P2 | Realtime, if used (its access rules differ) |

## Operations

| P | Item |
|---|------|
| P1 | Dependabot or Renovate |
| P1 | Backups and rollback plan (migrations are forward-only) in `docs/deploy.md` |
| P1 | Development seed: demo users and data so a fresh clone has something to click |
| P2 | Accessibility checks (axe) in Playwright |
| P2 | `.nvmrc` / `engines` pin matching CI (Node 22) |

## Harness and context engineering

See [harness.md](harness.md) for how the setup works.

| P | Item | Why |
|---|------|-----|
| P0 | **No formatter.** No Prettier (or Biome) and nothing formats on write. Diffs fill with whitespace churn and agents and humans reformat each other | Add Prettier, run it in the PostToolUse hook and `check` |
| P1 | **Cloud sessions start cold.** No environment setup script, so every cloud session re-runs `npm ci`, `supabase start`, `env:local` by hand (or skips the API tests) | Add a setup script / SessionStart hook |
| P1 | **Hooks fail open.** If `jq` or `node_modules` is missing the hooks silently exit 0 and nothing is checked | Exit 2 with "run npm ci" when a dependency is missing |
| P1 | **Stop hook skips lint and unit tests.** Only typecheck + migration rules; the agent can finish with failing `npm test` | Add `npm test` (fast) to the Stop hook |
| P1 | **Deny list is bypassable** (`git push -u origin main`, `supabase db push` without `npx`, `cat .env`) | Add the obvious variants; rely on server-side protection for real |
| P1 | **Stale-reference check covers Markdown links only.** File paths in code comments and skills are not checked (two stale ones found) | Extend `docs:check-links` to backticked paths in `*.md`, `SKILL.md` and comments |
| P1 | **Missing skills** for common jobs: `new-edge-function`, `new-mcp-tool`, `fix-bug` (reproduce in a test first) | Short procedures, like the existing three |
| P1 | **No review agent for access changes.** CODEOWNERS asks a human, but nothing checks RLS / grants / `SECURITY DEFINER` before the PR | A `.claude/agents/rls-reviewer.md` subagent with the migration checklist |
| P2 | **`.mcp.json` pins `@playwright/mcp@latest`** — supply-chain and drift risk | Pin a version |
| P2 | **Root `CLAUDE.md` doesn't say when to use the MCP tools** (Playwright to verify UI, supabase-local to inspect data) | One line each |
| P2 | **No lessons log.** Mistakes agents make repeatedly have nowhere to go except more rules in `CLAUDE.md` | `docs/lessons.md`; promote a lesson to a check when it repeats |
| P2 | **No way to measure the harness.** Nothing tells you whether agents actually follow the rules | A few scripted tasks ("add a tasks resource") run periodically; count rule violations and CI loops |
| P2 | **Product context missing.** The template has architecture context but no slot for domain context (glossary, users, what matters) | `docs/product.md` stub that each product fills in |
