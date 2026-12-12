# Databases and environments

| Environment | Database | Who writes schema | App | Used for |
|-------------|----------|-------------------|-----|----------|
| **Local** (your dev DB) | Supabase CLI in Docker (`npm run db:start`) | You, via migrations + `db reset` | `npm run dev` | Development, all tests. Disposable: reset any time |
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

## Seed data

`supabase/seed.sql` runs on `db reset` locally only. Tests create their own users and never rely on seed rows.

## Optional: per-PR databases (Supabase Branching)

On a paid plan, Supabase's GitHub integration can create a throwaway database for each PR from the
migrations, and the Supabase↔Vercel integration points that PR's Preview deployment at it. Turn it on once
several people open PRs at the same time and staging becomes a bottleneck. It replaces the "Staging" row
for previews; keep staging for the pre-production check.
