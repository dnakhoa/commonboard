-- Moving a card to another board the person can edit.
--
-- The card lands at the foot of the matching column: one of the same type, by the same name if there
-- is one, else the leftmost of that type. It keeps its notes, checklist, links, files, comments,
-- days and history, and takes the next number on its new board. Labels are matched by name; custom
-- fields by name and type, a choice by its option's name. Its assignee, and people in its fields,
-- come along when they are on the new board. Whatever can't come along is given back to the caller to
-- say so, and a field value left behind is kept in the card's history.
--
-- The move is its own kind of event, written by the history trigger like any other. Undoing a move
-- never crosses boards: undo_last_move looks only at moves between columns, and finds the card is
-- no longer where that move left it.

alter type public.card_event add value 'moved_board';

-- As before, and a change of board is written as moved_board, with the columns it left and reached
-- and, as the old and new values of 'board', the boards' names as they were then.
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

  if new.board_id is distinct from old.board_id then
    insert into public.card_history (
      card_id, board_id, event,
      from_column_id, from_column_name, from_position,
      to_column_id, to_column_name, to_position,
      field, old_value, new_value,
      actor_id
    )
    select new.id, new.board_id, 'moved_board',
      old.column_id, f.name, old.position,
      new.column_id, t.name, new.position,
      'board', fb.name, tb.name,
      me
    from public.board_columns f
    join public.boards fb on fb.id = f.board_id,
      public.board_columns t
    join public.boards tb on tb.id = t.board_id
    where f.id = old.column_id and t.id = new.column_id;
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

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (
      new.id, new.board_id, 'field_changed', 'assignee',
      private.person_label(old.assignee_id), private.person_label(new.assignee_id), me
    );
  end if;

  return null;
end;
$$;

-- Moves `target_card` to `target_board`. Returns where it landed and what stayed behind:
-- `column_matched` is false when the new board has no column of the card's type, and the card went to
-- its first to-do column (or its leftmost) instead; `left_labels` the names of the labels the new
-- board doesn't have; `left_fields` [{"name": text, "value": text}, ...]; `left_assignee` the name of
-- the person who isn't on it.
create function public.move_card_to_board(target_card uuid, target_board uuid)
returns table (
  board_code text,
  column_id uuid,
  column_name text,
  card_number integer,
  column_matched boolean,
  left_labels text[],
  left_fields jsonb,
  left_assignee text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  from_board uuid;
  card public.cards%rowtype;
  was public.board_columns%rowtype;
  lands public.board_columns%rowtype;
  board_archived timestamptz;
  kept_labels uuid[];
  kept_fields jsonb;
  one record;
begin
  perform private.require_sign_in();
  select k.board_id into from_board from public.cards k where k.id = target_card and k.archived_at is null;
  if from_board is null or not private.can_edit_board(from_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;
  select b.code, b.archived_at into board_code, board_archived from public.boards b where b.id = target_board;
  if board_code is null or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(target_board) then
    raise exception 'You can view that board, so you can''t move a card to it.' using errcode = '55000';
  end if;
  if target_board = from_board then
    raise exception 'The card is already on that board.' using errcode = '22023';
  end if;
  if board_archived is not null then
    raise exception 'That board is archived. Restore it first.' using errcode = '55000';
  end if;

  -- Both boards, always in the same order, so two moves can't wait for each other.
  perform 1 from public.boards b where b.id in (from_board, target_board) order by b.id for update;
  if private.editable_card_board(target_card) is distinct from from_board then
    raise exception 'This card has just moved to another board.' using errcode = '55000';
  end if;

  select k.* into card from public.cards k where k.id = target_card;
  select c.* into was from public.board_columns c where c.id = card.column_id;
  select c.* into lands
  from public.board_columns c
  where c.board_id = target_board and c.type = was.type
  order by (lower(c.name) = lower(was.name)) desc, c.position, c.id
  limit 1;
  column_matched := lands.id is not null;
  if not column_matched then
    select c.* into lands from public.board_columns c where c.id = private.first_column(target_board);
  end if;
  column_id := lands.id;
  column_name := lands.name;

  -- What has a match on the new board, and what doesn't.
  select
    coalesce(array_agg(there.id) filter (where there.id is not null), '{}'),
    coalesce(array_agg(l.name order by l.name) filter (where there.id is null), '{}')
  into kept_labels, left_labels
  from public.card_labels worn
  join public.board_labels l on l.id = worn.label_id
  left join public.board_labels there on there.board_id = target_board and lower(there.name) = lower(l.name)
  where worn.card_id = target_card;

  with held as (
    select
      f.name,
      f.position,
      private.field_value_label(v) as label,
      there.id as goes_to,
      case v.type
        when 'number' then to_jsonb(v.number_value)
        when 'date' then to_jsonb(to_char(v.date_value, 'YYYY-MM-DD'))
        when 'choice' then (
          select to_jsonb(o.id) from public.board_field_options o
          where o.field_id = there.id
            and lower(o.name) = (select lower(mine.name) from public.board_field_options mine where mine.id = v.option_id)
        )
        when 'person' then (
          select to_jsonb(bm.user_id) from public.board_members bm
          where bm.board_id = target_board and bm.user_id = v.person_id
        )
        when 'checkbox' then 'true'::jsonb
        else to_jsonb(v.text_value)
      end as value
    from public.card_field_values v
    join public.board_fields f on f.id = v.field_id
    left join public.board_fields there
      on there.board_id = target_board and lower(there.name) = lower(f.name) and there.type = f.type
    where v.card_id = target_card
  )
  select
    coalesce(jsonb_object_agg(h.goes_to, h.value) filter (where h.goes_to is not null and h.value is not null), '{}'),
    coalesce(
      jsonb_agg(jsonb_build_object('name', h.name, 'value', h.label) order by h.position)
        filter (where h.goes_to is null or h.value is null),
      '[]'
    )
  into kept_fields, left_fields
  from held h;

  if card.assignee_id is not null and not exists (
    select 1 from public.board_members bm where bm.board_id = target_board and bm.user_id = card.assignee_id
  ) then
    left_assignee := private.person_label(card.assignee_id);
    card.assignee_id := null;
  end if;

  -- Labels and field values belong to the old board, so they come off before the card leaves it.
  -- This function tells their story below.
  perform set_config('commonboard.quiet', 'on', true);
  delete from public.card_labels worn where worn.card_id = target_card;
  delete from public.card_field_values v where v.card_id = target_card;

  -- Comments and notifications follow the card by their references. A finished card that lands in a
  -- done column keeps the day it was finished.
  card_number := private.take_card_numbers(target_board);
  update public.cards k
  set board_id = target_board,
      column_id = lands.id,
      position = private.position_between(
        (select max(other.position) from public.cards other where other.column_id = lands.id), null
      ),
      number = move_card_to_board.card_number,
      assignee_id = card.assignee_id,
      topic_id = null,
      updated_at = now()
  where k.id = target_card;
  -- The column a repeating card would go back to is on the old board; it goes to the first to-do one.
  update public.cards k set comes_back_to = null where k.id = target_card and k.comes_back_to is not null;

  update public.card_checklist_items i set board_id = target_board where i.card_id = target_card;
  update public.card_links l set board_id = target_board where l.card_id = target_card;
  update public.card_files f set board_id = target_board where f.card_id = target_card;
  update public.card_history h set board_id = target_board where h.card_id = target_card;

  insert into public.card_labels (card_id, label_id, board_id)
  select target_card, kept.id, target_board from unnest(kept_labels) as kept (id);
  for one in select e.key, e.value from jsonb_each(kept_fields) e loop
    perform private.write_card_field(target_card, target_board, one.key::uuid, one.value);
  end loop;
  perform set_config('commonboard.quiet', '', true);

  insert into public.card_history (card_id, board_id, event, field, field_name, old_value, actor_id)
  select target_card, target_board, 'field_changed', 'custom', gone.value ->> 'name', gone.value ->> 'value', (select auth.uid())
  from jsonb_array_elements(left_fields) gone;

  -- Someone who can't open the new board has no use for the card in their day.
  delete from public.my_day_picks p
  where p.card_id = target_card and not private.person_can_open_board(p.user_id, target_board);

  return next;
end;
$$;

revoke all on function public.move_card_to_board(uuid, uuid) from public, anon;
grant execute on function public.move_card_to_board(uuid, uuid) to authenticated;

-- As before, and a card moved here from another board arrived then. The new event is compared as
-- text, since it can't be used in the transaction that adds it.
create or replace function public.someday_cards(target_workspace uuid, how_many integer default 6)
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
          and h.event::text in ('created', 'moved', 'move_undone', 'moved_board')
      ), k.created_at) as arrived_at
    from public.cards k
    join public.board_columns c on c.id = k.column_id and c.type = 'set_aside'
    join public.boards b on b.id = k.board_id
    where (b.workspace_id = target_workspace or private.can_edit_board(b.id))
      and k.archived_at is null
  )
  select p.*, count(*) over () as total
  from parked p
  order by p.arrived_at desc, p.id
  limit greatest(how_many, 0);
$$;
