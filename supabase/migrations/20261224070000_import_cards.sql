-- Bringing cards in from a spreadsheet: up to 500 at once, all of them or none.
--
-- The app reads the file and works out what each column means; what arrives here is cards. Each is
-- checked as if it had been made by hand. Nobody is told about cards given to them this way: a file
-- can hold hundreds, and one import should not leave someone hundreds of notifications.

-- As before, and quiet when the calling function asks (see private.write_field_history).
create or replace function private.tell_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  was uuid;
begin
  if tg_op = 'UPDATE' then
    was := old.assignee_id;
  end if;
  if new.assignee_id is not distinct from was then
    return null;
  end if;

  delete from public.notifications n
  where n.card_id = new.id and n.person_id = was and n.kind = 'assigned' and n.read_at is null;

  if coalesce(current_setting('commonboard.quiet', true), '') <> 'on'
    and new.assignee_id is distinct from me
    and private.person_can_open_board(new.assignee_id, new.board_id) then
    insert into public.notifications (person_id, kind, card_id, board_id, actor_id)
    values (new.assignee_id, 'assigned', new.id, new.board_id, me);
  end if;
  return null;
end;
$$;

-- `given` as a day, or null when it is blank. Refuses anything but a real day like 2026-12-24.
create function private.checked_day(given text)
returns date
language plpgsql
stable
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(given, ''));
begin
  if clean = '' then
    return null;
  end if;
  if clean !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(clean, 'date') then
    raise exception '"%" isn''t a day like 2026-12-24.', left(clean, 40) using errcode = '22023';
  end if;
  return clean::date;
end;
$$;

revoke all on function private.checked_day(text) from public;

-- Makes one card of `target_board` from `one`, described at import_cards, numbered `card_number`.
create function private.import_card(target_board uuid, one jsonb, card_number integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_title text := btrim(coalesce(one ->> 'title', ''));
  clean_notes text := btrim(coalesce(one ->> 'notes', ''));
  goes_to uuid;
  person uuid;
  starts date := private.checked_day(one ->> 'start_on');
  due date := private.checked_day(one ->> 'due_on');
  new_card uuid;
  item record;
  item_text text;
  label_name text;
  worn uuid;
begin
  if clean_title = '' then
    raise exception 'Give the card a title.' using errcode = '22023';
  end if;
  if char_length(clean_title) > 200 then
    raise exception 'Keep a card''s title to 200 characters.' using errcode = '22023';
  end if;
  if char_length(clean_notes) > 20000 then
    raise exception 'Notes can be up to 20,000 characters.' using errcode = '22023';
  end if;
  if one ->> 'column_id' is null then
    goes_to := private.first_column(target_board);
  else
    select c.id into goes_to
    from public.board_columns c
    where c.board_id = target_board and c.id::text = lower(one ->> 'column_id');
    if goes_to is null then
      raise exception 'That column doesn''t exist.' using errcode = 'P0002';
    end if;
  end if;
  if one ->> 'assignee_id' is not null then
    select bm.user_id into person
    from public.board_members bm
    where bm.board_id = target_board and bm.user_id::text = lower(one ->> 'assignee_id');
    if person is null then
      raise exception 'That person isn''t on this board.' using errcode = 'P0002';
    end if;
  end if;

  insert into public.cards (
    board_id, column_id, position, number, title, description,
    assignee_id, start_on, due_on, first_due_on, created_by
  )
  values (
    target_board,
    goes_to,
    private.position_between((select max(k.position) from public.cards k where k.column_id = goes_to), null),
    card_number,
    clean_title,
    clean_notes,
    person,
    starts,
    due,
    due,
    (select auth.uid())
  )
  returning id into new_card;

  if jsonb_array_length(coalesce(one -> 'checklist', '[]')) > 50 then
    raise exception 'A checklist can have up to 50 items.' using errcode = '22023';
  end if;
  for item in select i.value, i.n from jsonb_array_elements(coalesce(one -> 'checklist', '[]')) with ordinality as i (value, n) loop
    item_text := btrim(coalesce(item.value ->> 'text', ''));
    if item_text = '' then
      raise exception 'Write the item first.' using errcode = '22023';
    end if;
    if char_length(item_text) > 200 then
      raise exception 'Keep a checklist item to 200 characters.' using errcode = '22023';
    end if;
    insert into public.card_checklist_items (card_id, board_id, text, done, position)
    values (new_card, target_board, item_text, coalesce((item.value ->> 'done')::boolean, false), item.n);
  end loop;

  -- A label the board doesn't have yet is made, as when one is typed on a card.
  for label_name in select l.value from jsonb_array_elements_text(coalesce(one -> 'labels', '[]')) as l (value) loop
    select l.id into worn
    from public.board_labels l
    where l.board_id = target_board and lower(l.name) = lower(btrim(label_name));
    if worn is null then
      worn := private.make_label(target_board, label_name);
    end if;
    insert into public.card_labels (card_id, label_id, board_id)
    values (new_card, worn, target_board)
    on conflict do nothing;
  end loop;

  for item in select f.key, f.value from jsonb_each(coalesce(one -> 'fields', '{}')) as f loop
    if not exists (
      select 1 from public.board_fields f where f.board_id = target_board and f.id::text = lower(item.key)
    ) then
      raise exception 'That field doesn''t exist.' using errcode = 'P0002';
    end if;
    perform private.write_card_field(new_card, target_board, item.key::uuid, item.value);
  end loop;
  return new_card;
end;
$$;

revoke all on function private.import_card(uuid, jsonb, integer) from public;

-- Makes up to 500 cards on `target_board`, in order, each at the foot of its column. `new_cards` is
-- [{"title": text, "notes": text, "column_id": uuid, "start_on": "2026-12-24", "due_on": "2026-12-24",
-- "assignee_id": uuid, "labels": [name, ...], "checklist": [{"text": text, "done": boolean}, ...],
-- "fields": {"<field id>": value, ...}}, ...]. Only the title is needed; a card with no column goes to
-- the board's first to-do column. When one can't be made none are, and the refusal says which.
-- Returns their ids in the same order.
create function public.import_cards(target_board uuid, new_cards jsonb)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  how_many integer;
  first_number integer;
  one jsonb;
  n integer := 0;
  made uuid[] := '{}';
begin
  perform private.require_sign_in();
  if target_board is null or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(target_board) then
    raise exception 'You can view this board, so you can''t add cards to it.' using errcode = '55000';
  end if;
  if jsonb_typeof(new_cards) is distinct from 'array' or jsonb_array_length(new_cards) = 0 then
    raise exception 'There are no cards to bring in.' using errcode = '22023';
  end if;
  how_many := jsonb_array_length(new_cards);
  if how_many > 500 then
    raise exception 'Bring in up to 500 cards at a time.' using errcode = '22023';
  end if;

  perform set_config('commonboard.quiet', 'on', true);
  first_number := private.take_card_numbers(target_board, how_many);
  begin
    for one in select c.value from jsonb_array_elements(new_cards) with ordinality as c (value, n) order by c.n loop
      n := n + 1;
      made := made || private.import_card(target_board, one, first_number + n - 1);
    end loop;
  exception
    when sqlstate '22023' or sqlstate 'P0002' then
      raise exception 'Card %: %', n, sqlerrm using errcode = sqlstate;
  end;
  perform set_config('commonboard.quiet', '', true);
  return made;
end;
$$;

revoke all on function public.import_cards(uuid, jsonb) from public, anon;
grant execute on function public.import_cards(uuid, jsonb) to authenticated;
