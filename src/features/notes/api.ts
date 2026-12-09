import type { NoteInput } from "@domain/notes.ts";
import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

const COLUMNS = "id, workspace_id, title, body, created_by, created_at, updated_at";

export async function listNotes(workspaceId: string) {
  return unwrap(
    await supabase.from("notes").select(COLUMNS).eq("workspace_id", workspaceId).order("updated_at", { ascending: false }),
  );
}

export async function createNote(workspaceId: string, input: NoteInput) {
  return unwrap(await supabase.from("notes").insert({ workspace_id: workspaceId, ...input }).select(COLUMNS).single());
}

export async function updateNote(id: string, input: NoteInput) {
  return unwrap(await supabase.from("notes").update(input).eq("id", id).select(COLUMNS).single());
}

export async function deleteNote(id: string) {
  unwrap(await supabase.from("notes").delete().eq("id", id));
}

export type Note = Awaited<ReturnType<typeof listNotes>>[number];
