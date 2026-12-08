-- A workspace's time zone.
--
-- Every day shown on a card ("Done 3 Dec", and later "Overdue") is read in its workspace's time
-- zone, an IANA name such as Pacific/Auckland. A new workspace takes the zone of the browser its
-- person signed up from: the sign-in form sends it, and it is kept in their user metadata as
-- `time_zone`. Workspaces made before this, and anyone whose browser gave no usable zone, get UTC.

-- True when `name` is a time zone this database knows by name (IANA's list).
create function private.is_time_zone(name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names z where z.name = is_time_zone.name);
$$;

revoke all on function private.is_time_zone(text) from public;
grant usage on schema private to service_role;
grant execute on function private.is_time_zone(text) to authenticated, service_role;

alter table public.workspaces
  add column time_zone text not null default 'UTC'
  constraint workspaces_time_zone_check check (private.is_time_zone(time_zone));

create or replace view public.my_workspaces
with (security_invoker = true)
as
  select w.id, w.name, m.role as my_role, w.created_at, w.time_zone
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where m.user_id = (select auth.uid());

-- As before, and a workspace it creates takes the zone in the person's user metadata when that
-- is a real time zone.
create or replace function public.ensure_my_workspace()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  browser_time_zone text := (select auth.jwt()) -> 'user_metadata' ->> 'time_zone';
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

  insert into public.workspaces (name, created_by, time_zone)
  values (
    'My workspace',
    me,
    case when private.is_time_zone(browser_time_zone) then browser_time_zone else 'UTC' end
  )
  returning id into found_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (found_workspace, me, 'admin');

  return found_workspace;
end;
$$;
