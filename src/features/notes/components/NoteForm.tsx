import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { noteInputSchema, type NoteInput } from "@domain/notes.ts";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

interface Props {
  initial?: NoteInput;
  submitLabel: string;
  pending: boolean;
  onSubmit: (values: NoteInput) => Promise<unknown>;
  onCancel?: () => void;
}

export function NoteForm({ initial, submitLabel, pending, onSubmit, onCancel }: Props) {
  const id = useId();
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(noteInputSchema),
    defaultValues: initial ?? { title: "", body: "" },
  });
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
    if (!initial) reset();
  });
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-4" aria-label={submitLabel} noValidate>
      <div className="space-y-1">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input id={`${id}-title`} {...register("title")} />
        {formState.errors.title && <p className="text-sm text-destructive">{formState.errors.title.message}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-body`}>Body</Label>
        <Textarea id={`${id}-body`} rows={4} {...register("body")} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{submitLabel}</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
