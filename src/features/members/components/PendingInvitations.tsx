import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import type { Invitation } from "../api";

interface Props {
  invitations: Invitation[];
  onRevoke: (id: string) => void;
}

/** Invitations waiting for the invitee to accept. Nobody is a member until they do. */
export function PendingInvitations({ invitations, onRevoke }: Props) {
  if (invitations.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 id="pending-invitations-heading" className="text-sm font-medium text-muted-foreground">Pending invitations</h3>
      <ul aria-labelledby="pending-invitations-heading" className="divide-y rounded-lg border">
        {invitations.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
            <span className="truncate">{i.email}</span>
            <span className="flex items-center gap-2">
              <Badge variant="outline">{i.role}</Badge>
              <Button size="sm" variant="ghost" onClick={() => onRevoke(i.id)} aria-label={`Revoke invitation for ${i.email}`}>Revoke</Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
