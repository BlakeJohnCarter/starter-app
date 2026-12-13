import { readInviteToken } from "@domain/invitations.ts";
import { useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { useAcceptInvitation, useInvitation } from "./queries";

export function AcceptInvitePage() {
  const { invitationId = "" } = useParams();
  // The token travels in the URL fragment, so it never reaches a server or its logs.
  const token = readInviteToken(useLocation().hash);
  const navigate = useNavigate();
  const invitation = useInvitation(invitationId, token);
  const accept = useAcceptInvitation(invitationId, token);

  if (invitation.isLoading) return <p className="text-muted-foreground">Checking your invitation…</p>;
  if (!invitation.data) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader><CardTitle>This invitation is not valid</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          It may have expired, been used already, or been sent to a different email address than the one you are signed in with.
        </CardContent>
      </Card>
    );
  }

  const join = () =>
    accept.mutate(undefined, {
      onSuccess: (workspaceId) => navigate(`/w/${workspaceId}`, { replace: true }),
      onError: (e) => toast.error(e.message),
    });

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader><CardTitle>Join {invitation.data.workspace_name}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          You were invited as <strong>{invitation.data.role}</strong> ({invitation.data.email}).
        </p>
        <Button onClick={join} disabled={accept.isPending}>Join workspace</Button>
      </CardContent>
    </Card>
  );
}
