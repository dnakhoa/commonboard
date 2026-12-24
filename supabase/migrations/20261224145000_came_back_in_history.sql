-- A repeating card comes back because its day came, whoever happens to open the board first. Its
-- history used to say that person moved it. Now it says the card came back, and names nobody.
--
-- What is already written stays as it is.

alter type public.card_event add value 'came_back';

-- As before, but for a card on its way back (bring_back_repeating_cards says so): that is one line,
-- by nobody. The due day and start day that move on with it are part of coming back.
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
  by_itself boolean := move_event::text = 'came_back';
begin
  if by_itself then
    me := null;
  end if;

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

  if new.due_on is distinct from old.due_on and not by_itself then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (new.id, new.board_id, 'field_changed', 'due_on', old.due_on::text, new.due_on::text, me);
  end if;

  if new.start_on is distinct from old.start_on and not by_itself then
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
