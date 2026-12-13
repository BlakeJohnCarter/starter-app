import { toast } from "sonner";
import { can, WORKSPACE_ROLES, type WorkspaceRole } from "@domain/permissions.ts";
import { policies } from "@domain/policies.ts";
import { useSession } from "@/features/auth";
import { InviteForm } from "./components/InviteForm";
import { MemberRow } from "./components/MemberRow";
import { PendingInvitations } from "./components/PendingInvitations";
import type { Member } from "./api";
import { useChangeRole, useInvitations, useInviteMember, useMembers, useRemoveMember, useRevokeInvitation } from "./queries";

const toastError = (e: Error) => toast.error(e.message);
const record = (m: Member) => ({ userId: m.user_id, role: m.role });

export function MembersPanel({ workspaceId, role }: { workspaceId: string; role: WorkspaceRole | null }) {
  const canManage = can(role, "members.manage");
  const session = useSession();
  const actor = { userId: session.status === "ready" ? (session.session?.user.id ?? "") : "", role, isAdmin: false };
  const members = useMembers(workspaceId);
  const invitations = useInvitations(workspaceId, canManage);
  const invite = useInviteMember(workspaceId);
  const revoke = useRevokeInvitation(workspaceId);
  const changeRole = useChangeRole(workspaceId);
  const remove = useRemoveMember(workspaceId);
  const rows = members.data ?? [];
  const ctx = { ownerCount: rows.filter((m) => m.role === "owner").length };

  const sendInvite = (v: Parameters<typeof invite.mutateAsync>[0]) =>
    invite.mutateAsync(v).then(() => toast.success(`Invitation sent to ${v.email}`), toastError);

  return (
    <section className="space-y-4" aria-labelledby="members-heading">
      <h2 id="members-heading" className="text-lg font-semibold">Members</h2>
      {canManage && <InviteForm workspaceId={workspaceId} pending={invite.isPending} onSubmit={sendInvite} />}
      {canManage && <PendingInvitations invitations={invitations.data ?? []} onRevoke={(id) => revoke.mutate(id, { onError: toastError })} />}
      <ul aria-label="Members" className="divide-y rounded-lg border">
        {rows.map((m) => (
          <MemberRow
            key={m.user_id}
            member={m}
            // Record-aware: no controls the database would refuse (the last owner). Leaving (removing
            // yourself) is allowed by the policy but has no screen yet, so only managers see Remove.
            canChangeRole={WORKSPACE_ROLES.some((r) => r !== m.role && policies.member.changeRole(actor, record(m), r, ctx))}
            canRemove={canManage && policies.member.remove(actor, record(m), ctx)}
            onRoleChange={(newRole) => changeRole.mutate({ userId: m.user_id, role: newRole }, { onError: toastError })}
            onRemove={() => remove.mutate(m.user_id, { onError: toastError })}
          />
        ))}
      </ul>
    </section>
  );
}
