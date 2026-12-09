-- Fixes from the review of the Personal space batch: Close the day moves a Someday card only when
-- the day closes and closes today only, the sun on a Someday sticker picks and moves a card in one
-- go, My Day's room per part and the nudge times each live in one place, and two private
-- functions are tidied.

-- My Day's room ----------------------------------------------------------------------------------

-- How many picks a part of the day holds: My Day three, This evening two.
create function private.my_day_room(which_part public.my_day_part)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case which_part when 'day' then 3 else 2 end;
$$;

revoke all on function private.my_day_room(public.my_day_part) from public;

-- Whether `person`'s `which_part` of `on_day` has no room left. Archived cards take no room.
create function private.my_day_is_full(person uuid, on_day date, which_part public.my_day_part)
returns boolean
language sql
stable
set search_path = ''
as $$
  select count(*) >= private.my_day_room(which_part)
  from public.my_day_picks p
  join public.cards k on k.id = p.card_id
  where p.user_id = person and p.picked_on = on_day and p.part = which_part and k.archived_at is null;
$$;

revoke all on function private.my_day_is_full(uuid, date, public.my_day_part) from public;

-- As before, with the room read from my_day_is_full.
create or replace function public.pick_for_my_day(
  target_card uuid,
  pick_part public.my_day_part default 'day',
  pick_day date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  card_board uuid := private.editable_card_board(target_card);
  today date := private.board_today(card_board);
  wanted public.my_day_part := coalesce(pick_part, 'day');
  target_day date := coalesce(pick_day, today);
  held public.my_day_part;
begin
  if target_day not in (today, today + 1) then
    raise exception 'My Day can be planned for today or tomorrow.' using errcode = '22023';
  end if;

  -- One pick at a time per person, so two quick picks can't both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('my_day:' || me::text, 0));

  select p.part into held
  from public.my_day_picks p
  where p.user_id = me and p.picked_on = target_day and p.card_id = target_card;
  if held = wanted then
    return;
  end if;

  if private.my_day_is_full(me, target_day, wanted) then
    if wanted = 'day' then
      raise exception 'My Day holds three. Take one off to add another.' using errcode = '22023';
    end if;
    raise exception 'Two is plenty. Evenings are for resting.' using errcode = '22023';
  end if;

  if held is null then
    insert into public.my_day_picks (user_id, card_id, picked_on, part)
    values (me, target_card, target_day, wanted);
  else
    -- A moved card goes to the end of its new part, as if just picked there.
    update public.my_day_picks p
    set part = wanted, created_at = now()
    where p.user_id = me and p.picked_on = target_day and p.card_id = target_card;
  end if;
end;
$$;

-- Close the day ----------------------------------------------------------------------------------

-- As before, with two changes: only today closes (a page left open past midnight is refused and
-- shows the new day), and tomorrow's room is read from my_day_is_full.
create or replace function public.close_day(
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

  -- The person's day, on the clock of their workspace (their earliest, as everywhere else).
  select (now() at time zone w.time_zone)::date into my_today
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = me
  order by m.created_at, m.workspace_id
  limit 1;
  if my_today is null or closing_day <> my_today then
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
      if private.my_day_is_full(me, tomorrow, 'day') then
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

-- Choosing Someday while closing, for a card whose board has no set-aside column: the board gets
-- an empty set-aside column named Someday at its right end (through add_column, so its checks
-- hold), and the card stays put until the day closes. A board that has a set-aside column by now
-- keeps it; `added` says whether a column was added, so only a new one is offered for Undo.
create function public.add_empty_someday_column(target_card uuid)
returns table (someday_column uuid, added boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  there uuid := private.someday_column(card_board);
begin
  if there is not null then
    return query select there, false;
    return;
  end if;
  return query select public.add_column(card_board, 'Someday', 'set_aside'), true;
end;
$$;

revoke all on function public.add_empty_someday_column(uuid) from public, anon;
grant execute on function public.add_empty_someday_column(uuid) to authenticated;

-- Undo for add_empty_someday_column: removes `target_column`, a set-aside column on the board of
-- `target_card`, while no card is in it.
create function public.remove_empty_someday_column(target_card uuid, target_column uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
begin
  if not exists (
    select 1 from public.board_columns c
    where c.id = target_column and c.board_id = card_board and c.type = 'set_aside'
  ) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.cards k where k.column_id = target_column) then
    raise exception 'A card is in the Someday column now, so it stays.' using errcode = '55000';
  end if;
  perform public.remove_column(target_column);
end;
$$;

revoke all on function public.remove_empty_someday_column(uuid, uuid) from public, anon;
grant execute on function public.remove_empty_someday_column(uuid, uuid) to authenticated;

-- The sun on a Someday sticker ------------------------------------------------------------------

-- Puts `target_card` in today's My Day and moves it to the foot of its board's first to-do column
-- (its leftmost column when it has none), both or neither: a full My Day refuses before anything
-- changes.
create function public.bring_to_today(target_card uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  there uuid;
begin
  perform public.pick_for_my_day(target_card);
  select c.id into there
  from public.board_columns c
  where c.board_id = card_board
  order by (c.type = 'todo') desc, c.position, c.id
  limit 1;
  perform public.move_card(target_card, there);
end;
$$;

revoke all on function public.bring_to_today(uuid) from public, anon;
grant execute on function public.bring_to_today(uuid) to authenticated;

-- The nudge times --------------------------------------------------------------------------------

-- The four times are listed once, in the column's check; set_nudge_time turns its refusal into
-- words for the person.
create or replace function public.set_nudge_time(nudge time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  insert into public.person_settings (user_id, nudge_at)
  values (me, nudge)
  on conflict (user_id) do update set nudge_at = excluded.nudge_at, updated_at = now();
exception
  when check_violation then
    raise exception 'Pick 8:30, 9:00, 9:30 or 10:00 pm, or no nudge.' using errcode = '22023';
end;
$$;

-- Private functions ------------------------------------------------------------------------------

-- It only reads, and only security definer functions call it, so it needs no rights of its own.
alter function private.someday_column(uuid) security invoker;

-- Like every other private function, callable by no one by default.
revoke all on function private.next_repeat(public.card_repeat, date, integer) from public;

-- The rest that still had the default grant: only functions and triggers call them.
revoke all on function
  private.position_after(text),
  private.position_before(text),
  private.position_between(text, text),
  private.stamp_card_finished_time(),
  private.write_card_history(),
  private.plan_card_return()
from public;
