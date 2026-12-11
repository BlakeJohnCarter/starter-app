# MCP

Two separate things:

## 1. The app's own MCP server (for users' AI clients)

`supabase/functions/mcp` — Streamable HTTP, stateless, official TypeScript SDK. URL:
`https://<project-ref>.supabase.co/functions/v1/mcp` (local: `http://127.0.0.1:54321/functions/v1/mcp`).

| Tool | Does | Needs |
|------|------|-------|
| `list_workspaces` | Your workspaces and role | signed in |
| `list_notes` | Notes in a workspace | `notes.read` |
| `get_note` | One note in full | `notes.read` |
| `search_notes` | Title/body contains text | `notes.read` |
| `create_note` | Create a note | `notes.create` |

**Auth:** the caller's Supabase access token as `Authorization: Bearer <token>`. The server creates a
client *as that user*, so RLS is the only authorization — exactly the same answers as the web app, proven
by `tests/api/mcp.test.ts`. No token → `401` with `WWW-Authenticate: Bearer`.

**Third-party clients (Claude, ChatGPT connectors)** need OAuth to get that token. Supabase Auth can act
as the OAuth 2.1 server (`auth.oauth_server` in `supabase/config.jsonc`, plus a consent page at
`/oauth/consent` in this app). Not built yet on purpose: add it when a product actually needs remote
connectors. The tools will not change — they already act as whoever the token belongs to.

**Adding a tool:** write the failing case in `tests/api/mcp.test.ts` (one allowed role, one denied), then
add it to `_shared/mcp/tools.ts`: validate with the shared zod schema, call PostgREST as the caller,
return JSON text. No permission checks in the tool.

## 2. MCP servers for coding agents (`.mcp.json`)

- **supabase** — the official Supabase MCP server pointed at the local stack (read-only by default
  in practice: it is a disposable database). Lets an agent list tables, run SQL and read advisors
  (`get_advisors` catches slow RLS patterns).
- **playwright** — drives the running app in a browser.
- **linear** — Linear's hosted MCP server (signs in with OAuth on first use). Agents read and file
  issues with it; workspace details and the PR-linking rule are in `.claude/linear.md`.

Never point the coding-agent Supabase MCP at production.
