-- File storage done the safe way: one private bucket, paths that carry the authorization.
--
-- Object path: <workspace_id>/<note_id>/<attachment_id>-<safe name>
-- Storage policies decide access from the PATH and live membership, never from a row a user can
-- edit, so nobody can point a record at another workspace's file and get it signed or deleted.
-- Users never delete objects directly: deleting the row (or the note) queues the object, and the
-- attachments-cleanup edge function removes it with the service role.
-- See docs/decisions/0006-storage-paths.md.

-- Keep in step with ATTACHMENT_MAX_BYTES and ATTACHMENT_TYPES in _shared/domain/attachments.ts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'text/plain'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Permissions (seeded here; permissions.ts lists them too, and a test fails on drift).
insert into public.role_permissions (role, permission) values
  ('viewer', 'attachments.read'), ('editor', 'attachments.read'), ('owner', 'attachments.read'),
  ('editor', 'attachments.create'), ('owner', 'attachments.create'),
  ('editor', 'attachments.delete'), ('owner', 'attachments.delete');

-- So an attachment row can reference (note, workspace) together and never disagree with its note.
alter table public.notes add constraint notes_id_workspace_key unique (id, workspace_id);

create table public.note_attachments (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null,
  workspace_id uuid not null,
  object_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  content_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (note_id, workspace_id) references public.notes (id, workspace_id) on delete cascade,
  -- The path must live under this row's own workspace and note.
  check (object_path like workspace_id::text || '/' || note_id::text || '/%')
);
alter table public.note_attachments enable row level security;
create index note_attachments_note_idx on public.note_attachments (note_id, created_at);
create index note_attachments_workspace_idx on public.note_attachments (workspace_id);
create index note_attachments_created_by_idx on public.note_attachments (created_by);

create policy "attachments: read" on public.note_attachments for select to authenticated
  using ((select private.has_permission(workspace_id, 'attachments.read')));
create policy "attachments: create" on public.note_attachments for insert to authenticated
  with check ((select private.has_permission(workspace_id, 'attachments.create')) and created_by = (select auth.uid()));
create policy "attachments: delete" on public.note_attachments for delete to authenticated
  using ((select private.has_permission(workspace_id, 'attachments.delete')));

-- No UPDATE grant at all: a recorded file never moves.
grant select, insert (note_id, workspace_id, object_path, file_name, content_type, size_bytes), delete
  on public.note_attachments to authenticated;
grant all on public.note_attachments to service_role;

-- May the caller do `perm` on the storage object `object_name`? Parses the path defensively:
-- anything that is not <uuid>/<uuid>/<file> is refused.
create function private.can_access_attachment(object_name text, perm text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := string_to_array(object_name, '/');
  ws uuid;
  note uuid;
begin
  if array_length(parts, 1) <> 3 or parts[3] = '' then
    return false;
  end if;
  begin
    ws := parts[1]::uuid;
    note := parts[2]::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return exists (select 1 from public.notes n where n.id = note and n.workspace_id = ws)
     and private.has_permission(ws, perm);
end;
$$;
revoke all on function private.can_access_attachment(text, text) from public, anon, authenticated;
grant execute on function private.can_access_attachment(text, text) to authenticated;

-- Storage policies. SELECT covers download and signed URLs. INSERT covers upload. No UPDATE
-- (no overwrite / upsert) and no DELETE policy: deletion goes through the queue below.
create policy "attachments bucket: read" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (select private.can_access_attachment(name, 'attachments.read')));
create policy "attachments bucket: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (select private.can_access_attachment(name, 'attachments.create')));

-- Deletion queue -------------------------------------------------------------------------
create table public.storage_deletion_queue (
  id bigint generated always as identity primary key,
  bucket_id text not null,
  object_path text not null,
  queued_at timestamptz not null default now()
);
alter table public.storage_deletion_queue enable row level security;
grant all on public.storage_deletion_queue to service_role;

create function private.queue_attachment_deletion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.storage_deletion_queue (bucket_id, object_path) values ('attachments', old.object_path);
  return old;
end;
$$;
create trigger note_attachments_queue_deletion after delete on public.note_attachments
  for each row execute function private.queue_attachment_deletion();
