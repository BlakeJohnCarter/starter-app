import { toast } from "sonner";
import { can, type WorkspaceRole } from "@domain/permissions.ts";
import { InviteForm } from "./components/InviteForm";
import { MemberRow } from "./components/MemberRow";
import { useChangeRole, useInviteMember, useMembers, useRemoveMember } from "./queries";

const toastError = (e: Error) => toast.error(e.message);

export function MembersPanel({ workspaceId, role }: { workspaceId: string; role: WorkspaceRole | null }) {
  const members = useMembers(workspaceId);
  const invite = useInviteMember(workspaceId);
  const changeRole = useChangeRole(workspaceId);
  const remove = useRemoveMember(workspaceId);
  const canManage = can(role, "members.manage");

  return (
    <section className="space-y-4" aria-labelledby="members-heading">
      <h2 id="members-heading" className="text-lg font-semibold">Members</h2>
      {canManage && (
        <InviteForm workspaceId={workspaceId} pending={invite.isPending} onSubmit={(v) => invite.mutateAsync(v).catch(toastError)} />
      )}
      <ul className="divide-y rounded-lg border">
        {(members.data ?? []).map((m) => (
          <MemberRow
            key={m.user_id}
            member={m}
            canManage={canManage}
            onRoleChange={(newRole) => changeRole.mutate({ userId: m.user_id, role: newRole }, { onError: toastError })}
            onRemove={() => remove.mutate(m.user_id, { onError: toastError })}
          />
        ))}
      </ul>
    </section>
  );
}
