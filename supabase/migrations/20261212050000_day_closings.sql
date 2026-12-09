-- Closing the day: at the end of the day a person sorts what is still open on their My Day and
-- This evening (each card to Tomorrow, Someday or Let it go), says how the day felt and writes
-- one line. The closing is theirs alone: nobody else on their boards can read it. One closing per
-- person per day; opening the day again removes it, and the choices already applied stay.

create type public.day_feeling as enum ('calm', 'good', 'tired', 'meh', 'stressed');

create table public.day_closings (
  user_id uuid not null references auth.users (id) on delete cascade,
  closed_on date not null,
  feeling public.day_feeling,
  line text not null default '' check (char_length(line) <= 80),
  closed_at timestamptz not null default now(),
  primary key (user_id, closed_on)
);

alter table public.day_closings enable row level security;

create policy "people read their own day closings"
  on public.day_closings for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.day_closings from anon, authenticated;
grant select on public.day_closings to authenticated;
grant all on public.day_closings to service_role;

-- Closes `closing_day` for the signed-in person, all at once: every choice is applied and the
-- closing recorded, or nothing is. `choices` is a JSON list of { "card": uuid, "choice":
-- "tomorrow" | "someday" | "let_go" }, each one of the person's own picks for that day.
--   tomorrow: picks the card for the next day's My Day. When that would make four, the card stays
--             where it is and is returned, so the person can be told it did not fit.
--   someday:  moves the card to its board's Someday column and takes it off the day. The board
--             must have one by now (the page asks first and adds it).
--   let_go:   takes the card off the day only; it stays where it is on its board.
-- Returns the cards that did not fit tomorrow, in the order chosen.
create function public.close_day(
  closing_day date,
  choices jsonb default '[]',
  closing_feeling public.day_feeling default null,
  closing_line text default ''
)
returns table (did_not_fit uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  said text := btrim(coalesce(closing_line, ''));
  chosen record;
  tomorrow date := closing_day + 1;
  my_today date;
  sent_to uuid;
begin
  if char_length(said) > 80 then
    raise exception 'Keep the line to 80 characters.' using errcode = '22023';
  end if;

  -- The person's day, on the clock of their workspace (their earliest, as everywhere else). The
  -- day before is allowed too, so a page left open past midnight still closes its own day.
  select (now() at time zone w.time_zone)::date into my_today
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = me
  order by m.created_at, m.workspace_id
  limit 1;
  if my_today is null or closing_day not in (my_today, my_today - 1) then
    raise exception 'Only today can be closed.' using errcode = '22023';
  end if;

  -- The same per-person lock as picking, so the day can't change under the closing.
  perform pg_advisory_xact_lock(hashtextextended('my_day:' || me::text, 0));

  if exists (select 1 from public.day_closings d where d.user_id = me and d.closed_on = closing_day) then
    raise exception 'This day is already closed.' using errcode = '22023';
  end if;

  for chosen in
    select (c.value ->> 'card')::uuid as card, c.value ->> 'choice' as choice
    from jsonb_array_elements(coalesce(choices, '[]')) with ordinality as c (value, n)
    order by c.n
  loop
    if not exists (
      select 1 from public.my_day_picks p
      where p.user_id = me and p.picked_on = closing_day and p.card_id = chosen.card
    ) then
      raise exception 'Close the day sorts only your own picks for the day.' using errcode = '22023';
    end if;

    if chosen.choice = 'tomorrow' then
      if exists (
        select 1 from public.my_day_picks p
        where p.user_id = me and p.picked_on = tomorrow and p.card_id = chosen.card
      ) then
        continue;
      end if;
      if (
        select count(*) from public.my_day_picks p
        join public.cards k on k.id = p.card_id
        where p.user_id = me and p.picked_on = tomorrow and p.part = 'day' and k.archived_at is null
      ) >= 3 then
        did_not_fit := chosen.card;
        return next;
        continue;
      end if;
      perform public.pick_for_my_day(chosen.card, 'day', tomorrow);
      -- Picks made in one transaction share now(); the clock keeps them in the order chosen.
      update public.my_day_picks p
      set created_at = clock_timestamp()
      where p.user_id = me and p.picked_on = tomorrow and p.card_id = chosen.card;
    elsif chosen.choice = 'someday' then
      select s.someday_column into sent_to from public.send_to_someday(chosen.card) s;
      if sent_to is null then
        raise exception 'That board has no Someday column yet.' using errcode = '22023';
      end if;
      delete from public.my_day_picks p
      where p.user_id = me and p.picked_on = closing_day and p.card_id = chosen.card;
    elsif chosen.choice = 'let_go' then
      delete from public.my_day_picks p
      where p.user_id = me and p.picked_on = closing_day and p.card_id = chosen.card;
    else
      raise exception 'Choose Tomorrow, Someday or Let it go.' using errcode = '22023';
    end if;
  end loop;

  insert into public.day_closings (user_id, closed_on, feeling, line)
  values (me, closing_day, closing_feeling, said);
end;
$$;

revoke all on function public.close_day(date, jsonb, public.day_feeling, text) from public, anon;
grant execute on function public.close_day(date, jsonb, public.day_feeling, text) to authenticated;

-- Opens `closing_day` again for the signed-in person: the closing goes, and every choice it
-- applied stays applied.
create function public.reopen_day(closing_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  delete from public.day_closings d where d.user_id = me and d.closed_on = closing_day;
end;
$$;

revoke all on function public.reopen_day(date) from public, anon;
grant execute on function public.reopen_day(date) to authenticated;

-- The cards in `target_workspace` the signed-in person moved into a done column on `target_day`
-- (on the workspace's clock), each once, in the order they were first finished that day. Read
-- from card history as the person may (security invoker), leaving archived cards out.
create function public.my_done_cards(target_workspace uuid, target_day date)
returns table (id uuid, title text)
language sql
stable
security invoker
set search_path = ''
as $$
  select k.id, k.title
  from (
    select h.card_id, min(h.happened_at) as first_at
    from public.card_history h
    join public.board_columns c on c.id = h.to_column_id and c.type = 'done'
    join public.boards b on b.id = c.board_id
    join public.workspaces w on w.id = b.workspace_id
    where b.workspace_id = target_workspace
      and h.actor_id = (select auth.uid())
      and h.event in ('created', 'moved')
      and (h.happened_at at time zone w.time_zone)::date = target_day
    group by h.card_id
  ) finished
  join public.cards k on k.id = finished.card_id
  where k.archived_at is null
  order by finished.first_at, k.id;
$$;

revoke all on function public.my_done_cards(uuid, date) from public, anon;
grant execute on function public.my_done_cards(uuid, date) to authenticated;
