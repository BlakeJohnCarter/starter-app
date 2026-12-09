import { Link } from "react-router";
import { Badge } from "@/shared/ui/badge";

export interface WorkspaceRow {
  id: string | null;
  name: string | null;
  role: string | null;
  note_count: number | null;
}

export function WorkspaceList({ workspaces }: { workspaces: WorkspaceRow[] }) {
  if (workspaces.length === 0) {
    return <p className="text-muted-foreground">No workspaces yet. Create one to get started.</p>;
  }
  return (
    <ul className="divide-y rounded-lg border">
      {workspaces.map((w) => (
        <li key={w.id}>
          <Link to={`/w/${w.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted">
            <span className="font-medium">{w.name}</span>
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              {w.note_count ?? 0} notes <Badge variant="secondary">{w.role}</Badge>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
