-- Cards, their order in a column, and their history.
--
-- A card sits in one column of one board. Its state (open, done, set aside) is never stored:
-- it follows the type of the column the card is in. Only the finished time is stored, stamped
-- by the database when a card enters a done column and cleared when it leaves one.
--
-- No table here is writable through the Data API; writes go through the functions below.

-- Order keys ---------------------------------------------------------------------------------
--
-- Cards in a column sort by a text key, byte-wise (collate "C"). A key is a fraction written in
-- base 62 with the digits 0-9, A-Z, a-z (in that order, which is also their byte order), read
-- as 0.<digits>. A key never ends in 0, so there is always room below it, and between any two
-- keys there is always another. Placing a card between two neighbours therefore writes one row.

-- The smallest-ish key after `low` with nothing above it: bump the first digit that isn't the
-- top digit, or add a middle digit when every digit is already the top one. Grows by one
-- character about every 36 appends.
create function private.position_after(low text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  i integer;
begin
  for i in 1 .. char_length(low) loop
    if substr(low, i, 1) <> 'z' then
      return substr(low, 1, i - 1) || substr(digits, strpos(digits, substr(low, i, 1)) + 1, 1);
    end if;
  end loop;
  return low || 'V';
end;
$$;

-- The mirror image: a key below `high` with nothing beneath it. Lower the first digit that
-- isn't 0; a 1 becomes 0 followed by the top digit, since a key can't end in 0.
create function private.position_before(high text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  i integer;
begin
  for i in 1 .. char_length(high) loop
    if substr(high, i, 1) = '1' then
      return substr(high, 1, i - 1) || '0z';
    elsif substr(high, i, 1) <> '0' then
      return substr(high, 1, i - 1) || substr(digits, strpos(digits, substr(high, i, 1)) - 1, 1);
    end if;
  end loop;
  raise exception 'Order key % has nothing below it.', high using errcode = '22023';
end;
$$;

-- A key strictly between `low` and `high`. A null `low` means "before everything", a null
-- `high` means "after everything"; both null gives a first key.
create function private.position_between(low text, high text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  a text := coalesce(low, '');
  b text := high;
  shared integer := 0;
  digit_a integer;
  digit_b integer;
begin
  if b is null then
    return private.position_after(a);
  end if;
  if a = '' then
    return private.position_before(b);
  end if;
  if (a collate "C") >= (b collate "C") then
    raise exception 'Order key % is not below %.', a, b using errcode = '22023';
  end if;

  -- Skip the digits both keys share (a missing digit of `a` counts as 0).
  while shared < char_length(b)
    and coalesce(nullif(substr(a, shared + 1, 1), ''), '0') = substr(b, shared + 1, 1)
  loop
    shared := shared + 1;
  end loop;

  digit_a := coalesce(nullif(strpos(digits, substr(a, shared + 1, 1)), 0), 1) - 1;
  digit_b := strpos(digits, substr(b, shared + 1, 1)) - 1;

  if digit_b - digit_a > 1 then
    return substr(b, 1, shared) || substr(digits, (digit_a + digit_b) / 2 + 1, 1);
  end if;
  -- Neighbouring digits: keep a's digit and go above the rest of `a`, which stays below `b`.
  return substr(b, 1, shared) || substr(digits, digit_a + 1, 1)
    || private.position_after(substr(a, shared + 2));
end;
$$;

-- Who may change a board --------------------------------------------------------------------
--
-- Everyone who can open a board may change it for now. Read-only guests (a later migration)
-- will make this narrower than private.can_open_board.
create function private.can_edit_board(target_board uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_open_board(target_board);
$$;

revoke all on function private.can_edit_board(uuid) from public;
grant execute on function private.can_edit_board(uuid) to authenticated;

-- Cards --------------------------------------------------------------------------------------

-- Lets a card refer to its column and its board together, so the column is always on the
-- card's own board.
alter table public.board_columns
  add constraint board_columns_id_board_id_key unique (id, board_id);

-- Each board numbers its cards 1, 2, 3, ... in the order they were made.
alter table public.boards
  add column last_card_number integer not null default 0 check (last_card_number >= 0);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  column_id uuid not null,
  position text collate "C" not null check (position ~ '^[0-9A-Za-z]*[1-9A-Za-z]$'),
  number integer not null check (number > 0),
  title text not null check (title = btrim(title) and char_length(title) between 1 and 200),
  description text not null default '',
  assignee_id uuid references auth.users (id) on delete set null,
  due_on date,
  -- The due date the card had first; kept when the due date changes.
  first_due_on date,
  -- The card's topic, from the same board. Topics arrive in a later migration, which adds
  -- the reference.
  topic_id uuid,
  -- Why the card is stuck. Non-empty means blocked.
  blocked_note text not null default '' check (blocked_note = btrim(blocked_note)),
  finished_at timestamptz,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (board_id, number),
  foreign key (column_id, board_id) references public.board_columns (id, board_id)
);

create index cards_column_position_idx on public.cards (column_id, position);
create index cards_assignee_id_idx on public.cards (assignee_id);
create index cards_created_by_idx on public.cards (created_by);

alter table public.cards enable row level security;

create policy "people who can open a board read its cards"
  on public.cards for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.cards from anon, authenticated;
grant select on public.cards to authenticated;
grant all on public.cards to service_role;

-- The finished time follows the column: stamped when a card arrives in a done column (from
-- anywhere that isn't one), cleared when it lands anywhere else. A card moving between two
-- done columns keeps its time.
create function private.stamp_card_finished_time()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  arriving public.column_type;
  leaving public.column_type;
begin
  select c.type into arriving from public.board_columns c where c.id = new.column_id;

  if arriving <> 'done' then
    new.finished_at := null;
  elsif tg_op = 'INSERT' then
    new.finished_at := now();
  else
    select c.type into leaving from public.board_columns c where c.id = old.column_id;
    if leaving is distinct from 'done' then
      new.finished_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger cards_stamp_finished_time
  before insert or update of column_id on public.cards
  for each row execute function private.stamp_card_finished_time();

-- Adds a card at the foot of a column. Returns the new card's id. A column the person can't
-- change gets the same refusal as one that doesn't exist.
create function public.create_card(target_column uuid, card_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean_title text := btrim(coalesce(card_title, ''));
  target_board uuid;
  new_number integer;
  last_position text;
  new_card uuid;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select c.board_id into target_board
  from public.board_columns c
  where c.id = target_column;

  if target_board is null or not private.can_edit_board(target_board) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;

  if clean_title = '' then
    raise exception 'Give the card a title.' using errcode = '22023';
  end if;
  if char_length(clean_title) > 200 then
    raise exception 'Keep the card''s title to 200 characters.' using errcode = '22023';
  end if;

  -- Taking the next number locks the board's row, so cards on one board are made one at a
  -- time: no two get the same number or the same place at the foot of a column.
  update public.boards
  set last_card_number = last_card_number + 1
  where id = target_board
  returning last_card_number into new_number;

  select max(k.position) into last_position
  from public.cards k
  where k.column_id = target_column;

  insert into public.cards (board_id, column_id, position, number, title, created_by)
  values (
    target_board,
    target_column,
    private.position_between(last_position, null),
    new_number,
    clean_title,
    me
  )
  returning id into new_card;

  return new_card;
end;
$$;

revoke all on function public.create_card(uuid, text) from public, anon;
grant execute on function public.create_card(uuid, text) to authenticated;

-- Card history -------------------------------------------------------------------------------
--
-- What happened to each card, written only by the triggers below, so the story is complete
-- whichever path changed the card. Each row keeps who did it; the app shows what happened and
-- when. Nobody, the service key included, can write rows directly.

create type public.card_event as enum ('created', 'moved', 'field_changed', 'archived', 'restored');

create table public.card_history (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  event public.card_event not null,
  -- created and moved: where the card was and where it went (column and order key). Column
  -- names are kept as they were then, so the story still reads after a rename; the ids go null
  -- when a column is removed, which tells a removed column from no column at all.
  from_column_id uuid references public.board_columns (id) on delete set null,
  from_column_name text,
  from_position text collate "C",
  to_column_id uuid references public.board_columns (id) on delete set null,
  to_column_name text,
  to_position text collate "C",
  -- field_changed: which field, and its value before and after, as text.
  field text,
  old_value text,
  new_value text,
  actor_id uuid references auth.users (id) on delete set null,
  happened_at timestamptz not null default now()
);

create index card_history_card_id_idx on public.card_history (card_id, id);
create index card_history_board_id_idx on public.card_history (board_id);
create index card_history_from_column_id_idx on public.card_history (from_column_id);
create index card_history_to_column_id_idx on public.card_history (to_column_id);
create index card_history_actor_id_idx on public.card_history (actor_id);

alter table public.card_history enable row level security;

create policy "people who can open a board read its cards' history"
  on public.card_history for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_history from anon, authenticated, service_role;
grant select on public.card_history to authenticated, service_role;

-- Records a card's creation, and every change of its column or its place in a column (a move
-- within one column has the same from and to column).
create function private.write_card_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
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
    select new.id, new.board_id, 'moved',
      old.column_id, f.name, old.position,
      new.column_id, t.name, new.position,
      me
    from public.board_columns f, public.board_columns t
    where f.id = old.column_id and t.id = new.column_id;
  end if;
  return null;
end;
$$;

create trigger cards_write_history
  after insert or update of column_id, position on public.cards
  for each row execute function private.write_card_history();
