# Databases and environments

| Environment | Database | Who writes schema | App | Used for |
|-------------|----------|-------------------|-----|----------|
| **Local** (your dev DB) | Supabase CLI in Docker (`npm run stack`) | You, via migrations + `db reset` | `npm run dev` | Development, all tests. Disposable: reset any time |
| **CI** | Same local stack inside GitHub Actions | The PR's migrations | `vite dev` in the job | Every PR: endpoint + e2e tests |
| **Staging** | Hosted Supabase project `<app>-staging` | `deploy-db.yml` on merge to `main` | Vercel **Preview** deployments | Click-testing PRs with realistic data, before prod |
| **Production** | Hosted Supabase project `<app>-prod` | `deploy-db.yml`, manual approval | Vercel **Production** | Real users |

The local stack **is** the development database. A shared hosted "dev" database tends to get changed by
hand and drift from the migrations; avoid it. Nobody edits staging or production schema in the dashboard:
if it is not a migration on `main`, it does not exist.

## One-time setup

1. Install Docker and run `npm install`. `npm run db:start` pulls images the first time.
2. Create two hosted projects in the Supabase dashboard (staging, production). Same region as your Vercel functions.
3. In GitHub → Settings → Environments create `staging` and `production` (production: required reviewers).
   Add to each: `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`; repository secret `SUPABASE_ACCESS_TOKEN`.
4. Set function secrets per project: `supabase secrets set --project-ref <ref> RESEND_API_KEY=… SITE_URL=… ALLOWED_ORIGINS=…`.
5. Make yourself admin on a hosted project (SQL editor): `insert into user_roles (user_id, role) values ('<uuid>', 'admin');`

## How close the test database is to production

Production-like means the same schema, policies, functions and auth settings, built from the same files. It never
means a copy of production data: tests create their own users (`tests/api/support/actors.ts`).

| Part | Test database (local and CI) | Production | Kept in step by |
|------|------------------------------|------------|-----------------|
| Schema, RLS policies, SQL functions, storage policies | `supabase/migrations/`, applied from scratch | The same migrations, via `deploy-db.yml` | `npm run db:drift -- --linked` (weekly on staging, on demand for production) |
| Postgres and service versions | Images chosen by the Supabase CLI | Supabase's hosted versions | One CLI version, pinned in `package.json`, `ci.yml`, `deploy-db.yml` and `schema-drift.yml` (a unit test fails if they differ). `db.major_version` in `supabase/config.jsonc` matches the hosted project |
| Auth settings (password rules, email confirmation, MFA) | `supabase/config.jsonc` | Set in the dashboard | **Not automated.** Copy the `auth` values from `config.jsonc` to each hosted project after changing them. Local runs with email confirmation off so tests can sign in |
| Edge functions | `supabase functions serve` | `supabase functions deploy` in `deploy-db.yml` | Same code, same Deno version (`edge_runtime` in `config.jsonc`) |
| Scheduled jobs (`pg_cron`) | None | Set up by hand (`docs/operations.md`) | **Not automated** |
| Data | Created by each test | Real users | Never copied |

Start it with one command, the same one CI uses:

```bash
npm run stack        # Supabase in Docker + edge functions (log: logs/functions.log) + .env.local
npm run test:api     # endpoint tests per role
npm run test:e2e     # browser tests
npm run stack:stop
```

`npm run stack -- --db-only` skips the edge functions (enough for `npm run gen` and the REST/RPC tests).
In a cloud session, `scripts/dev/preload-edge-deps.sh` (run by the session setup) lets the edge functions start behind the TLS proxy.
`npm run gen` regenerates every generated file after a migration; `npm run gen:check` says whether they're stale.

**Cloud agent sessions** start Docker and the stack by themselves in the background (SessionStart hook,
`scripts/dev/agent-setup.sh`). What works there and what doesn't: `docs/harness.md`, "Cloud agent sessions".

## Seed data

`supabase/seed.sql` runs on `db reset` locally only. Tests create their own users and never rely on seed rows.

## Optional: per-PR databases (Supabase Branching)

On a paid plan, Supabase's GitHub integration can create a throwaway database for each PR from the
migrations, and the Supabase↔Vercel integration points that PR's Preview deployment at it. Turn it on once
several people open PRs at the same time and staging becomes a bottleneck. It replaces the "Staging" row
for previews; keep staging for the pre-production check.
