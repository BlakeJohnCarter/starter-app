import { useState } from "react";
import { toast } from "sonner";
import { can, type WorkspaceRole } from "@domain/permissions.ts";
import { NoteAttachments } from "@/features/attachments";
import type { Note } from "../api";
import { useDeleteNote, useUpdateNote } from "../queries";
import { NoteCard } from "./NoteCard";
import { NoteForm } from "./NoteForm";

interface Props {
  workspaceId: string;
  role: WorkspaceRole | null;
  notes: Note[];
}

export function NoteList({ workspaceId, role, notes }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const update = useUpdateNote(workspaceId);
  const remove = useDeleteNote(workspaceId);

  if (notes.length === 0) return <p className="text-muted-foreground">No notes yet.</p>;

  return (
    <div className="space-y-3">
      {notes.map((note) =>
        editing === note.id ? (
          <NoteForm
            key={note.id}
            initial={{ title: note.title, body: note.body }}
            submitLabel="Save"
            pending={update.isPending}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => update.mutateAsync({ id: note.id, input }).then(() => setEditing(null), toastError)}
          />
        ) : (
          <NoteCard
            key={note.id}
            note={note}
            canEdit={can(role, "notes.update")}
            canDelete={can(role, "notes.delete")}
            onEdit={() => setEditing(note.id)}
            onDelete={() => remove.mutate(note.id, { onError: toastError })}
            footer={<NoteAttachments workspaceId={workspaceId} noteId={note.id} role={role} />}
          />
        ),
      )}
    </div>
  );
}

const toastError = (error: Error) => toast.error(error.message);
