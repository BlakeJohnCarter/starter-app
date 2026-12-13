# Edge functions

Only for: secrets, outside services, service-role steps, cron, webhooks, MCP. **Not** for plain
reads or single-table writes — those are PostgREST + RLS.

Shape (copy `invitations/`). Name a function after the resource it serves (`invitations`, not `invite-member`); POST that creates answers 201 via `created()`, a wrong method answers `methodNotAllowed("POST")`:
0. `Deno.serve(withHandler("<name>", async (req, ctx) => …))`: CORS allow-list, `x-request-id`, one JSON log line,
   500 without a stack trace. Never set CORS headers by hand.
1. Reject wrong methods with 405.
2. `const caller = userClient(req)`; `requireUser(caller)` → 401.
3. Validate the body with the zod schema from `_shared/domain/` → 400.
4. **Rate limit** anything that does work: `caller.rpc('consume_rate_limit', { bucket })` → 429. Limits live in `rate_limit_buckets`; add a bucket in a migration.
5. **Authorize as the caller**: `authorizeCaller(caller, workspaceId, "x.y")` from `_shared/supabase.ts` → 403. Typed; a raw
   `rpc('authorize')`, or `serviceClient()` before this call, fails `npm run security:functions`.
6. Only now, if needed, `serviceClient()` for the one step the caller cannot do.
7. Write as the caller where possible, so RLS still has the last word.
8. Respond with `ok({...})` / `fail(status, message, code)` — `{ success, error?, code? }` and a real status.

- Each function has its own `deno.json` import map (`zod`, `@supabase/supabase-js`, …).
- Shared code goes in `_shared/`. Code also needed by the browser goes in `_shared/domain/` (pure, no Deno APIs).
- MCP tools live in `_shared/mcp/tools.ts`, run as the caller, never with the service role. Each new
  resource decides whether it gets tools; record it in `docs/mcp.md`.
- Test first in `tests/api/edge-functions.test.ts`: one case per role, plus 400/401.
- Secrets: `supabase secrets set NAME=value` (hosted) / `supabase/functions/.env` (local, git-ignored).
- Service-role-only jobs (cron) check `Authorization` against `SUPABASE_SERVICE_ROLE_KEY` with `safeEqual` → 403
  (see `attachments-cleanup/`). Logs: `log(level, event, fields)`, never bodies, tokens or emails.
