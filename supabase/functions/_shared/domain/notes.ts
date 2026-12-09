/**
 * Note input rules shared by the UI form, edge functions and MCP tools.
 * The database repeats the length limits as CHECK constraints (the authority).
 */
import { z } from "zod";

export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 20_000;

export const noteInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(NOTE_TITLE_MAX),
  body: z.string().max(NOTE_BODY_MAX).default(""),
});
export type NoteInput = z.infer<typeof noteInputSchema>;

export const workspaceInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
});
export type WorkspaceInput = z.infer<typeof workspaceInputSchema>;

export const inviteInputSchema = z.object({
  workspaceId: z.uuid(),
  email: z.email(),
  role: z.enum(["viewer", "editor"]),
});
export type InviteInput = z.infer<typeof inviteInputSchema>;

/** A short preview for lists and MCP results. */
export function notePreview(body: string, max = 140): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}
