import { Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router";
import { RequireAuth, SignInPage } from "@/features/auth";
import { PrivacyPage } from "@/features/legal";
import { WorkspacePage, WorkspacesPage } from "@/features/workspaces";
import { AppLayout } from "./AppLayout";
import { AcceptInvitePage, AccountPage } from "./lazyPages";
import { RouteError } from "./RouteError";


const page = (node: ReactNode) => <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>{node}</Suspense>;

export const router = createBrowserRouter([
  { path: "/sign-in", element: <SignInPage />, errorElement: <RouteError /> },
  { path: "/privacy", element: <PrivacyPage />, errorElement: <RouteError /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <WorkspacesPage /> },
      { path: "w/:workspaceId", element: <WorkspacePage /> },
      { path: "invite/:invitationId", element: page(<AcceptInvitePage />) },
      { path: "account", element: page(<AccountPage />) },
    ],
  },
  { path: "*", element: <p className="p-8">Not found</p> },
]);
