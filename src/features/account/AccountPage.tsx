import { Link, useNavigate } from "react-router";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { DeleteAccountForm } from "./components/DeleteAccountForm";
import { useDeleteMyAccount, useExportMyData } from "./queries";

export function AccountPage() {
  const navigate = useNavigate();
  const exportData = useExportMyData();
  const remove = useDeleteMyAccount();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Account</h1>
      <Card>
        <CardHeader><CardTitle>Your data</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Download your profile, memberships, the notes you wrote and a list of your files as JSON.</p>
          <Button variant="outline" onClick={() => exportData.mutate()} disabled={exportData.isPending}>Download my data</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Delete account</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            This deletes your account, your memberships and any workspace only you belong to. Notes you wrote in shared
            workspaces stay there without your name. If you are the only owner of a shared workspace, make someone else an
            owner first. See <Link to="/privacy" className="underline">Privacy</Link>.
          </p>
          <DeleteAccountForm
            pending={remove.isPending}
            error={remove.error?.message}
            onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate("/sign-in", { replace: true }) })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
