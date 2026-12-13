-- Account lifecycle: a user can download their data and delete their account.
--
-- Before: workspaces.created_by and notes.created_by referenced auth.users with no ON DELETE, so
-- deleting any user who had ever written a note failed. Now content stays with the workspace it
-- belongs to (other people rely on it) and loses its author link. See docs/privacy.md.

alter table public.workspaces alter column created_by drop not null;
alter table public.workspaces drop constraint workspaces_created_by_fkey,
  add constraint workspaces_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

alter table public.notes alter column created_by drop not null;
alter table public.notes drop constraint notes_created_by_fkey,
  add constraint notes_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

-- FK columns used by ON DELETE need an index or the delete scans the table.
create index workspaces_created_by_idx on public.workspaces (created_by);
create index notes_created_by_idx on public.notes (created_by);

-- One account per email, compared case-insensitively (invitations match on lower(email)).
create unique index profiles_email_lower_key on public.profiles (lower(email)) where email <> '';

-- notes_guard_update compared created_by with <>, which is NULL (not true) once the author is
-- gone. IS DISTINCT FROM keeps the guard working; the ON DELETE SET NULL action itself runs as
-- the owner of the FK and must be allowed, so a change to NULL is accepted.
create or replace function private.notes_guard_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id
     or (new.created_by is distinct from old.created_by and new.created_by is not null) then
    raise exception 'workspace_id and created_by cannot change' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Everything the app holds about the caller, as one JSON document (NZ Privacy Act, IPP 6).
create function public.export_my_data()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'app_roles', coalesce((select jsonb_agg(r.role) from public.user_roles r where r.user_id = uid), '[]'::jsonb),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('workspace_id', m.workspace_id, 'workspace_name', w.name, 'role', m.role, 'joined_at', m.created_at))
      from public.workspace_members m join public.workspaces w on w.id = m.workspace_id
      where m.user_id = uid), '[]'::jsonb),
    -- Only workspaces the caller can still read: content written before a removal belongs to the workspace.
    'notes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notes n
      where n.created_by = uid and private.has_permission(n.workspace_id, 'notes.read')), '[]'::jsonb),
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'note_id', a.note_id, 'file_name', a.file_name, 'size_bytes', a.size_bytes, 'created_at', a.created_at))
      from public.note_attachments a
      where a.created_by = uid and private.has_permission(a.workspace_id, 'attachments.read')), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon, authenticated;
grant execute on function public.export_my_data() to authenticated;

-- Delete the caller's account. Refused while they are the only owner of a workspace other people
-- still use (they must hand it over first). Their solo workspaces go with them.
create function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.workspace_members mine
    where mine.user_id = uid and mine.role = 'owner'
      and not exists (select 1 from public.workspace_members o
                      where o.workspace_id = mine.workspace_id and o.role = 'owner' and o.user_id <> uid)
      and exists (select 1 from public.workspace_members m
                  where m.workspace_id = mine.workspace_id and m.user_id <> uid)
  ) then
    raise exception 'Transfer ownership of your shared workspaces before deleting your account' using errcode = 'P0001';
  end if;

  delete from public.workspaces w
  where exists (select 1 from public.workspace_members m where m.workspace_id = w.id and m.user_id = uid and m.role = 'owner')
    and not exists (select 1 from public.workspace_members m where m.workspace_id = w.id and m.user_id <> uid);

  -- Cascades: profiles, user_roles, workspace_members. Sets NULL: created_by everywhere.
  -- Files attached to deleted notes are queued for removal by the cascade on note_attachments.
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
