-- This evening: next to My Day (three things for the day) a person keeps up to two small things
-- for the evening. A pick now says which part of the day it is for, and a card has one pick per
-- person per day (the primary key already says so), so moving it between the parts changes the
-- part rather than adding a second pick. A card can also be picked for tomorrow, which closing
-- the day uses to carry a card over.

create type public.my_day_part as enum ('day', 'evening');

alter table public.my_day_picks
  add column part public.my_day_part not null default 'day';

-- The old one-argument version goes, so there is a single function to call.
drop function public.pick_for_my_day(uuid);

-- Puts `target_card` in the person's My Day (`pick_part` 'day', the default) or This evening
-- ('evening'), for today or, with `pick_day`, for tomorrow in the workspace's time zone. The day
-- holds three, the evening two. A card already picked that day in the other part moves across,
-- if there is room; picking it again in the same part changes nothing.
create function public.pick_for_my_day(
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
  room integer := case wanted when 'day' then 3 else 2 end;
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

  if (
    select count(*) from public.my_day_picks p
    join public.cards k on k.id = p.card_id
    where p.user_id = me and p.picked_on = target_day and p.part = wanted and k.archived_at is null
  ) >= room then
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

revoke all on function public.pick_for_my_day(uuid, public.my_day_part, date) from public, anon;
grant execute on function public.pick_for_my_day(uuid, public.my_day_part, date) to authenticated;
