# Starter App

A template for products on **React + Supabase**, deployed on **Vercel**, built test-first through pull
requests, with an **MCP server** so AI clients can use the app as its users.

It distils what worked in ForeverShared (PostgREST as the API, RLS as authorization, an access matrix,
migration security checks, generated API docs) and fixes what didn't (giant components, database calls
everywhere, rules copied between browser and server, context docs that drifted).

## Start

```bash
npm install
npm run db:start          # local Supabase in Docker
npm run env:local         # .env.local from the local stack
npm run functions:serve   # second terminal
npm run dev               # http://127.0.0.1:5173
```

```bash
npm run check:full        # typecheck, lint, unit, migration rules, endpoint-per-role, Playwright
```

## Read next

- [docs/principles.md](docs/principles.md) — **start here**: the brief, engineering principles, how agents are set up
- [CLAUDE.md](CLAUDE.md) — how work is done here (also for AI agents)
- [docs/lessons.md](docs/lessons.md) — what went wrong and what changed
- [docs/access-matrix.md](docs/access-matrix.md) — who can do what
- [docs/testing.md](docs/testing.md) — the TDD loop, endpoint tests, Swagger
- [docs/environments.md](docs/environments.md) — local, CI, staging, production databases
- [docs/deploy.md](docs/deploy.md) — Vercel + Supabase, branch protection
- [docs/mcp.md](docs/mcp.md) — the app's MCP server and agent MCP setup
- [docs/harness.md](docs/harness.md) — how the agent setup works (context + harness engineering)
- [GitHub Issues](https://github.com/BlakeJohnCarter/starter-app/issues) — what's missing, prioritised ([docs/issues.md](docs/issues.md))

## Make it yours

1. Rename in `package.json`, `supabase/config.jsonc` (`project_id`), `index.html`.
2. Use the `new-resource` skill (or copy `notes/`) for your first real resource, test-first.
3. Delete the example resource once yours replaces it (migrations, `features/notes`, tests, MCP tools).
