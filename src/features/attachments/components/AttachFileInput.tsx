import { useId } from "react";
import { ATTACHMENT_TYPES } from "@domain/attachments.ts";
import { Label } from "@/shared/ui/label";

interface Props {
  pending: boolean;
  onFile: (file: File) => void;
}

export function AttachFileInput({ pending, onFile }: Props) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <Label htmlFor={id} className="text-muted-foreground">Attach a file</Label>
      <input
        id={id}
        type="file"
        accept={ATTACHMENT_TYPES.join(",")}
        disabled={pending}
        className="text-sm"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
