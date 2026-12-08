-- A card can repeat "after it's done": it comes back a set number of days (1 to 365) after the
-- day it was finished, so a missed week just waits and nothing piles up. The days live on the
-- card, required for that rule and empty for every other.
--
-- The new enum value can't be used in this transaction, so the checks below compare it as text.

alter type public.card_repeat add value 'after';

alter table public.cards
  add column repeat_days smallint,
  add constraint cards_repeat_days_range check (repeat_days between 1 and 365),
  add constraint cards_repeat_days_with_after check (
    case when repeats::text = 'after' then repeat_days is not null else repeat_days is null end
  );

-- The next day a card that repeats by `rule` comes back, counting from `day` (the day it was
-- finished): for "after", `days` later.
drop function private.next_repeat(public.card_repeat, date);

create function private.next_repeat(rule public.card_repeat, day date, days integer default null)
returns date
language sql
immutable
set search_path = ''
as $$
  select case rule::text
    when 'daily' then day + 1
    when 'weekly' then day + 7
    when 'after' then day + days
    -- Weekdays: Friday and Saturday go to Monday (isodow 5 → +3, 6 → +2).
    else day + case extract(isodow from day)::int when 5 then 3 when 6 then 2 else 1 end
  end;
$$;

-- As before, and a change to the days re-plans a card resting in a done column like a change to
-- the rule does. An "after" card counts from the day it was finished, so a change while it rests
-- keeps that day; the other rules still count from today.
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
  return new;
end;
$$;

drop trigger cards_plan_return on public.cards;

create trigger cards_plan_return
  before insert or update of column_id, repeats, repeat_days on public.cards
  for each row execute function private.plan_card_return();

-- Sets how `target_card` repeats, or stops it repeating when `rule` is null. "after" needs `days`,
-- from 1 to 365; the other rules ignore it.
drop function public.set_card_repeat(uuid, public.card_repeat);

create function public.set_card_repeat(target_card uuid, rule public.card_repeat, days integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept_days smallint;
begin
  perform private.editable_card_board(target_card);
  if rule::text = 'after' then
    if days is null or days not between 1 and 365 then
      raise exception 'Pick from 1 to 365 days.' using errcode = '22023';
    end if;
    kept_days := days;
  end if;
  update public.cards set repeats = rule, repeat_days = kept_days, updated_at = now()
  where id = target_card and (repeats is distinct from rule or repeat_days is distinct from kept_days);
end;
$$;

revoke all on function public.set_card_repeat(uuid, public.card_repeat, integer) from public, anon;
grant execute on function public.set_card_repeat(uuid, public.card_repeat, integer) to authenticated;
