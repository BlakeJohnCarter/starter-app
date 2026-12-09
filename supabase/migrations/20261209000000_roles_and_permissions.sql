-- Roles and the permission matrix.
--
-- Two kinds of role (see docs/decisions/0002-roles-live-lookup.md):
--   * app roles      (public.user_roles)        app-wide, e.g. admin. Rare.
--   * workspace roles (public.workspace_members) per workspace: viewer < editor < owner.
-- What each workspace role may do lives in public.role_permissions, seeded below from
-- supabase/functions/_shared/domain/permissions.ts. A test fails if the two drift.
--
-- Roles are read LIVE in policies (no JWT custom claim): revoking a role takes effect on the
-- next request, not when the user's access token expires.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Explicit grants only (auto_expose_new_tables = false). anon gets nothing anywhere.
create type public.app_role as enum ('admin');
create type public.workspace_role as enum ('viewer', 'editor', 'owner');

-- Profiles: the app's view of a user. Never read auth.users from app code.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
alter table public.user_roles enable row level security;

create table public.role_permissions (
  role public.workspace_role not null,
  permission text not null,
  primary key (role, permission)
);
alter table public.role_permissions enable row level security;

-- BEGIN role_permissions seed (generated shape; keep in step with permissions.ts)
insert into public.role_permissions (role, permission) values
  ('viewer', 'workspace.read'), ('editor', 'workspace.read'), ('owner', 'workspace.read'),
  ('owner', 'workspace.update'),
  ('owner', 'workspace.delete'),
  ('viewer', 'members.read'), ('editor', 'members.read'), ('owner', 'members.read'),
  ('owner', 'members.manage'),
  ('viewer', 'notes.read'), ('editor', 'notes.read'), ('owner', 'notes.read'),
  ('editor', 'notes.create'), ('owner', 'notes.create'),
  ('editor', 'notes.update'), ('owner', 'notes.update'),
  ('editor', 'notes.delete'), ('owner', 'notes.delete');
-- END role_permissions seed

-- Helpers live in the private schema: PostgREST does not expose it, so they cannot be called
-- over the API, only from policies. SECURITY DEFINER so a policy on table A can read table B
-- without B's RLS recursing; search_path pinned to '' so every name is schema-qualified.

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function private.is_admin() from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;

-- Policies for the role tables. No INSERT/UPDATE/DELETE policies: roles change only through
-- SQL run by an operator (or the service role), never from the browser.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles: admin reads all" on public.profiles
  for select to authenticated using ((select private.is_admin()));

create policy "user_roles: read own" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

create policy "role_permissions: readable by signed-in users" on public.role_permissions
  for select to authenticated using (true); -- security-allow: policy-using-true the matrix is not secret; the UI may read it

-- Keep profiles in step with auth.users.
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''));
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

grant select, update (display_name) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.role_permissions to authenticated;
grant all on public.profiles, public.user_roles, public.role_permissions to service_role;
