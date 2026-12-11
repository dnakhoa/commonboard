-- Still open from an earlier day: a My Day pick lasts the day it was made for, and only Close the
-- day carries it on. When a day in the last seven was not closed, Home lists its picks that are
-- still open and offers each back: Today picks the card for today, Let it go drops the pick.
-- (Someday sends the card through send_to_someday first, then lets the pick go.) Settling a pick
-- removes it from every open day it was left on, so the list empties as it is answered. It does
-- not close those days: only Close the day records a closing.

-- Settles the signed-in person's left-open picks, in the order given. `choices` is a JSON list of
-- { "card": uuid, "choice": "today" | "let_go" }, each a card picked on a day in the seven before
-- today that has no closing.
--   today:  picks the card for today's My Day, unless it is already in today's plan. When My Day
--           is full the card's pick stays left open and the card is returned, so the person can be
--           told it did not fit.
--   let_go: drops the pick only; the card stays where it is on its board.
-- Returns the cards that did not fit, in the order chosen.
create function public.settle_left_open(choices jsonb default '[]')
returns table (did_not_fit uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  my_today date;
  chosen record;
  card_today date;
begin
  -- The person's day, on the clock of their workspace (their earliest, as Close the day reads it).
  select (now() at time zone w.time_zone)::date into my_today
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = me
  order by m.created_at, m.workspace_id
  limit 1;
  if my_today is null then
    raise exception 'That card is no longer left open.' using errcode = '22023';
  end if;

  -- The same per-person lock as picking and closing, so the day can't change underneath.
  perform pg_advisory_xact_lock(hashtextextended('my_day:' || me::text, 0));

  for chosen in
    select (c.value ->> 'card')::uuid as card, c.value ->> 'choice' as choice
    from jsonb_array_elements(coalesce(choices, '[]')) with ordinality as c (value, n)
    order by c.n
  loop
    if chosen.choice is null or chosen.choice not in ('today', 'let_go') then
      raise exception 'Choose Today or Let it go.' using errcode = '22023';
    end if;

    if not exists (
      select 1 from public.my_day_picks p
      where p.user_id = me
        and p.card_id = chosen.card
        and p.picked_on >= my_today - 7
        and p.picked_on < my_today
        and not exists (
          select 1 from public.day_closings d where d.user_id = me and d.closed_on = p.picked_on
        )
    ) then
      raise exception 'That card is no longer left open.' using errcode = '22023';
    end if;

    if chosen.choice = 'today' then
      -- Today on the card's own workspace clock, as picking reads it. Out of reach raises P0002.
      card_today := private.board_today(private.editable_card_board(chosen.card));
      if not exists (
        select 1 from public.my_day_picks p
        where p.user_id = me and p.picked_on = card_today and p.card_id = chosen.card
      ) then
        if private.my_day_is_full(me, card_today, 'day') then
          did_not_fit := chosen.card;
          return next;
          continue;
        end if;
        perform public.pick_for_my_day(chosen.card, 'day');
        -- Picks made in one transaction share now(); the clock keeps them in the order chosen.
        update public.my_day_picks p
        set created_at = clock_timestamp()
        where p.user_id = me and p.picked_on = card_today and p.card_id = chosen.card;
      end if;
    end if;

    delete from public.my_day_picks p
    where p.user_id = me
      and p.card_id = chosen.card
      and p.picked_on >= my_today - 7
      and p.picked_on < my_today
      and not exists (
        select 1 from public.day_closings d where d.user_id = me and d.closed_on = p.picked_on
      );
  end loop;
end;
$$;

revoke all on function public.settle_left_open(jsonb) from public, anon;
grant execute on function public.settle_left_open(jsonb) to authenticated;
