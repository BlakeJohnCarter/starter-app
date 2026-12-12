import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useSession } from "./session";

/** Route guard. UX only: the database refuses signed-out requests regardless. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const state = useSession();
  const location = useLocation();
  if (state.status === "loading") return <p className="p-8 text-muted-foreground">Loading…</p>;
  // Remember where they were going (an invite link, say) and return there after sign-in.
  if (!state.session) return <Navigate to="/sign-in" replace state={{ from: location }} />;
  return <>{children}</>;
}
