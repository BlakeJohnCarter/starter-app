import { useNavigate } from "react-router";
import { toast } from "sonner";
import { CreateWorkspaceForm } from "./components/CreateWorkspaceForm";
import { WorkspaceList } from "./components/WorkspaceList";
import { useCreateWorkspace, useMyWorkspaces } from "./queries";

export function WorkspacesPage() {
  const workspaces = useMyWorkspaces();
  const create = useCreateWorkspace();
  const navigate = useNavigate();

  const onCreate = (values: { name: string }) =>
    create.mutateAsync(values).then(
      (id) => navigate(`/w/${id}`),
      (error: Error) => toast.error(error.message),
    );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Workspaces</h1>
      <CreateWorkspaceForm pending={create.isPending} onSubmit={onCreate} />
      {workspaces.isPending ? <p className="text-muted-foreground">Loading…</p> : <WorkspaceList workspaces={workspaces.data ?? []} />}
    </section>
  );
}
