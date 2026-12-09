-- The example resource: workspaces, their members, and notes.
-- Every policy names its role, calls private.has_permission(), and wraps auth.uid() in a select.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
alter table public.workspaces enable row level security;

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.workspace_role not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
alter table public.workspace_members enable row level security;
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.notes enable row level security;
create index notes_workspace_idx on public.notes (workspace_id, updated_at desc);

-- Does the caller hold `perm` in workspace `ws`? Reads membership LIVE (see ADR 0002).
create function private.has_permission(ws uuid, perm text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    join public.role_permissions rp on rp.role = m.role
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and rp.permission = perm
  );
$$;
revoke all on function private.has_permission(uuid, text) from public, anon, authenticated;
grant execute on function private.has_permission(uuid, text) to authenticated;

-- Admin read-only access, mirrored from ADMIN_PERMISSIONS in permissions.ts.
create function private.admin_can(perm text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select perm in ('workspace.read', 'members.read', 'notes.read') and private.is_admin();
$$;
revoke all on function private.admin_can(text) from public, anon, authenticated;
grant execute on function private.admin_can(text) to authenticated;

-- Co-members may see each other's profile (name, email) and nobody else's.
create function private.shares_workspace(other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = other
  );
$$;
revoke all on function private.shares_workspace(uuid) from public, anon, authenticated;
grant execute on function private.shares_workspace(uuid) to authenticated;

create policy "profiles: read co-members" on public.profiles for select to authenticated
  using ((select private.shares_workspace(id)));

-- workspaces ------------------------------------------------------------------------------
create policy "workspaces: read" on public.workspaces for select to authenticated
  using ((select private.has_permission(id, 'workspace.read')) or (select private.admin_can('workspace.read')));
create policy "workspaces: update" on public.workspaces for update to authenticated
  using ((select private.has_permission(id, 'workspace.update')))
  with check ((select private.has_permission(id, 'workspace.update')));
create policy "workspaces: delete" on public.workspaces for delete to authenticated
  using ((select private.has_permission(id, 'workspace.delete')));
-- No INSERT policy: a workspace and its first owner must be written together -> create_workspace().

-- workspace_members -----------------------------------------------------------------------
create policy "members: read" on public.workspace_members for select to authenticated
  using ((select private.has_permission(workspace_id, 'members.read')) or (select private.admin_can('members.read')));
create policy "members: insert" on public.workspace_members for insert to authenticated
  with check ((select private.has_permission(workspace_id, 'members.manage')));
create policy "members: update" on public.workspace_members for update to authenticated
  using ((select private.has_permission(workspace_id, 'members.manage')))
  with check ((select private.has_permission(workspace_id, 'members.manage')));
create policy "members: delete" on public.workspace_members for delete to authenticated
  using ((select private.has_permission(workspace_id, 'members.manage')) or user_id = (select auth.uid()));

-- A workspace must always keep one owner (covers demote, remove and leave).
create function private.keep_one_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare ws uuid := old.workspace_id;
begin
  if old.role = 'owner'
     and not exists (select 1 from public.workspace_members
                     where workspace_id = ws and role = 'owner'
                       and not (user_id = old.user_id))
     and exists (select 1 from public.workspaces where id = ws)
     and (tg_op = 'DELETE' or new.role <> 'owner') then
    raise exception 'A workspace needs at least one owner' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger workspace_members_keep_one_owner
  before update or delete on public.workspace_members
  for each row execute function private.keep_one_owner();

-- notes -----------------------------------------------------------------------------------
create policy "notes: read" on public.notes for select to authenticated
  using ((select private.has_permission(workspace_id, 'notes.read')) or (select private.admin_can('notes.read')));
create policy "notes: create" on public.notes for insert to authenticated
  with check ((select private.has_permission(workspace_id, 'notes.create')) and created_by = (select auth.uid()));
create policy "notes: update" on public.notes for update to authenticated
  using ((select private.has_permission(workspace_id, 'notes.update')))
  with check ((select private.has_permission(workspace_id, 'notes.update')));
create policy "notes: delete" on public.notes for delete to authenticated
  using ((select private.has_permission(workspace_id, 'notes.delete')));

-- Stop a note being moved between workspaces or re-attributed.
create function private.notes_guard_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.workspace_id <> old.workspace_id or new.created_by <> old.created_by then
    raise exception 'workspace_id and created_by cannot change' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger notes_guard_update before update on public.notes
  for each row execute function private.notes_guard_update();

-- Reads: a security_invoker view, so RLS of the caller applies. -----------------------------
create view public.my_workspaces
with (security_invoker = true) as
select w.id, w.name, w.created_at, m.role,
       (select count(*) from public.notes n where n.workspace_id = w.id) as note_count
from public.workspaces w
join public.workspace_members m on m.workspace_id = w.id and m.user_id = (select auth.uid());
grant select on public.my_workspaces to authenticated;

-- Multi-table write: workspace + its first owner, together. -------------------------------
create function public.create_workspace(name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  ws uuid;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.workspaces (name, created_by) values (create_workspace.name, uid) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, uid, 'owner');
  return ws;
end;
$$;
revoke all on function public.create_workspace(text) from public, anon, authenticated;
grant execute on function public.create_workspace(text) to authenticated;

-- Ask "may I do <perm> in <ws>?" over the API. Answers only about the caller, so it leaks
-- nothing; edge functions and the MCP server use it before acting with elevated keys.
create function public.authorize(workspace_id uuid, permission text)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select private.has_permission(authorize.workspace_id, authorize.permission);
$$;
revoke all on function public.authorize(uuid, text) from public, anon, authenticated;
grant execute on function public.authorize(uuid, text) to authenticated;

grant select, update (name), delete on public.workspaces to authenticated;
grant select, insert, update (role), delete on public.workspace_members to authenticated;
grant select, insert, update (title, body), delete on public.notes to authenticated;
grant all on public.workspaces, public.workspace_members, public.notes to service_role;
grant select on public.my_workspaces to service_role;
