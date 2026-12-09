import { isWorkspaceRole } from "@domain/permissions.ts";
import { Link, useParams } from "react-router";
import { MembersPanel } from "@/features/members";
import { NotesPanel } from "@/features/notes";
import { Badge } from "@/shared/ui/badge";
import { useWorkspace } from "./queries";

/** Composition only: each panel owns its own data. */
export function WorkspacePage() {
  const { workspaceId = "" } = useParams();
  const workspace = useWorkspace(workspaceId);

  if (workspace.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (!workspace.data) return <p>Workspace not found, or you are not a member. <Link to="/" className="underline">Back</Link></p>;

  const role = isWorkspaceRole(workspace.data.role) ? workspace.data.role : null;
  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{workspace.data.name}</h1>
        <Badge variant="secondary">{role}</Badge>
      </header>
      <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
        <NotesPanel workspaceId={workspaceId} role={role} />
        <MembersPanel workspaceId={workspaceId} role={role} />
      </div>
    </div>
  );
}
