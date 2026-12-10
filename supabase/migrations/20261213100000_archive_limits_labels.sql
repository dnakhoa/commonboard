-- Archive and restore cards and boards, set a column's card limit, and give boards labels that
-- cards wear and the board can be filtered by.
--
-- Who may do what follows the shared boards migration: the owner changes the board itself
-- (archiving it, its column limits, its labels); the owner and editors change its cards
-- (archiving one, putting labels on it, and making a label from a card by naming it).

-- Archiving a card ------------------------------------------------------------------------

-- Takes `target_card` off its board. It keeps its column and place, so a restore puts it back
-- where it was, and its history says when it went.
create function public.archive_card(target_card uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
begin
  update public.cards set archived_at = now() where id = target_card;
  insert into public.card_history (card_id, board_id, event, actor_id)
  values (target_card, card_board, 'archived', (select auth.uid()));
end;
$$;

revoke all on function public.archive_card(uuid) from public, anon;
grant execute on function public.archive_card(uuid) to authenticated;

-- Puts an archived card back in its column, where it was. Restoring a card that isn't archived
-- does nothing.
create function public.restore_card(target_card uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid;
  was timestamptz;
begin
  perform private.require_sign_in();
  select k.board_id, k.archived_at into card_board, was
  from public.cards k
  where k.id = target_card
  for update;
  if card_board is null or not private.can_edit_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;
  if was is null then
    return;
  end if;

  update public.cards set archived_at = null where id = target_card;
  insert into public.card_history (card_id, board_id, event, actor_id)
  values (target_card, card_board, 'restored', (select auth.uid()));
end;
$$;

revoke all on function public.restore_card(uuid) from public, anon;
grant execute on function public.restore_card(uuid) to authenticated;

-- Archiving a board -----------------------------------------------------------------------

-- An archived board leaves the sidebar, Home, List, Calendar and search; the Boards page keeps
-- it, to bring back. Its cards are left as they are, so a restore brings the board back whole.
alter table public.boards add column archived_at timestamptz;

create function public.archive_board(target_board uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if target_board is null or not private.can_manage_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  update public.boards set archived_at = coalesce(archived_at, now()) where id = target_board;
end;
$$;

revoke all on function public.archive_board(uuid) from public, anon;
grant execute on function public.archive_board(uuid) to authenticated;

create function public.restore_board(target_board uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if target_board is null or not private.can_manage_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  update public.boards set archived_at = null where id = target_board;
end;
$$;

revoke all on function public.restore_board(uuid) from public, anon;
grant execute on function public.restore_board(uuid) to authenticated;

-- Column limits ---------------------------------------------------------------------------

-- Sets how many cards `target_column` should hold, or takes the limit off with null. The limit
-- is a warning shown on the board, never enforced.
create function public.set_column_limit(target_column uuid, new_limit integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid := private.editable_column_board(target_column);
begin
  if new_limit is not null and (new_limit < 1 or new_limit > 999) then
    raise exception 'A limit is a whole number from 1 to 999.' using errcode = '22023';
  end if;
  update public.board_columns c set card_limit = new_limit
  where c.id = target_column and c.board_id = column_board;
end;
$$;

revoke all on function public.set_column_limit(uuid, integer) from public, anon;
grant execute on function public.set_column_limit(uuid, integer) to authenticated;

-- Labels ----------------------------------------------------------------------------------

-- A board's labels. Each is a name, unique on its board whatever its case, and one of the six
-- board colours.
create table public.board_labels (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  colour public.board_colour not null,
  created_at timestamptz not null default now()
);

create unique index board_labels_board_name_idx on public.board_labels (board_id, lower(name));
-- Lets card_labels say its label is on the card's board.
create unique index board_labels_id_board_idx on public.board_labels (id, board_id);

alter table public.board_labels enable row level security;

create policy "people who can open a board read its labels"
  on public.board_labels for select
  to authenticated
  using ((select private.can_open_board(board_id)));

grant select on public.board_labels to authenticated;

-- Which labels each card wears. A label and its card are always on the same board.
alter table public.cards add constraint cards_id_board_id_key unique (id, board_id);

create table public.card_labels (
  card_id uuid not null,
  label_id uuid not null,
  board_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (card_id, label_id),
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade,
  foreign key (label_id, board_id) references public.board_labels (id, board_id) on delete cascade
);

create index card_labels_label_idx on public.card_labels (label_id, board_id);
create index card_labels_board_idx on public.card_labels (board_id);

alter table public.card_labels enable row level security;

create policy "people who can open a board read its cards' labels"
  on public.card_labels for select
  to authenticated
  using ((select private.can_open_board(board_id)));

grant select on public.card_labels to authenticated;

-- Checks a label name, and that no other label on the board has it. Returns it trimmed.
create function private.checked_label_name(target_board uuid, label_name text, except_label uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(label_name, ''));
begin
  if clean = '' then
    raise exception 'Give the label a name.' using errcode = '22023';
  end if;
  if char_length(clean) > 40 then
    raise exception 'Keep a label to 40 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.board_labels l
    where l.board_id = target_board
      and lower(l.name) = lower(clean)
      and l.id is distinct from except_label
  ) then
    raise exception 'This board already has a label called %.', clean using errcode = '22023';
  end if;
  return clean;
end;
$$;

revoke all on function private.checked_label_name(uuid, text, uuid) from public;
grant execute on function private.checked_label_name(uuid, text, uuid) to authenticated;

-- Makes a label on `target_board`. It takes the next of the six colours, counting the labels
-- the board already has. Returns its id.
create function private.make_label(target_board uuid, label_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := private.checked_label_name(target_board, label_name);
  made uuid;
begin
  if (select count(*) from public.board_labels l where l.board_id = target_board) >= 50 then
    raise exception 'A board can have up to 50 labels.' using errcode = '22023';
  end if;
  insert into public.board_labels (board_id, name, colour)
  values (
    target_board,
    clean,
    private.nth_board_colour((select count(*) from public.board_labels l where l.board_id = target_board))
  )
  returning id into made;
  return made;
end;
$$;

revoke all on function private.make_label(uuid, text) from public;
grant execute on function private.make_label(uuid, text) to authenticated;

create function public.add_label(target_board uuid, label_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if target_board is null or not private.can_manage_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  perform 1 from public.boards b where b.id = target_board for update;
  return private.make_label(target_board, label_name);
end;
$$;

revoke all on function public.add_label(uuid, text) from public, anon;
grant execute on function public.add_label(uuid, text) to authenticated;

-- The board of a label the person may change, or a refusal written for people. Locks the board.
create function private.editable_label_board(target_label uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  label_board uuid;
begin
  perform private.require_sign_in();
  select l.board_id into label_board from public.board_labels l where l.id = target_label;
  if label_board is null or not private.can_manage_board(label_board) then
    raise exception 'That label doesn''t exist.' using errcode = 'P0002';
  end if;
  perform 1 from public.boards b where b.id = label_board for update;
  return label_board;
end;
$$;

revoke all on function private.editable_label_board(uuid) from public;
grant execute on function private.editable_label_board(uuid) to authenticated;

-- Renames a label and sets its colour.
create function public.update_label(target_label uuid, label_name text, label_colour public.board_colour)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  label_board uuid := private.editable_label_board(target_label);
begin
  if label_colour is null then
    raise exception 'Pick one of the six board colours.' using errcode = '22023';
  end if;
  update public.board_labels
  set name = private.checked_label_name(label_board, label_name, target_label), colour = label_colour
  where id = target_label;
end;
$$;

revoke all on function public.update_label(uuid, text, public.board_colour) from public, anon;
grant execute on function public.update_label(uuid, text, public.board_colour) to authenticated;

-- Removes a label from the board and from every card that wore it.
create function public.remove_label(target_label uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_label_board(target_label);
  delete from public.board_labels where id = target_label;
end;
$$;

revoke all on function public.remove_label(uuid) from public, anon;
grant execute on function public.remove_label(uuid) to authenticated;

-- Puts a label on `target_card`: `target_label` when given, otherwise the board's label called
-- `label_name`, made when the board has none by that name. Returns the label's id.
create function public.add_card_label(target_card uuid, target_label uuid default null, label_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  chosen uuid := target_label;
begin
  if chosen is not null then
    if not exists (select 1 from public.board_labels l where l.id = chosen and l.board_id = card_board) then
      raise exception 'That label doesn''t exist.' using errcode = 'P0002';
    end if;
  else
    perform 1 from public.boards b where b.id = card_board for update;
    select l.id into chosen
    from public.board_labels l
    where l.board_id = card_board and lower(l.name) = lower(btrim(coalesce(label_name, '')));
    if chosen is null then
      chosen := private.make_label(card_board, label_name);
    end if;
  end if;

  insert into public.card_labels (card_id, label_id, board_id)
  values (target_card, chosen, card_board)
  on conflict do nothing;
  return chosen;
end;
$$;

revoke all on function public.add_card_label(uuid, uuid, text) from public, anon;
grant execute on function public.add_card_label(uuid, uuid, text) to authenticated;

-- Takes a label off `target_card`. The label stays on the board.
create function public.remove_card_label(target_card uuid, target_label uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_card_board(target_card);
  delete from public.card_labels where card_id = target_card and label_id = target_label;
end;
$$;

revoke all on function public.remove_card_label(uuid, uuid) from public, anon;
grant execute on function public.remove_card_label(uuid, uuid) to authenticated;
