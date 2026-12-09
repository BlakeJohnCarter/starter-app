import type { NoteInput } from "@domain/notes.ts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createNote, deleteNote, listNotes, updateNote } from "./api";

export const noteKeys = {
  all: ["notes"] as const,
  list: (workspaceId: string) => [...noteKeys.all, "list", workspaceId] as const,
};

export function useNotes(workspaceId: string) {
  return useQuery({ queryKey: noteKeys.list(workspaceId), queryFn: () => listNotes(workspaceId) });
}

function useInvalidate(workspaceId: string) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: noteKeys.list(workspaceId) }),
      client.invalidateQueries({ queryKey: ["workspaces"] }),
    ]);
}

export function useCreateNote(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: (input: NoteInput) => createNote(workspaceId, input), onSuccess });
}

export function useUpdateNote(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: (v: { id: string; input: NoteInput }) => updateNote(v.id, v.input), onSuccess });
}

export function useDeleteNote(workspaceId: string) {
  const onSuccess = useInvalidate(workspaceId);
  return useMutation({ mutationFn: deleteNote, onSuccess });
}
