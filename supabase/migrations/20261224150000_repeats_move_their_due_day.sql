-- A repeating card with a due day gets its next one when it comes back. It used to come back still
-- due on the day it had just been done for, and so late from the start.
--
-- Nothing about the cards already on boards changes until they next come back.

-- The day a card due on `due` is due next, when it is back on `back`: the rule's next day after
-- `due` that isn't before `back`. A weekly card keeps its weekday, however late it was done. A card
-- with no due day stays without one (said first, since greatest() passes over a null).
create function private.next_due(rule public.card_repeat, due date, back date, days integer default null)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when due is null then null
    when rule::text = 'daily' then greatest(due + 1, back)
    when rule::text = 'weekly' then due + 7 * greatest(1, ceil((back - due) / 7.0)::integer)
    when rule::text = 'after' then greatest(due + days, back)
    -- Weekdays: a day at the weekend goes to Monday (isodow 6 → +2, 7 → +1).
    else greatest(due + 1, back)
      + case extract(isodow from greatest(due + 1, back))::integer when 6 then 2 when 7 then 1 else 0 end
  end;
$$;

revoke all on function private.next_due(public.card_repeat, date, date, integer) from public;

-- As before, and a weekly card with a due day is back by its next one: done on Monday for last
-- Friday, it is back this Friday and not the Monday after.
create or replace function private.plan_card_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  arriving public.column_type;
  leaving public.column_type;
  finished_on date := private.board_today(new.board_id);
begin
  select c.type into arriving from public.board_columns c where c.id = new.column_id;
  if new.repeats is null or arriving <> 'done' then
    new.comes_back_on := null;
    new.comes_back_to := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    select c.type into leaving from public.board_columns c where c.id = old.column_id;
    if leaving = 'done' and old.comes_back_on is not null
      and old.repeats is not distinct from new.repeats
      and old.repeat_days is not distinct from new.repeat_days then
      return new;
    end if;
    if leaving <> 'done' then
      new.comes_back_to := old.column_id;
    elsif new.repeats::text = 'after' and old.finished_at is not null then
      select (old.finished_at at time zone w.time_zone)::date into finished_on
      from public.boards b
      join public.workspaces w on w.id = b.workspace_id
      where b.id = new.board_id;
    end if;
  end if;
  new.comes_back_on := private.next_repeat(new.repeats, finished_on, new.repeat_days);
  if new.repeats::text = 'weekly' and new.due_on is not null then
    new.comes_back_on := least(new.comes_back_on, private.next_due(new.repeats, new.due_on, finished_on + 1));
  end if;
  return new;
end;
$$;

-- As before, and its history says it came back. The card's due day moves on, its start day with it. The first day it was ever due
-- starts afresh too: how far a day was pushed is about this round, not the last one.
create or replace function public.bring_back_repeating_cards(target_workspace uuid, target_board uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  one record;
  goes_to uuid;
  spot text;
  due date;
  brought integer := 0;
begin
  perform private.require_sign_in();
  perform set_config('commonboard.card_event', 'came_back', true);
  for one in
    select k.id, k.board_id, k.comes_back_to, k.repeats, k.repeat_days, k.due_on
    from public.cards k
    join public.boards b on b.id = k.board_id
    where b.workspace_id = target_workspace
      and (target_board is null or k.board_id = target_board)
      and k.comes_back_on is not null
      and k.archived_at is null
      and k.comes_back_on <= private.board_today(k.board_id)
      and private.can_edit_board(k.board_id)
    order by k.board_id, k.position
    for update of k skip locked
  loop
    goes_to := one.comes_back_to;
    if goes_to is null then
      select c.id into goes_to
      from public.board_columns c
      where c.board_id = one.board_id
      order by (c.type = 'todo') desc, c.position
      limit 1;
    end if;
    due := private.next_due(one.repeats, one.due_on, private.board_today(one.board_id), one.repeat_days);
    select max(k.position) into spot from public.cards k where k.column_id = goes_to;
    update public.cards
    set column_id = goes_to,
        position = private.position_between(spot, null),
        due_on = due,
        first_due_on = coalesce(due, first_due_on),
        start_on = start_on + coalesce(due - one.due_on, 0),
        updated_at = now()
    where id = one.id;
    brought := brought + 1;
  end loop;
  perform set_config('commonboard.card_event', '', true);
  return brought;
end;
$$;
