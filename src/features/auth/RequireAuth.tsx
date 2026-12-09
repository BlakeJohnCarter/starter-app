import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useSession } from "./session";

/** Route guard. UX only: the database refuses signed-out requests regardless. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const state = useSession();
  if (state.status === "loading") return <p className="p-8 text-muted-foreground">Loading…</p>;
  if (!state.session) return <Navigate to="/sign-in" replace />;
  return <>{children}</>;
}
