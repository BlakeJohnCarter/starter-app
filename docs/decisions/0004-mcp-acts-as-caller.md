# 0004 — The MCP server acts as the caller

**Status:** accepted

The MCP server forwards the caller's JWT and never holds the service role. Tools contain no permission
logic. An AI client therefore can do exactly what its user can do in the web app — no second permission
system to keep in step, and `mcp.test.ts` proves it per role.
