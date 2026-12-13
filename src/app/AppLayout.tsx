import { Link, Outlet } from "react-router";
import { useAppRoles, useSession, useSignOut } from "@/features/auth";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export function AppLayout() {
  const session = useSession();
  const roles = useAppRoles();
  const signOut = useSignOut();
  const email = session.status === "ready" ? session.session?.user.email : undefined;

  return (
    <div className="min-h-screen">
      <header className="border-b">
        <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="font-semibold">Starter App</Link>
          <span className="flex items-center gap-3 text-sm text-muted-foreground">
            {roles.data?.includes("admin") && <Badge>admin</Badge>}
            <Link to="/account" className="hover:underline">Account</Link>
            {email}
            <Button size="sm" variant="outline" onClick={() => signOut.mutate()}>Sign out</Button>
          </span>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-xs text-muted-foreground">
        <Link to="/privacy" className="hover:underline">Privacy</Link>
      </footer>
    </div>
  );
}
