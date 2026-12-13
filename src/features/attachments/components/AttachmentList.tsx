import { Button } from "@/shared/ui/button";
import type { Attachment } from "../api";

interface Props {
  attachments: Attachment[];
  canDelete: boolean;
  onDelete: (id: string) => void;
}

const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

export function AttachmentList({ attachments, canDelete, onDelete }: Props) {
  if (attachments.length === 0) return null;
  return (
    <ul aria-label="Files" className="space-y-1 text-sm">
      {attachments.map((a) => (
        <li key={a.id} className="flex items-center gap-2">
          {a.url ? <a href={a.url} target="_blank" rel="noreferrer" className="underline">{a.file_name}</a> : <span>{a.file_name}</span>}
          <span className="text-muted-foreground">{size(a.size_bytes)}</span>
          {canDelete && <Button size="sm" variant="ghost" onClick={() => onDelete(a.id)} aria-label={`Remove ${a.file_name}`}>Remove</Button>}
        </li>
      ))}
    </ul>
  );
}
