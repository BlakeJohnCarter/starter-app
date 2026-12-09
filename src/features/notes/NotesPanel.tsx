import { toast } from "sonner";
import { can, type WorkspaceRole } from "@domain/permissions.ts";
import { NoteForm } from "./components/NoteForm";
import { NoteList } from "./components/NoteList";
import { useCreateNote, useNotes } from "./queries";

export function NotesPanel({ workspaceId, role }: { workspaceId: string; role: WorkspaceRole | null }) {
  const notes = useNotes(workspaceId);
  const create = useCreateNote(workspaceId);

  return (
    <section className="space-y-4" aria-labelledby="notes-heading">
      <h2 id="notes-heading" className="text-lg font-semibold">Notes</h2>
      {can(role, "notes.create") && (
        <NoteForm
          submitLabel="Add note"
          pending={create.isPending}
          onSubmit={(input) => create.mutateAsync(input).catch((e: Error) => toast.error(e.message))}
        />
      )}
      {notes.isPending ? <p className="text-muted-foreground">Loading…</p> : <NoteList workspaceId={workspaceId} role={role} notes={notes.data ?? []} />}
    </section>
  );
}
