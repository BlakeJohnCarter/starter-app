/**
 * Attachment rules shared by the upload UI and the database checks.
 * Object path: <workspace_id>/<note_id>/<attachment_id>-<safe name>. Storage policies decide access
 * from the first two segments, so the path itself is the authorization boundary.
 */
import { z } from "zod";

export const ATTACHMENTS_BUCKET = "attachments";
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** Keep in step with allowed_mime_types on the bucket (migration). */
export const ATTACHMENT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lower-case, ASCII letters/digits/dot/dash only, no directories. Never empty. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).filter(Boolean).filter((part) => part !== ".." && part !== ".").join("-");
  const cleaned = base.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^[-.]+/, "").slice(0, 100);
  return cleaned.replace(/-+$/, "") === "" ? "file" : cleaned;
}

export function attachmentPath(workspaceId: string, noteId: string, attachmentId: string, fileName: string): string {
  return `${workspaceId}/${noteId}/${attachmentId}-${safeFileName(fileName)}`;
}

export function parseAttachmentPath(path: string): { workspaceId: string; noteId: string } | null {
  const [workspaceId, noteId, file, ...rest] = path.split("/");
  if (!workspaceId || !noteId || !file || rest.length) return null;
  if (!UUID.test(workspaceId) || !UUID.test(noteId)) return null;
  return { workspaceId, noteId };
}

export const attachmentFileSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.enum(ATTACHMENT_TYPES, { message: "That file type is not allowed" }),
  size: z.number().int().positive().max(ATTACHMENT_MAX_BYTES, "Files can be up to 10 MB"),
});
