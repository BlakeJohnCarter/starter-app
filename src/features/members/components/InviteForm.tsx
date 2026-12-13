import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { inviteInputSchema, type InviteInput } from "@domain/notes.ts";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

interface Props {
  workspaceId: string;
  pending: boolean;
  onSubmit: (values: InviteInput) => Promise<unknown>;
}

export function InviteForm({ workspaceId, pending, onSubmit }: Props) {
  const emailId = useId();
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(inviteInputSchema),
    defaultValues: { workspaceId, email: "", role: "viewer" as const },
  });
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
    reset({ workspaceId, email: "", role: values.role });
  });
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="min-w-48 flex-1 space-y-1">
        <Label htmlFor={emailId}>Invite by email</Label>
        <Input id={emailId} type="email" {...register("email")} />
        {formState.errors.email && <p className="text-sm text-destructive">{formState.errors.email.message}</p>}
      </div>
      <select aria-label="Role" className="h-10 rounded-md border bg-background px-2" {...register("role")}>
        <option value="viewer">Viewer</option>
        <option value="editor">Editor</option>
      </select>
      <Button type="submit" disabled={pending}>Invite</Button>
    </form>
  );
}
