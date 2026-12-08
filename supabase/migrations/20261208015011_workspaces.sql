-- Workspaces and who belongs to them.
--
-- A workspace owns boards (later migrations). A person belongs to a workspace with a role:
-- admin (every board, members, invites) or member (the boards they are added to).
-- Row-level security is the single enforcer: a person reads only workspaces they belong to.
-- No table here is writable through the Data API; writes go through the functions below.

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.workspace_role as enum ('admin', 'member');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_id_idx on public.workspace_members (user_id);

-- True when the signed-in person belongs to the workspace. Security definer so policies on
-- workspace_members can use it without recursing into their own policy.
create function private.is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_workspace_member(uuid) from public;
grant execute on function private.is_workspace_member(uuid) to authenticated;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy "members read their workspaces"
  on public.workspaces for select
  to authenticated
  using ((select private.is_workspace_member(id)));

create policy "members read their workspace's memberships"
  on public.workspace_members for select
  to authenticated
  using ((select private.is_workspace_member(workspace_id)));

revoke all on public.workspaces, public.workspace_members from anon, authenticated;
grant select on public.workspaces, public.workspace_members to authenticated;
grant all on public.workspaces, public.workspace_members to service_role;

-- The signed-in person's workspaces with their role in each. Runs with the caller's rights,
-- so the tables' row-level security still applies.
create view public.my_workspaces
with (security_invoker = true)
as
  select w.id, w.name, m.role as my_role, w.created_at
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where m.user_id = (select auth.uid());

revoke all on public.my_workspaces from anon, authenticated;
grant select on public.my_workspaces to authenticated;
grant select on public.my_workspaces to service_role;

-- Returns the signed-in person's workspace, creating one with them as admin when they belong
-- to none (their first sign-in). Their earliest membership wins when they belong to several.
-- Serialised per person so two sign-ins at once still create a single workspace.
create function public.ensure_my_workspace()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  found_workspace uuid;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ensure_my_workspace:' || me::text, 0));

  select m.workspace_id into found_workspace
  from public.workspace_members m
  where m.user_id = me
  order by m.created_at, m.workspace_id
  limit 1;

  if found_workspace is not null then
    return found_workspace;
  end if;

  insert into public.workspaces (name, created_by)
  values ('My workspace', me)
  returning id into found_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (found_workspace, me, 'admin');

  return found_workspace;
end;
$$;

revoke all on function public.ensure_my_workspace() from public, anon;
grant execute on function public.ensure_my_workspace() to authenticated;
