-- A person's own settings, starting with the nudge to close the day: the time Home shows it, on
-- the workspace's clock, or null for no nudge. Someone with no row yet gets the defaults (9:30 pm).
-- The row is its owner's alone, and it changes only through set_nudge_time.

create table public.person_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nudge_at time default '21:30'
    check (nudge_at in ('20:30', '21:00', '21:30', '22:00')),
  updated_at timestamptz not null default now()
);

alter table public.person_settings enable row level security;

create policy "people read their own settings"
  on public.person_settings for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.person_settings from anon, authenticated;
grant select on public.person_settings to authenticated;
grant all on public.person_settings to service_role;

-- Sets the signed-in person's nudge time: 20:30, 21:00, 21:30 or 22:00, or null for no nudge.
create function public.set_nudge_time(nudge time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  if nudge is not null and nudge not in ('20:30', '21:00', '21:30', '22:00') then
    raise exception 'Pick 8:30, 9:00, 9:30 or 10:00 pm, or no nudge.' using errcode = '22023';
  end if;

  insert into public.person_settings (user_id, nudge_at)
  values (me, nudge)
  on conflict (user_id) do update set nudge_at = excluded.nudge_at, updated_at = now();
end;
$$;

revoke all on function public.set_nudge_time(time) from public, anon;
grant execute on function public.set_nudge_time(time) to authenticated;
