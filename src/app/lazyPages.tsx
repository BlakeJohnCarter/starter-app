import { lazy } from "react";

// Rarely visited pages, split out of the first download.
export const AcceptInvitePage = lazy(() => import("@/features/invitations").then((m) => ({ default: m.AcceptInvitePage })));
export const AccountPage = lazy(() => import("@/features/account").then((m) => ({ default: m.AccountPage })));
