import { createBrowserRouter } from "react-router";
import { RequireAuth, SignInPage } from "@/features/auth";
import { WorkspacePage, WorkspacesPage } from "@/features/workspaces";
import { AppLayout } from "./AppLayout";

export const router = createBrowserRouter([
  { path: "/sign-in", element: <SignInPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <WorkspacesPage /> },
      { path: "w/:workspaceId", element: <WorkspacePage /> },
    ],
  },
  { path: "*", element: <p className="p-8">Not found</p> },
]);
