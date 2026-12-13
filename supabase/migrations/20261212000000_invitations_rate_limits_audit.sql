-- Consent-based invitations, a rate-limit counter, and an audit log.
--
-- Before: an owner could INSERT any user_id into workspace_members, and invite-member found the
-- account with ILIKE, so `_` and `%` in an email matched other people's accounts. Membership now
-- needs the invitee's consent: an owner creates an invitation; only someone signed in with that
-- exact email AND holding the emailed token can turn it into a membership (accept_invitation).
-- See docs/decisions/0005-consent-based-invitations.md.

create extension if not exists pgcrypto with schema extensions;

-- invitations -----------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 3 and 320),
  role public.workspace_role not null check (role in ('viewer', 'editor')),
  -- sha256 hex of the token. The token itself exists only in the email link.
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
alter table public.invitations enable row level security;
create unique index invitations_one_pending_per_email
  on public.invitations (workspace_id, email) where accepted_at is null;
create index invitations_invited_by_idx on public.invitations (invited_by);

create policy "invitations: read" on public.invitations for select to authenticated
  using ((select private.has_permission(workspace_id, 'members.manage')));
-- No insert policy or grant: invitations are created only through create_invitation() (below), which
-- applies the rate limit and replaces a pending invite in one statement.
create policy "invitations: revoke" on public.invitations for delete to authenticated
  using ((select private.has_permission(workspace_id, 'members.manage')));

-- token_hash is write-only from the API: no column grant to read it, not even for owners.
grant select (id, workspace_id, email, role, invited_by, created_at, expires_at, accepted_at),
      delete
  on public.invitations to authenticated;
grant all on public.invitations to service_role;

-- Members join only through accept_invitation() (or create_workspace() for the first owner).
drop policy "members: insert" on public.workspace_members;
revoke insert on public.workspace_members from authenticated;

create function private.invitation_matches(invitation_id uuid, token text)
returns public.invitations
language sql stable security definer set search_path = ''
as $$
  select i.*
  from public.invitations i
  where i.id = invitation_matches.invitation_id
    and i.accepted_at is null
    and i.expires_at > now()
    and i.token_hash = encode(extensions.digest(invitation_matches.token, 'sha256'), 'hex')
    and i.email = lower(coalesce((select auth.jwt()) ->> 'email', ''));
$$;
revoke all on function private.invitation_matches(uuid, text) from public, anon, authenticated;
grant execute on function private.invitation_matches(uuid, text) to authenticated;

-- What the accept page shows before the invitee clicks Join. Empty unless token AND email match.
create function public.get_invitation(invitation_id uuid, token text)
returns table (workspace_name text, role public.workspace_role, email text, expires_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select w.name, i.role, i.email, i.expires_at
  from private.invitation_matches(get_invitation.invitation_id, get_invitation.token) i
  join public.workspaces w on w.id = i.workspace_id
  where i.id is not null;
$$;
revoke all on function public.get_invitation(uuid, text) from public, anon, authenticated;
grant execute on function public.get_invitation(uuid, text) to authenticated;

-- Turn an invitation into a membership. Single use; returns the workspace id.
create function public.accept_invitation(invitation_id uuid, token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.invitations;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into inv from private.invitation_matches(accept_invitation.invitation_id, accept_invitation.token);
  if inv.id is null then
    -- One message for every failure, so it reveals nothing about which check failed.
    raise exception 'This invitation is not valid' using errcode = '42501';
  end if;
  update public.invitations set accepted_at = now() where id = inv.id and accepted_at is null;
  if not found then
    raise exception 'This invitation is not valid' using errcode = '42501';
  end if;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (inv.workspace_id, uid, inv.role)
  on conflict (workspace_id, user_id) do nothing;
  return inv.workspace_id;
end;
$$;
revoke all on function public.accept_invitation(uuid, text) from public, anon, authenticated;
grant execute on function public.accept_invitation(uuid, text) to authenticated;

-- rate limits -----------------------------------------------------------------------------
-- Fixed-window counter per (bucket, caller). Edge functions and the MCP server call it before
-- doing work. Not readable over the API.
-- Limits live here, server-side. Callers name a bucket and nothing else, so nobody can pick a tiny
-- window to reset their own counter, raise their limit, or invent buckets to grow the table.
create table public.rate_limit_buckets (
  bucket text primary key check (char_length(bucket) between 1 and 100),
  max_hits integer not null check (max_hits > 0),
  window_seconds integer not null check (window_seconds > 0)
);
alter table public.rate_limit_buckets enable row level security;
grant all on public.rate_limit_buckets to service_role;
insert into public.rate_limit_buckets (bucket, max_hits, window_seconds) values
  ('invitations', 20, 3600),  -- invites one owner may send per hour
  ('mcp', 120, 60);           -- an agent in a loop should hit this, not the database

create table public.rate_limits (
  bucket text not null references public.rate_limit_buckets (bucket) on delete cascade,
  user_id uuid not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, user_id, window_start)
);
alter table public.rate_limits enable row level security;
grant all on public.rate_limits to service_role;

create function public.consume_rate_limit(bucket text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
-- The parameter is named bucket (callers pass it by name); in ON CONFLICT that name must mean the column.
#variable_conflict use_column
declare
  uid uuid := (select auth.uid());
  cfg public.rate_limit_buckets;
  win timestamptz;
  used integer;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into cfg from public.rate_limit_buckets b where b.bucket = consume_rate_limit.bucket;
  if not found then
    raise exception 'Unknown rate limit bucket' using errcode = '22023';
  end if;
  win := to_timestamp(floor(extract(epoch from now()) / cfg.window_seconds) * cfg.window_seconds);
  insert into public.rate_limits as r (bucket, user_id, window_start, hits)
  values (cfg.bucket, uid, win, 1)
  on conflict (bucket, user_id, window_start) do update set hits = r.hits + 1
  returning r.hits into used;
  -- Expired windows are dead weight. The window is the bucket's own, so this can never trim a live row.
  delete from public.rate_limits
  where rate_limits.user_id = uid and rate_limits.bucket = cfg.bucket and window_start < win;
  return used <= cfg.max_hits;
end;
$$;
revoke all on function public.consume_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text) to authenticated;

-- Create (or replace) the pending invitation for an email. One call, one transaction: the old invite
-- cannot be lost if the new one fails. Owners only, and rate limited (HTTP 429 through PostgREST).
-- The token itself never reaches the database; callers pass its sha256 hex.
create function public.create_invitation(workspace_id uuid, email text, role public.workspace_role, token_hash text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not private.has_permission(create_invitation.workspace_id, 'members.manage') then
    raise exception 'You cannot manage members of this workspace' using errcode = '42501';
  end if;
  if not public.consume_rate_limit('invitations') then
    raise exception 'Too many invitations. Try again later.' using errcode = 'PT429';
  end if;
  delete from public.invitations i
  where i.workspace_id = create_invitation.workspace_id and i.email = lower(create_invitation.email) and i.accepted_at is null;
  insert into public.invitations (workspace_id, email, role, token_hash, invited_by)
  values (create_invitation.workspace_id, lower(create_invitation.email), create_invitation.role, create_invitation.token_hash, (select auth.uid()))
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_invitation(uuid, text, public.workspace_role, text) from public, anon, authenticated;
grant execute on function public.create_invitation(uuid, text, public.workspace_role, text) to authenticated;

-- audit log -------------------------------------------------------------------------------
-- Who changed membership or invitations, and when. Service role only: read it from SQL or a
-- support tool, never from the browser. Retention: see docs/privacy.md (12 months).
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  table_name text not null,
  action text not null,
  workspace_id uuid,
  old_row jsonb,
  new_row jsonb
);
alter table public.audit_log enable row level security;
create index audit_log_workspace_idx on public.audit_log (workspace_id, at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);
grant all on public.audit_log to service_role;

create function private.write_audit_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  -- No secrets and no invitee emails: the log keeps ids only (docs/privacy.md).
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'token_hash' - 'email' end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'token_hash' - 'email' end;
begin
  insert into public.audit_log (actor_id, table_name, action, workspace_id, old_row, new_row)
  values ((select auth.uid()), tg_table_name, tg_op, coalesce(n ->> 'workspace_id', o ->> 'workspace_id')::uuid, o, n);
  return null;
end;
$$;
create trigger workspace_members_audit after insert or update or delete on public.workspace_members
  for each row execute function private.write_audit_log();
create trigger invitations_audit after insert or update or delete on public.invitations
  for each row execute function private.write_audit_log();
