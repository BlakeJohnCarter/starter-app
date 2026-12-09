/**
 * MCP tools for the example resource. Each tool is a thin wrapper:
 *   validate with the shared zod schema -> call PostgREST AS THE CALLER -> shape the result.
 * There is NO permission logic here: RLS decides, exactly as for the web app.
 * Imported by supabase/functions/mcp (Deno) and by tools.test.ts (Vitest).
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, notePreview } from "../domain/notes.ts";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const result = (data: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const failure = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

export function registerTools(server: McpServer, db: SupabaseClient) {
  server.registerTool(
    "list_workspaces",
    { description: "List the workspaces you belong to, with your role in each.", inputSchema: {} },
    async () => {
      const { data, error } = await db.from("my_workspaces").select("id, name, role, note_count").order("name");
      return error ? failure(error.message) : result(data);
    },
  );

  server.registerTool(
    "list_notes",
    { description: "List notes in a workspace (newest first).", inputSchema: { workspaceId: z.uuid() } },
    async ({ workspaceId }) => {
      const { data, error } = await db
        .from("notes").select("id, title, body, updated_at").eq("workspace_id", workspaceId)
        .order("updated_at", { ascending: false }).limit(50);
      if (error) return failure(error.message);
      return result(data.map((n) => ({ id: n.id, title: n.title, preview: notePreview(n.body), updated_at: n.updated_at })));
    },
  );

  server.registerTool(
    "get_note",
    { description: "Read one note in full.", inputSchema: { noteId: z.uuid() } },
    async ({ noteId }) => {
      const { data, error } = await db.from("notes").select("id, workspace_id, title, body, updated_at").eq("id", noteId).maybeSingle();
      if (error) return failure(error.message);
      return data ? result(data) : failure("Note not found, or you cannot see it.");
    },
  );

  server.registerTool(
    "search_notes",
    {
      description: "Find notes whose title or body contains the text.",
      inputSchema: { workspaceId: z.uuid(), query: z.string().trim().min(2).max(100) },
    },
    async ({ workspaceId, query }) => {
      const pattern = `%${query.replace(/[%_,()]/g, " ")}%`;
      const { data, error } = await db
        .from("notes").select("id, title, body").eq("workspace_id", workspaceId)
        .or(`title.ilike.${pattern},body.ilike.${pattern}`).limit(20);
      if (error) return failure(error.message);
      return result(data.map((n) => ({ id: n.id, title: n.title, preview: notePreview(n.body) })));
    },
  );

  server.registerTool(
    "create_note",
    {
      description: "Create a note. Needs the editor or owner role in that workspace.",
      inputSchema: {
        workspaceId: z.uuid(),
        title: z.string().trim().min(1).max(NOTE_TITLE_MAX),
        body: z.string().max(NOTE_BODY_MAX).default(""),
      },
    },
    async ({ workspaceId, title, body }) => {
      const { data, error } = await db.from("notes").insert({ workspace_id: workspaceId, title, body }).select("id, title").single();
      if (error?.code === "42501") return failure("You do not have permission to create notes in this workspace.");
      return error ? failure(error.message) : result(data);
    },
  );
}
