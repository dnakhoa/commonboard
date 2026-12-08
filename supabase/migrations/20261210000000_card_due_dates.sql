-- Due dates: give a card a day, move it to another, or take it off.
--
-- The calendar moves cards between days, and its ⋯ menu offers Today, Tomorrow, Next Monday
-- and No date. A card keeps the first day it was ever given in first_due_on, so a later view can
-- tell how far a card slipped. Every change of day is written to the card's history.

-- Records a card's creation, every change of its column, and every change of its due day.
create or replace function private.write_card_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  move_event public.card_event :=
    coalesce(nullif(current_setting('commonboard.card_event', true), ''), 'moved')::public.card_event;
begin
  if tg_op = 'INSERT' then
    insert into public.card_history
      (card_id, board_id, event, to_column_id, to_column_name, to_position, actor_id)
    select new.id, new.board_id, 'created', new.column_id, c.name, new.position, me
    from public.board_columns c
    where c.id = new.column_id;
    return null;
  end if;

  if new.column_id is distinct from old.column_id then
    insert into public.card_history (
      card_id, board_id, event,
      from_column_id, from_column_name, from_position,
      to_column_id, to_column_name, to_position,
      actor_id
    )
    select new.id, new.board_id, move_event,
      old.column_id, f.name, old.position,
      new.column_id, t.name, new.position,
      me
    from public.board_columns f, public.board_columns t
    where f.id = old.column_id and t.id = new.column_id;
  end if;

  if new.due_on is distinct from old.due_on then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (new.id, new.board_id, 'field_changed', 'due_on', old.due_on::text, new.due_on::text, me);
  end if;

  return null;
end;
$$;

drop trigger cards_write_history on public.cards;
create trigger cards_write_history
  after insert or update of column_id, position, due_on on public.cards
  for each row execute function private.write_card_history();

-- Sets the day `target_card` is due, or clears it when `due` is null. Setting the day it already
-- has changes nothing. A card the person can't change, or one that is archived, gets the same
-- refusal as one that doesn't exist.
create function public.set_card_due(target_card uuid, due date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  card_board uuid;
  current_due date;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select k.board_id, k.due_on into card_board, current_due
  from public.cards k
  where k.id = target_card and k.archived_at is null
  for update;

  if card_board is null or not private.can_edit_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;

  if due is not distinct from current_due then
    return;
  end if;

  update public.cards
  set due_on = due,
      first_due_on = coalesce(first_due_on, due),
      updated_at = now()
  where id = target_card;
end;
$$;

revoke all on function public.set_card_due(uuid, date) from public, anon;
grant execute on function public.set_card_due(uuid, date) to authenticated;
