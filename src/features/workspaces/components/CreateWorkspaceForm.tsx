import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { workspaceInputSchema, type WorkspaceInput } from "@domain/notes.ts";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

interface Props {
  pending: boolean;
  onSubmit: (values: WorkspaceInput) => Promise<unknown>;
}

export function CreateWorkspaceForm({ pending, onSubmit }: Props) {
  const { register, handleSubmit, reset, formState } = useForm<WorkspaceInput>({
    resolver: zodResolver(workspaceInputSchema),
  });
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
    reset();
  });
  return (
    <form onSubmit={submit} className="flex items-end gap-2" noValidate>
      <div className="flex-1 space-y-1">
        <Label htmlFor="workspace-name">New workspace</Label>
        <Input id="workspace-name" placeholder="Name" {...register("name")} />
        {formState.errors.name && <p className="text-sm text-destructive">{formState.errors.name.message}</p>}
      </div>
      <Button type="submit" disabled={pending}>Create</Button>
    </form>
  );
}
