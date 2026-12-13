import { toast } from "sonner";
import { can, type WorkspaceRole } from "@domain/permissions.ts";
import { InviteForm } from "./components/InviteForm";
import { MemberRow } from "./components/MemberRow";
import { PendingInvitations } from "./components/PendingInvitations";
import { useChangeRole, useInvitations, useInviteMember, useMembers, useRemoveMember, useRevokeInvitation } from "./queries";

const toastError = (e: Error) => toast.error(e.message);

export function MembersPanel({ workspaceId, role }: { workspaceId: string; role: WorkspaceRole | null }) {
  const canManage = can(role, "members.manage");
  const members = useMembers(workspaceId);
  const invitations = useInvitations(workspaceId, canManage);
  const invite = useInviteMember(workspaceId);
  const revoke = useRevokeInvitation(workspaceId);
  const changeRole = useChangeRole(workspaceId);
  const remove = useRemoveMember(workspaceId);

  const sendInvite = (v: Parameters<typeof invite.mutateAsync>[0]) =>
    invite.mutateAsync(v).then(() => toast.success(`Invitation sent to ${v.email}`), toastError);

  return (
    <section className="space-y-4" aria-labelledby="members-heading">
      <h2 id="members-heading" className="text-lg font-semibold">Members</h2>
      {canManage && <InviteForm workspaceId={workspaceId} pending={invite.isPending} onSubmit={sendInvite} />}
      {canManage && <PendingInvitations invitations={invitations.data ?? []} onRevoke={(id) => revoke.mutate(id, { onError: toastError })} />}
      <ul aria-label="Members" className="divide-y rounded-lg border">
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
