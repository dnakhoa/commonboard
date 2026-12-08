-- Someday: a board's Someday column is its first set-aside column, by position. There is no new
-- column type or flag: set-aside already means "parked". Sending a card to Someday moves it there;
-- a board without one is asked first, and only then gets a set-aside column named Someday.

-- The board's first set-aside column, or null when it has none.
create function private.someday_column(target_board uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.board_columns c
  where c.board_id = target_board and c.type = 'set_aside'
  order by c.position, c.id
  limit 1;
$$;

revoke all on function private.someday_column(uuid) from public;

-- Moves `target_card` to the foot of its board's Someday column, and returns that column with
-- the move (for Undo). A card already in a set-aside column stays where it is (no move). When the
-- board has no set-aside column it moves nothing and returns no column: one is needed first.
create function public.send_to_someday(target_card uuid)
returns table (someday_column uuid, move_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  here uuid;
  there uuid;
begin
  select c.id into here
  from public.cards k
  join public.board_columns c on c.id = k.column_id
  where k.id = target_card and c.type = 'set_aside';
  if here is not null then
    return query select here, null::bigint;
    return;
  end if;

  there := private.someday_column(card_board);
  if there is null then
    return query select null::uuid, null::bigint;
    return;
  end if;
  return query select there, public.move_card(target_card, there);
end;
$$;

revoke all on function public.send_to_someday(uuid) from public, anon;
grant execute on function public.send_to_someday(uuid) to authenticated;

-- Gives the board of `target_card` a set-aside column named Someday at its right end (through
-- add_column, so its checks hold) and moves the card there. Returns the column and the move,
-- for Undo. A board that has a set-aside column by now just gets the card moved into it.
create function public.add_someday_column(target_card uuid)
returns table (someday_column uuid, move_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  there uuid := private.someday_column(card_board);
begin
  if there is null then
    there := public.add_column(card_board, 'Someday', 'set_aside');
  end if;
  return query select there, public.move_card(target_card, there);
end;
$$;

revoke all on function public.add_someday_column(uuid) from public, anon;
grant execute on function public.add_someday_column(uuid) to authenticated;

-- Undoes add_someday_column: puts `target_card` back where `expected_move` took it from (refusing,
-- as undo_last_move does, when it has moved since), then removes `target_column` if it is a
-- set-aside column on the card's board that is now empty.
create function public.undo_someday_column(target_card uuid, target_column uuid, expected_move bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.undo_last_move(target_card, expected_move);
  if exists (
    select 1 from public.board_columns c
    join public.cards k on k.board_id = c.board_id and k.id = target_card
    where c.id = target_column and c.type = 'set_aside'
  ) and not exists (select 1 from public.cards k where k.column_id = target_column) then
    perform public.remove_column(target_column);
  end if;
end;
$$;

revoke all on function public.undo_someday_column(uuid, uuid, bigint) from public, anon;
grant execute on function public.undo_someday_column(uuid, uuid, bigint) to authenticated;

-- Home's Someday shelf: the cards in set-aside columns on the boards in `target_workspace` the
-- person can open (row-level security decides, as the caller's own reads), newest arrival
-- first, `how_many` at most, each row carrying how many there are in all. A card arrives when it
-- is made in, moved into or put back into its column.
create function public.someday_cards(target_workspace uuid, how_many integer default 6)
returns table (
  id uuid,
  title text,
  board_code text,
  board_name text,
  board_icon text,
  board_colour public.board_colour,
  arrived_at timestamptz,
  total bigint
)
language sql
stable
set search_path = ''
as $$
  with parked as (
    select
      k.id,
      k.title,
      b.code as board_code,
      b.name as board_name,
      b.icon as board_icon,
      b.colour as board_colour,
      coalesce((
        select max(h.happened_at)
        from public.card_history h
        where h.card_id = k.id
          and h.to_column_id = k.column_id
          and h.event in ('created', 'moved', 'move_undone')
      ), k.created_at) as arrived_at
    from public.cards k
    join public.board_columns c on c.id = k.column_id and c.type = 'set_aside'
    join public.boards b on b.id = k.board_id
    where b.workspace_id = target_workspace
      and k.archived_at is null
  )
  select p.*, count(*) over () as total
  from parked p
  order by p.arrived_at desc, p.id
  limit greatest(how_many, 0);
$$;

revoke all on function public.someday_cards(uuid, integer) from public, anon;
grant execute on function public.someday_cards(uuid, integer) to authenticated;
