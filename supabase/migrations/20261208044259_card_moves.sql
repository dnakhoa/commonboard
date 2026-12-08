-- Moving cards, and undoing a move.
--
-- A move writes the card's column and its place in the column in one update, so the card is
-- never half-moved. The triggers on cards already stamp or clear the finished time and write
-- the history row. Undo reads the move back from the history, never from what a browser
-- remembers, and refuses rather than overwrite a later change.

-- An undo is written to the history as its own event, so a second undo can tell the card has
-- already gone back.
alter type public.card_event add value 'move_undone' after 'moved';

-- The history trigger now labels a column or position change with the event the calling
-- function asked for (only undo asks), or 'moved'.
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
  elsif new.column_id is distinct from old.column_id or new.position is distinct from old.position then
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

-- Moves a card to `target_column`, just above `before_card`, or to the foot of the column when
-- `before_card` is null or isn't in that column any more. Dropping a card where it already is
-- changes nothing. Returns the id of the history row the move wrote (null when nothing moved),
-- which undo_last_move can be given to make sure it undoes that move and no later one.
create function public.move_card(target_card uuid, target_column uuid, before_card uuid default null)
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

  select h.id into move_id
  from public.card_history h
  where h.card_id = target_card
  order by h.id desc
  limit 1;
  return move_id;
end;
$$;

revoke all on function public.move_card(uuid, uuid, uuid) from public, anon;
grant execute on function public.move_card(uuid, uuid, uuid) to authenticated;

-- Puts a card back where its last move took it from, and records that as its own history row.
-- Given `expected_move` (the id move_card returned), it undoes only that move. Refuses, with a
-- reason, when the card has moved since, when the column it came from has been removed, or when
-- there is no move to undo.
create function public.undo_last_move(target_card uuid, expected_move bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  card_board uuid;
  card public.cards%rowtype;
  last_move public.card_history%rowtype;
  spot text;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select k.board_id into card_board from public.cards k where k.id = target_card;
  if card_board is null or not private.can_edit_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;

  perform 1 from public.boards b where b.id = card_board for update;
  select * into card from public.cards k where k.id = target_card;

  select * into last_move
  from public.card_history h
  where h.card_id = target_card and h.event in ('moved', 'move_undone')
  order by h.id desc
  limit 1;

  if not found then
    raise exception 'This card hasn''t been moved, so there''s nowhere to put it back.'
      using errcode = '55000';
  end if;

  if last_move.event = 'move_undone'
    or (expected_move is not null and last_move.id <> expected_move)
    or last_move.to_column_id is distinct from card.column_id
    or last_move.to_position is distinct from card.position
  then
    raise exception 'This card has moved since, so that move can''t be undone.'
      using errcode = '55000';
  end if;

  if last_move.from_column_id is null then
    if last_move.from_column_name is null then
      raise exception 'This card hasn''t been moved, so there''s nowhere to put it back.'
        using errcode = '55000';
    end if;
    raise exception 'The column "%" it came from has been removed.', last_move.from_column_name
      using errcode = '55000';
  end if;

  -- Back to its old place; if another card has taken that key since, just below that card.
  spot := last_move.from_position;
  if exists (
    select 1 from public.cards k
    where k.column_id = last_move.from_column_id and k.position = spot and k.id <> target_card
  ) then
    spot := private.position_between(spot, (
      select min(k.position) from public.cards k
      where k.column_id = last_move.from_column_id and k.position > spot and k.id <> target_card
    ));
  end if;

  perform set_config('commonboard.card_event', 'move_undone', true);
  update public.cards
  set column_id = last_move.from_column_id, position = spot
  where id = target_card;
  perform set_config('commonboard.card_event', '', true);
end;
$$;

revoke all on function public.undo_last_move(uuid, bigint) from public, anon;
grant execute on function public.undo_last_move(uuid, bigint) to authenticated;
