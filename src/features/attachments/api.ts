import { ATTACHMENTS_BUCKET, attachmentFileSchema, attachmentPath } from "@domain/attachments.ts";
import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

const SIGNED_URL_SECONDS = 60 * 60;

/** A note's files with short-lived signed URLs. Storage policies decide who gets a URL. */
export async function listAttachments(noteId: string) {
  const rows = unwrap(
    await supabase.from("note_attachments").select("id, file_name, content_type, size_bytes, object_path, created_at").eq("note_id", noteId).order("created_at"),
  );
  if (rows.length === 0) return [];
  const signed = unwrap(await supabase.storage.from(ATTACHMENTS_BUCKET).createSignedUrls(rows.map((r) => r.object_path), SIGNED_URL_SECONDS));
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({ ...r, url: urlFor.get(r.object_path) ?? null }));
}

/**
 * Upload first, then record the row. If the row insert fails the object stays orphaned (users
 * cannot delete objects); docs/operations.md covers sweeping those.
 */
export async function uploadAttachment(workspaceId: string, noteId: string, file: File) {
  const parsed = attachmentFileSchema.safeParse({ name: file.name, type: file.type, size: file.size });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "That file cannot be attached");
  const path = attachmentPath(workspaceId, noteId, crypto.randomUUID(), file.name);
  unwrap(await supabase.storage.from(ATTACHMENTS_BUCKET).upload(path, file, { contentType: file.type, upsert: false }));
  unwrap(await supabase.from("note_attachments").insert({
    workspace_id: workspaceId, note_id: noteId, object_path: path, file_name: file.name, content_type: file.type, size_bytes: file.size,
  }));
}

/** Deletes the row; a trigger queues the object and attachments-cleanup removes it. */
export async function deleteAttachment(id: string) {
  unwrap(await supabase.from("note_attachments").delete().eq("id", id));
}

export type Attachment = Awaited<ReturnType<typeof listAttachments>>[number];
