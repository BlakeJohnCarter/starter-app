import { WORKSPACE_ROLES, type WorkspaceRole } from "@domain/permissions.ts";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import type { Member } from "../api";

interface Props {
  member: Member;
  canChangeRole: boolean;
  canRemove: boolean;
  onRoleChange: (role: WorkspaceRole) => void;
  onRemove: () => void;
}

export function MemberRow({ member, canChangeRole, canRemove, onRoleChange, onRemove }: Props) {
  const label = member.profiles?.display_name ?? member.profiles?.email ?? member.user_id;
  return (
    <li className="flex items-center justify-between gap-2 px-4 py-3">
      <span className="truncate">{label}</span>
      <span className="flex items-center gap-2">
        {canChangeRole ? (
          <select
            aria-label={`Role for ${label}`}
            className="h-9 rounded-md border bg-background px-2"
            value={member.role}
            onChange={(e) => onRoleChange(e.target.value as WorkspaceRole)}
          >
            {WORKSPACE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        ) : (
          <Badge variant="secondary">{member.role}</Badge>
        )}
        {canRemove && <Button size="sm" variant="ghost" onClick={onRemove}>Remove</Button>}
      </span>
    </li>
  );
}
