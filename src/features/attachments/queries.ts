import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteAttachment, listAttachments, uploadAttachment } from "./api";

export const attachmentKeys = {
  list: (noteId: string) => ["attachments", noteId] as const,
};

export function useAttachments(noteId: string) {
  // Signed URLs last an hour; refetch well before that.
  return useQuery({ queryKey: attachmentKeys.list(noteId), queryFn: () => listAttachments(noteId), staleTime: 30 * 60 * 1000 });
}

export function useUploadAttachment(workspaceId: string, noteId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => uploadAttachment(workspaceId, noteId, file),
    onSuccess: () => client.invalidateQueries({ queryKey: attachmentKeys.list(noteId) }),
  });
}

export function useDeleteAttachment(noteId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteAttachment,
    onSuccess: () => client.invalidateQueries({ queryKey: attachmentKeys.list(noteId) }),
  });
}
