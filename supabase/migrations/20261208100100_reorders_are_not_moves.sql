-- Only a change of column is a move.
--
-- Reordering a card within its column changes where it sits, not what state the work is in, so
-- it writes no history row (Activity would otherwise read "Doing → Doing") and offers no undo.
-- Undo still refuses after a reorder of the moved card, because it compares the card's place
-- with where the move left it.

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
  elsif new.column_id is distinct from old.column_id then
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
  return null;
end;
$$;

-- As before, but a reorder within the card's own column returns null: it wrote no history row,
-- so there is no move to undo.
create or replace function public.move_card(target_card uuid, target_column uuid, before_card uuid default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  card_board uuid;
  column_board uuid;
  card public.cards%rowtype;
  low text;
  high text;
  move_id bigint;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select k.board_id into card_board from public.cards k where k.id = target_card;
  if card_board is null or not private.can_edit_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;

  select c.board_id into column_board from public.board_columns c where c.id = target_column;
  if column_board is null or not private.can_open_board(column_board) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  if column_board <> card_board then
    raise exception 'A card can only move to a column on its own board.' using errcode = '22023';
  end if;

  -- One change to a board's card order at a time, so neighbours read here stay neighbours.
  perform 1 from public.boards b where b.id = card_board for update;
  select * into card from public.cards k where k.id = target_card;

  -- Dropped onto itself.
  if before_card = target_card and card.column_id = target_column then
    return null;
  end if;

  if before_card is not null then
    select k.position into high
    from public.cards k
    where k.id = before_card and k.column_id = target_column and k.id <> target_card;
  end if;

  select max(k.position) into low
  from public.cards k
  where k.column_id = target_column
    and k.id <> target_card
    and (high is null or k.position < high);

  if card.column_id = target_column
    and (low is null or card.position > low)
    and (high is null or card.position < high)
  then
    return null;
  end if;

  update public.cards
  set column_id = target_column, position = private.position_between(low, high)
  where id = target_card;

  if card.column_id = target_column then
    return null;
  end if;

  select h.id into move_id
  from public.card_history h
  where h.card_id = target_card
  order by h.id desc
  limit 1;
  return move_id;
end;
$$;

-- Reorders recorded before this change are not moves under the rule above.
delete from public.card_history
where event in ('moved', 'move_undone')
  and from_column_id = to_column_id;
