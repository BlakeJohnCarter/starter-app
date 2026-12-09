import { notePreview } from "@domain/notes.ts";
import { Button } from "@/shared/ui/button";
import type { Note } from "../api";

interface Props {
  note: Note;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function NoteCard({ note, canEdit, canDelete, onEdit, onDelete }: Props) {
  return (
    <article className="space-y-2 rounded-lg border p-4" aria-label={note.title}>
      <h3 className="font-medium">{note.title}</h3>
      {note.body && <p className="text-sm text-muted-foreground">{notePreview(note.body)}</p>}
      {(canEdit || canDelete) && (
        <div className="flex gap-2">
          {canEdit && <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>}
          {canDelete && <Button size="sm" variant="ghost" onClick={onDelete}>Delete</Button>}
        </div>
      )}
    </article>
  );
}
