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
   | `VITE_SENTRY_DSN` (optional) | staging DSN | production DSN |
   | `VITE_RELEASE` (optional) | `$VERCEL_GIT_COMMIT_SHA` | `$VERCEL_GIT_COMMIT_SHA` |

   Or install the Supabase integration in the Vercel marketplace, which syncs these for you.
3. In each Supabase project → Auth → URL configuration: Site URL = the Vercel production domain;
   add `https://*-<team>.vercel.app/**` to redirect URLs on **staging** only.
4. Every PR gets a Preview URL (against staging). `main` deploys to Production.

`vercel.json` also sets security headers (HSTS, CSP allowing only your Supabase and Sentry hosts, no framing, etc.).
Tighten `connect-src` to your exact project hosts once you know them.

## Database and functions

`.github/workflows/deploy-db.yml`:
- push to `main` → `supabase db push` + `supabase functions deploy` to **staging**;
- manual run ("Run workflow", target `production`) → same to **production**, after the environment's reviewers approve.

Order on a release: database first, then functions, then the frontend is already built from the same commit.
Migrations must be backwards-compatible with the frontend that is live while they run (add, then switch, then remove).

## Edge function secrets (per Supabase project)

```bash
supabase secrets set --project-ref <ref> \
  SITE_URL=https://app.example.com \
  ALLOWED_ORIGINS=https://app.example.com \
  RESEND_API_KEY=… EMAIL_FROM="App <noreply@example.com>"
```

`ALLOWED_ORIGINS` is a comma-separated allow-list. Unset, functions accept only the local dev server.
Never `*`. Then schedule `attachments-cleanup` (`docs/operations.md`).

After each deploy, check CORS against the hosted project. The local stack can't show this: its gateway adds
`Access-Control-Allow-Origin: *` to every function response.

```bash
curl -si -X OPTIONS https://<ref>.supabase.co/functions/v1/invite-member -H "Origin: https://app.example.com" | grep -i allow-origin
# expect: access-control-allow-origin: https://app.example.com
curl -si -X OPTIONS https://<ref>.supabase.co/functions/v1/invite-member -H "Origin: https://evil.example" | grep -i allow-origin
# expect: no output
```

## Branch protection (do once)

GitHub → Settings → Branches → `main`: require a pull request, require status checks
`checks`, `api-and-e2e`, `security`; disallow force pushes. That makes "PRs are standard" enforced, not hoped for.

Branch protection on a **private** repo needs GitHub Pro (or Team). On the free plan the API answers 403 and
nothing stops a push to `main` except the agent hooks (`.claude/hooks/guard-git.sh`) and habit.
