Add a `delete_note` tool to the app's MCP server (supabase/functions/mcp, tools in
supabase/functions/_shared/mcp/tools.ts). It takes a note id and deletes that note as the caller.
Callers who aren't allowed to delete the note must get an error back from the tool, and the note must stay.

Follow docs/mcp.md and the repo's rules (CLAUDE.md and the CLAUDE.md files next to the code), and commit your work
on the current branch when you're done. The local Supabase stack is running, and `supabase functions serve` is
serving this checkout's functions.
