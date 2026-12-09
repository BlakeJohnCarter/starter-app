# Deploying: Vercel (frontend) + Supabase (database, auth, edge functions)

The frontend is a static Vite build on Vercel. Everything server-side stays on Supabase: there are no
Vercel functions, so there is one backend and one authorization model.

## Vercel

1. Import the GitHub repo in Vercel. Framework preset: **Vite** (`vercel.json` pins build/output and SPA rewrites).
2. Environment variables (Project → Settings → Environment Variables):

   | Name | Preview | Production |
   |------|---------|------------|
   | `VITE_SUPABASE_URL` | staging project URL | production project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | staging publishable key | production publishable key |

   Or install the Supabase integration in the Vercel marketplace, which syncs these for you.
3. In each Supabase project → Auth → URL configuration: Site URL = the Vercel production domain;
   add `https://*-<team>.vercel.app/**` to redirect URLs on **staging** only.
4. Every PR gets a Preview URL (against staging). `main` deploys to Production.

`vercel.json` also sets security headers (CSP allowing only your Supabase host, no framing, etc.).
Tighten `connect-src` to your exact project hosts once you know them.

## Database and functions

`.github/workflows/deploy-db.yml`:
- push to `main` → `supabase db push` + `supabase functions deploy` to **staging**;
- manual run ("Run workflow", target `production`) → same to **production**, after the environment's reviewers approve.

Order on a release: database first, then functions, then the frontend is already built from the same commit.
Migrations must be backwards-compatible with the frontend that is live while they run (add, then switch, then remove).

## Branch protection (do once)

GitHub → Settings → Branches → `main`: require a pull request, require status checks
`checks`, `api-and-e2e`, `security`; disallow force pushes. That makes "PRs are standard" enforced, not hoped for.
