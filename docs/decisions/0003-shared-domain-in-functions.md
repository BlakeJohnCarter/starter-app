# 0003 — Shared rules live in `supabase/functions/_shared/domain/`

**Status:** accepted

ForeverShared kept `planExpiry` in `src/lib` and again in `supabase/functions/_shared`, and they drifted.
Supabase bundles edge functions from `supabase/functions/`, so the shared copy lives there and the browser
imports it through the `@domain` Vite/TS alias. Files there must be pure TypeScript (no Deno or DOM APIs),
use relative imports with `.ts` extensions, and only bare-import packages mapped in every function's `deno.json`.
