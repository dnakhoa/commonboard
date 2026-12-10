-- Editing a board, and the inside of a card.
--
-- A board's name, icon and columns can be changed after it is made: columns are added, renamed,
-- given another type, reordered and removed (a column with cards first sends them elsewhere).
-- A card gains a start date (for the timeline), notes, a checklist, links, a repeat rule (a
-- repeating card that lands in a done column comes back on its next day) and a log of focus
-- time. Each person can pick up to three cards for today, "My Day", which starts empty each
-- morning in the workspace's time zone.

-- Today in the time zone of `target_board`'s workspace.
create function private.board_today(target_board uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone w.time_zone)::date
  from public.boards b
  join public.workspaces w on w.id = b.workspace_id
  where b.id = target_board;
$$;

revoke all on function private.board_today(uuid) from public;
grant execute on function private.board_today(uuid) to authenticated;

-- Refuses with the usual sign-in error when nobody is signed in.
create function private.require_sign_in()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  return me;
end;
$$;

revoke all on function private.require_sign_in() from public;
grant execute on function private.require_sign_in() to authenticated;

-- The board of a card the person may change, or a refusal written for people. Locks the card.
create function private.editable_card_board(target_card uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid;
begin
  perform private.require_sign_in();
  select k.board_id into card_board
  from public.cards k
  where k.id = target_card and k.archived_at is null
  for update;
  if card_board is null or not private.can_edit_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;
  return card_board;
end;
$$;

revoke all on function private.editable_card_board(uuid) from public;
grant execute on function private.editable_card_board(uuid) to authenticated;

-- Board name and icon ---------------------------------------------------------------------

-- Renames `target_board` and sets its icon (null or blank for none).
create function public.update_board(target_board uuid, board_name text, board_icon text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(board_name, ''));
  clean_icon text := nullif(btrim(coalesce(board_icon, '')), '');
begin
  perform private.require_sign_in();
  if not exists (select 1 from public.boards b where b.id = target_board)
    or not private.can_edit_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if clean_name = '' then
    raise exception 'Give the board a name.' using errcode = '22023';
  end if;
  if char_length(clean_name) > 80 then
    raise exception 'Keep the board''s name to 80 characters.' using errcode = '22023';
  end if;
  if char_length(clean_icon) > 16 then
    raise exception 'Pick a single emoji for the board''s icon.' using errcode = '22023';
  end if;

  update public.boards set name = clean_name, icon = clean_icon where id = target_board;
end;
$$;

revoke all on function public.update_board(uuid, text, text) from public, anon;
grant execute on function public.update_board(uuid, text, text) to authenticated;

-- Columns -----------------------------------------------------------------------------------

-- Writes `ordered` (every column of `target_board`, left to right) as the board's column order.
create function private.write_column_order(target_board uuid, ordered uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.board_columns c
  set position = 'c' || lpad(o.n::text, 4, '0')
  from unnest(ordered) with ordinality as o(id, n)
  where c.id = o.id and c.board_id = target_board;
end;
$$;

revoke all on function private.write_column_order(uuid, uuid[]) from public;

-- The columns of `target_board`, left to right.
create function private.column_order(target_board uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id order by c.position, c.id), '{}')
  from public.board_columns c
  where c.board_id = target_board;
$$;

revoke all on function private.column_order(uuid) from public;

-- The board of a column the person may change, or a refusal written for people. Locks the board,
-- so one change to its columns happens at a time.
create function private.editable_column_board(target_column uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid;
begin
  perform private.require_sign_in();
  select c.board_id into column_board from public.board_columns c where c.id = target_column;
  if column_board is null or not private.can_edit_board(column_board) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  perform 1 from public.boards b where b.id = column_board for update;
  return column_board;
end;
$$;

revoke all on function private.editable_column_board(uuid) from public;

-- Checks a column name, and that no other column on the board has it. Returns it trimmed.
create function private.checked_column_name(target_board uuid, column_name text, except_column uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(column_name, ''));
begin
  if clean = '' then
    raise exception 'Give the column a name.' using errcode = '22023';
  end if;
  if char_length(clean) > 40 then
    raise exception 'Keep a column''s name to 40 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.board_columns c
    where c.board_id = target_board and lower(c.name) = lower(clean)
      and c.id is distinct from except_column
  ) then
    raise exception 'There''s already a column called "%".', clean using errcode = '22023';
  end if;
  return clean;
end;
$$;

revoke all on function private.checked_column_name(uuid, text, uuid) from public;

-- Adds a column to `target_board`, before `before_column` or at the right end. Returns its id.
create function public.add_column(
  target_board uuid,
  column_name text,
  column_type public.column_type,
  before_column uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text;
  new_column uuid;
  ordered uuid[];
  at integer;
begin
  perform private.require_sign_in();
  if not exists (select 1 from public.boards b where b.id = target_board)
    or not private.can_edit_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  perform 1 from public.boards b where b.id = target_board for update;
  if column_type is null then
    raise exception 'Pick a type for the column.' using errcode = '22023';
  end if;
  if (select count(*) from public.board_columns c where c.board_id = target_board) >= 20 then
    raise exception 'A board can have up to 20 columns.' using errcode = '22023';
  end if;
  clean := private.checked_column_name(target_board, column_name, null);

  insert into public.board_columns (board_id, name, type, position)
  values (target_board, clean, column_type, 'z')
  returning id into new_column;

  ordered := array_remove(private.column_order(target_board), new_column);
  at := array_position(ordered, before_column);
  if at is null then
    ordered := ordered || new_column;
  else
    ordered := ordered[1:at - 1] || new_column || ordered[at:];
  end if;
  perform private.write_column_order(target_board, ordered);
  return new_column;
end;
$$;

revoke all on function public.add_column(uuid, text, public.column_type, uuid) from public, anon;
grant execute on function public.add_column(uuid, text, public.column_type, uuid) to authenticated;

-- Renames `target_column` and sets its type. A column that becomes a done column stamps its cards
-- finished now; one that stops being a done column clears their finished time.
create function public.update_column(target_column uuid, column_name text, column_type public.column_type)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid := private.editable_column_board(target_column);
  clean text;
  was public.column_type;
begin
  if column_type is null then
    raise exception 'Pick a type for the column.' using errcode = '22023';
  end if;
  clean := private.checked_column_name(column_board, column_name, target_column);
  select c.type into was from public.board_columns c where c.id = target_column;

  update public.board_columns set name = clean, type = column_type where id = target_column;

  if was <> 'done' and column_type = 'done' then
    update public.cards set finished_at = now() where column_id = target_column and finished_at is null;
  elsif was = 'done' and column_type <> 'done' then
    update public.cards set finished_at = null where column_id = target_column;
  end if;
end;
$$;

revoke all on function public.update_column(uuid, text, public.column_type) from public, anon;
grant execute on function public.update_column(uuid, text, public.column_type) to authenticated;

-- Moves `target_column` to just before `before_column`, or to the right end.
create function public.move_column(target_column uuid, before_column uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid := private.editable_column_board(target_column);
  ordered uuid[];
  at integer;
begin
  if before_column = target_column then
    return;
  end if;
  ordered := array_remove(private.column_order(column_board), target_column);
  at := array_position(ordered, before_column);
  if before_column is not null and at is null then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  if at is null then
    ordered := ordered || target_column;
  else
    ordered := ordered[1:at - 1] || target_column || ordered[at:];
  end if;
  perform private.write_column_order(column_board, ordered);
end;
$$;

revoke all on function public.move_column(uuid, uuid) from public, anon;
grant execute on function public.move_column(uuid, uuid) to authenticated;

-- Removes `target_column`. Its cards, archived ones too, first go to the foot of
-- `move_cards_to`, in their order; a column that holds cards and has nowhere to send them is
-- refused, and so is a board's last column.
create function public.remove_column(target_column uuid, move_cards_to uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid := private.editable_column_board(target_column);
  spot text;
  one record;
begin
  if (select count(*) from public.board_columns c where c.board_id = column_board) <= 1 then
    raise exception 'A board needs at least one column.' using errcode = '22023';
  end if;

  if exists (select 1 from public.cards k where k.column_id = target_column) then
    if move_cards_to is null then
      raise exception 'Say where this column''s cards should go first.' using errcode = '55000';
    end if;
    if move_cards_to = target_column or not exists (
      select 1 from public.board_columns c where c.id = move_cards_to and c.board_id = column_board
    ) then
      raise exception 'Its cards can only go to another column on the same board.' using errcode = '22023';
    end if;

    select max(k.position) into spot from public.cards k where k.column_id = move_cards_to;
    for one in
      select k.id from public.cards k where k.column_id = target_column order by k.position, k.id
    loop
      spot := private.position_between(spot, null);
      update public.cards set column_id = move_cards_to, position = spot where id = one.id;
    end loop;
  end if;

  delete from public.board_columns where id = target_column;
  perform private.write_column_order(column_board, private.column_order(column_board));
end;
$$;

revoke all on function public.remove_column(uuid, uuid) from public, anon;
grant execute on function public.remove_column(uuid, uuid) to authenticated;

-- Card title, notes and start date ------------------------------------------------------------

alter table public.cards
  add column start_on date,
  add constraint cards_description_length check (char_length(description) <= 20000);

-- Renames `target_card`.
create function public.rename_card(target_card uuid, card_title text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(card_title, ''));
begin
  perform private.editable_card_board(target_card);
  if clean = '' then
    raise exception 'Give the card a title.' using errcode = '22023';
  end if;
  if char_length(clean) > 200 then
    raise exception 'Keep a card''s title to 200 characters.' using errcode = '22023';
  end if;
  update public.cards set title = clean, updated_at = now() where id = target_card and title <> clean;
end;
$$;

revoke all on function public.rename_card(uuid, text) from public, anon;
grant execute on function public.rename_card(uuid, text) to authenticated;

-- Sets `target_card`'s notes. Blank notes are stored as none.
create function public.set_card_notes(target_card uuid, notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(notes, ''));
begin
  perform private.editable_card_board(target_card);
  if char_length(clean) > 20000 then
    raise exception 'Notes can be up to 20,000 characters.' using errcode = '22023';
  end if;
  update public.cards set description = clean, updated_at = now() where id = target_card;
end;
$$;

revoke all on function public.set_card_notes(uuid, text) from public, anon;
grant execute on function public.set_card_notes(uuid, text) to authenticated;

-- Sets the day work on `target_card` starts, or clears it when `start` is null.
create function public.set_card_start(target_card uuid, start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_card_board(target_card);
  update public.cards set start_on = start, updated_at = now()
  where id = target_card and start_on is distinct from start;
end;
$$;

revoke all on function public.set_card_start(uuid, date) from public, anon;
grant execute on function public.set_card_start(uuid, date) to authenticated;

-- History for titles and start dates, besides columns and due dates.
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

  if new.start_on is distinct from old.start_on then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (new.id, new.board_id, 'field_changed', 'start_on', old.start_on::text, new.start_on::text, me);
  end if;

  if new.title is distinct from old.title then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (new.id, new.board_id, 'field_changed', 'title', old.title, new.title, me);
  end if;

  return null;
end;
$$;

drop trigger cards_write_history on public.cards;
create trigger cards_write_history
  after insert or update of column_id, position, due_on, start_on, title on public.cards
  for each row execute function private.write_card_history();

-- Repeating cards ---------------------------------------------------------------------------

create type public.card_repeat as enum ('daily', 'weekdays', 'weekly');

alter table public.cards
  add column repeats public.card_repeat,
  -- A repeating card in a done column: the day it goes back, and the column it goes back to.
  add column comes_back_on date,
  add column comes_back_to uuid references public.board_columns (id) on delete set null;

create index cards_comes_back_on_idx on public.cards (comes_back_on) where comes_back_on is not null;
create index cards_comes_back_to_idx on public.cards (comes_back_to);

-- The next day a card that repeats by `rule` is due after `today`.
create function private.next_repeat(rule public.card_repeat, today date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case rule
    when 'daily' then today + 1
    when 'weekly' then today + 7
    -- Weekdays: Friday and Saturday go to Monday (isodow 5 → +3, 6 → +2).
    else today + case extract(isodow from today)::int when 5 then 3 when 6 then 2 else 1 end
  end;
$$;

-- Keeps a repeating card's way back: set when it lands in a done column, cleared when it leaves.
create function private.plan_card_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  arriving public.column_type;
  leaving public.column_type;
begin
  select c.type into arriving from public.board_columns c where c.id = new.column_id;
  if new.repeats is null or arriving <> 'done' then
    new.comes_back_on := null;
    new.comes_back_to := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    select c.type into leaving from public.board_columns c where c.id = old.column_id;
    if leaving = 'done' and old.comes_back_on is not null and old.repeats is not distinct from new.repeats then
      return new;
    end if;
    if leaving <> 'done' then
      new.comes_back_to := old.column_id;
    end if;
  end if;
  new.comes_back_on := private.next_repeat(new.repeats, private.board_today(new.board_id));
  return new;
end;
$$;

create trigger cards_plan_return
  before insert or update of column_id, repeats on public.cards
  for each row execute function private.plan_card_return();

-- Sets how `target_card` repeats, or stops it repeating when `rule` is null.
create function public.set_card_repeat(target_card uuid, rule public.card_repeat)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_card_board(target_card);
  update public.cards set repeats = rule, updated_at = now()
  where id = target_card and repeats is distinct from rule;
end;
$$;

revoke all on function public.set_card_repeat(uuid, public.card_repeat) from public, anon;
grant execute on function public.set_card_repeat(uuid, public.card_repeat) to authenticated;

-- Puts back every repeating card whose day has come, on the boards of `target_workspace` the
-- person may change (or only `target_board` when given): to the column it came from, or the
-- board's first to-do column, at the foot. Returns how many came back. Safe to call on every
-- page load: a card already back is left alone.
create function public.bring_back_repeating_cards(target_workspace uuid, target_board uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  one record;
  goes_to uuid;
  spot text;
  brought integer := 0;
begin
  perform private.require_sign_in();
  for one in
    select k.id, k.board_id, k.comes_back_to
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
    select max(k.position) into spot from public.cards k where k.column_id = goes_to;
    update public.cards
    set column_id = goes_to, position = private.position_between(spot, null), updated_at = now()
    where id = one.id;
    brought := brought + 1;
  end loop;
  return brought;
end;
$$;

revoke all on function public.bring_back_repeating_cards(uuid, uuid) from public, anon;
grant execute on function public.bring_back_repeating_cards(uuid, uuid) to authenticated;

-- Checklists --------------------------------------------------------------------------------

create table public.card_checklist_items (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  text text not null check (text = btrim(text) and char_length(text) between 1 and 200),
  done boolean not null default false,
  position integer not null,
  created_at timestamptz not null default now()
);

create index card_checklist_items_card_idx on public.card_checklist_items (card_id, position);
create index card_checklist_items_board_idx on public.card_checklist_items (board_id);

alter table public.card_checklist_items enable row level security;

create policy "people who can open a board read its checklists"
  on public.card_checklist_items for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_checklist_items from anon, authenticated;
grant select on public.card_checklist_items to authenticated;
grant all on public.card_checklist_items to service_role;

-- Adds an item to the foot of `target_card`'s checklist. Returns its id.
create function public.add_checklist_item(target_card uuid, item_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  clean text := btrim(coalesce(item_text, ''));
  new_item uuid;
begin
  if clean = '' then
    raise exception 'Write the item first.' using errcode = '22023';
  end if;
  if char_length(clean) > 200 then
    raise exception 'Keep a checklist item to 200 characters.' using errcode = '22023';
  end if;
  if (select count(*) from public.card_checklist_items i where i.card_id = target_card) >= 50 then
    raise exception 'A checklist can have up to 50 items.' using errcode = '22023';
  end if;
  insert into public.card_checklist_items (card_id, board_id, text, position)
  values (
    target_card, card_board, clean,
    coalesce((select max(i.position) from public.card_checklist_items i where i.card_id = target_card), 0) + 1
  )
  returning id into new_item;
  return new_item;
end;
$$;

revoke all on function public.add_checklist_item(uuid, text) from public, anon;
grant execute on function public.add_checklist_item(uuid, text) to authenticated;

-- The card of a checklist item the person may change, or a refusal written for people.
create function private.editable_item_card(target_item uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_card uuid;
begin
  select i.card_id into item_card from public.card_checklist_items i where i.id = target_item;
  if item_card is null then
    perform private.require_sign_in();
    raise exception 'That item doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.editable_card_board(item_card);
  return item_card;
end;
$$;

revoke all on function private.editable_item_card(uuid) from public;

-- Ticks or unticks a checklist item.
create function public.set_checklist_item_done(target_item uuid, is_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_item_card(target_item);
  update public.card_checklist_items set done = coalesce(is_done, false) where id = target_item;
end;
$$;

revoke all on function public.set_checklist_item_done(uuid, boolean) from public, anon;
grant execute on function public.set_checklist_item_done(uuid, boolean) to authenticated;

-- Removes a checklist item.
create function public.remove_checklist_item(target_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_item_card(target_item);
  delete from public.card_checklist_items where id = target_item;
end;
$$;

revoke all on function public.remove_checklist_item(uuid) from public, anon;
grant execute on function public.remove_checklist_item(uuid) to authenticated;

-- Links -------------------------------------------------------------------------------------

create table public.card_links (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  url text not null check (url ~ '^https?://[^\s]+$' and char_length(url) <= 2000),
  -- The page's or paper's title when one was found; empty when none was.
  title text not null default '' check (title = btrim(title) and char_length(title) <= 300),
  created_at timestamptz not null default now()
);

create index card_links_card_idx on public.card_links (card_id, created_at);
create index card_links_board_idx on public.card_links (board_id);

alter table public.card_links enable row level security;

create policy "people who can open a board read its links"
  on public.card_links for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_links from anon, authenticated;
grant select on public.card_links to authenticated;
grant all on public.card_links to service_role;

-- Adds a link to `target_card`. Returns its id.
create function public.add_card_link(target_card uuid, link_url text, link_title text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  clean_url text := btrim(coalesce(link_url, ''));
  clean_title text := left(btrim(coalesce(link_title, '')), 300);
  new_link uuid;
begin
  if clean_url !~ '^https?://[^\s]+$' or char_length(clean_url) > 2000 then
    raise exception 'That doesn''t look like a web link or a DOI.' using errcode = '22023';
  end if;
  if (select count(*) from public.card_links l where l.card_id = target_card) >= 30 then
    raise exception 'A card can have up to 30 links.' using errcode = '22023';
  end if;
  insert into public.card_links (card_id, board_id, url, title)
  values (target_card, card_board, clean_url, btrim(clean_title))
  returning id into new_link;
  return new_link;
end;
$$;

revoke all on function public.add_card_link(uuid, text, text) from public, anon;
grant execute on function public.add_card_link(uuid, text, text) to authenticated;

-- Removes a link.
create function public.remove_card_link(target_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  link_card uuid;
begin
  perform private.require_sign_in();
  select l.card_id into link_card from public.card_links l where l.id = target_link;
  if link_card is null then
    raise exception 'That link doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.editable_card_board(link_card);
  delete from public.card_links where id = target_link;
end;
$$;

revoke all on function public.remove_card_link(uuid) from public, anon;
grant execute on function public.remove_card_link(uuid) to authenticated;

-- Focus time --------------------------------------------------------------------------------

alter type public.card_event add value 'focused';

-- Logs `focus_minutes` of focus on `target_card`, in its history. Time is kept on the card;
-- nothing adds it up per person.
create function public.log_focus(target_card uuid, focus_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
begin
  if focus_minutes is null or focus_minutes < 1 or focus_minutes > 180 then
    raise exception 'A focus is between 1 and 180 minutes.' using errcode = '22023';
  end if;
  insert into public.card_history (card_id, board_id, event, field, new_value, actor_id)
  values (target_card, card_board, 'focused', 'minutes', focus_minutes::text, (select auth.uid()));
end;
$$;

revoke all on function public.log_focus(uuid, integer) from public, anon;
grant execute on function public.log_focus(uuid, integer) to authenticated;

-- My Day ------------------------------------------------------------------------------------

create table public.my_day_picks (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid not null references public.cards (id) on delete cascade,
  picked_on date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, picked_on, card_id)
);

create index my_day_picks_card_idx on public.my_day_picks (card_id);

alter table public.my_day_picks enable row level security;

create policy "people read their own picks"
  on public.my_day_picks for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.my_day_picks from anon, authenticated;
grant select on public.my_day_picks to authenticated;
grant all on public.my_day_picks to service_role;

-- Adds `target_card` to the person's My Day for today. My Day holds three.
create function public.pick_for_my_day(target_card uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  card_board uuid := private.editable_card_board(target_card);
  today date := private.board_today(card_board);
begin
  -- One pick at a time per person, so two quick picks can't both be the third.
  perform pg_advisory_xact_lock(hashtextextended('my_day:' || me::text, 0));
  if exists (
    select 1 from public.my_day_picks p
    where p.user_id = me and p.picked_on = today and p.card_id = target_card
  ) then
    return;
  end if;
  if (
    select count(*) from public.my_day_picks p
    join public.cards k on k.id = p.card_id
    where p.user_id = me and p.picked_on = today and k.archived_at is null
  ) >= 3 then
    raise exception 'My Day holds three. Take one off to add another.' using errcode = '22023';
  end if;
  insert into public.my_day_picks (user_id, card_id, picked_on) values (me, target_card, today);
end;
$$;

revoke all on function public.pick_for_my_day(uuid) from public, anon;
grant execute on function public.pick_for_my_day(uuid) to authenticated;

-- Takes `target_card` off the person's My Day for today.
create function public.unpick_from_my_day(target_card uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  delete from public.my_day_picks p
  where p.user_id = me
    and p.card_id = target_card
    and p.picked_on = (select private.board_today(k.board_id) from public.cards k where k.id = target_card);
end;
$$;

revoke all on function public.unpick_from_my_day(uuid) from public, anon;
grant execute on function public.unpick_from_my_day(uuid) to authenticated;
