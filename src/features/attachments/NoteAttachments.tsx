import { toast } from "sonner";
import { can, type WorkspaceRole } from "@domain/permissions.ts";
import { AttachFileInput } from "./components/AttachFileInput";
import { AttachmentList } from "./components/AttachmentList";
import { useAttachments, useDeleteAttachment, useUploadAttachment } from "./queries";

interface Props {
  workspaceId: string;
  noteId: string;
  role: WorkspaceRole | null;
}

/** A note's files. Rendered inside NoteCard through its `footer` slot, so notes stays file-agnostic. */
export function NoteAttachments({ workspaceId, noteId, role }: Props) {
  const attachments = useAttachments(noteId);
  const upload = useUploadAttachment(workspaceId, noteId);
  const remove = useDeleteAttachment(noteId);
  const toastError = (e: Error) => toast.error(e.message);

  if (!can(role, "attachments.read")) return null;
  return (
    <div className="space-y-2 border-t pt-2">
      <AttachmentList attachments={attachments.data ?? []} canDelete={can(role, "attachments.delete")} onDelete={(id) => remove.mutate(id, { onError: toastError })} />
      {can(role, "attachments.create") && <AttachFileInput pending={upload.isPending} onFile={(f) => upload.mutate(f, { onError: toastError })} />}
    </div>
  );
}
