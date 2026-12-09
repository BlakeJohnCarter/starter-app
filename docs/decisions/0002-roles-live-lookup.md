# 0002 — Roles are read live from tables, not from JWT custom claims

**Status:** accepted

Supabase's RBAC guide puts the role into the access token with a Custom Access Token Hook and reads it
with `auth.jwt()`. That is fast, but a removed role keeps working until the token expires (up to an hour),
and per-workspace roles do not fit in a token well.

Here roles live in `user_roles` (app-wide) and `workspace_members` (per workspace) and policies call
`private.has_permission()` / `private.is_admin()`, `SECURITY DEFINER` helpers in a non-exposed schema.
Calls are wrapped in `(select …)` and the membership table is indexed, so the cost is one indexed lookup
per statement.

**Revisit** if profiling shows the lookup matters; then add the hook for the app-wide `admin` role only.

References: Supabase docs "Custom Claims & Role-based Access Control (RBAC)" and "RLS Performance and Best Practices".
