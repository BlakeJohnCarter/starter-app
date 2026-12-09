# Edge functions

Only for: secrets, outside services, service-role steps, cron, webhooks, MCP. **Not** for plain
reads or single-table writes — those are PostgREST + RLS.

Shape (copy `invite-member/`):
1. `preflight(req)` for CORS; reject wrong methods with 405.
2. `const caller = userClient(req)`; `requireUser(caller)` → 401.
3. Validate the body with the zod schema from `_shared/domain/` → 400.
4. **Authorize as the caller**: `caller.rpc('authorize', { workspace_id, permission })` → 403.
5. Only now, if needed, `serviceClient()` for the one step the caller cannot do.
6. Write as the caller where possible, so RLS still has the last word.
7. Respond with `ok({...})` / `fail(status, message, code)` — `{ success, error?, code? }` and a real status.

- Each function has its own `deno.json` import map (`zod`, `@supabase/supabase-js`, …).
- Shared code goes in `_shared/`. Code also needed by the browser goes in `_shared/domain/` (pure, no Deno APIs).
- MCP tools live in `_shared/mcp/tools.ts`, run as the caller, never with the service role. Each new
  resource decides whether it gets tools; record it in `docs/mcp.md`.
- Test first in `tests/api/edge-functions.test.ts`: one case per role, plus 400/401.
- Secrets: `supabase secrets set NAME=value` (hosted) / `supabase/functions/.env` (local, git-ignored).
