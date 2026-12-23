-- Assigning a card: who is doing it, one person or nobody.
--
-- Two owners is nobody, so a card has at most one. The person must be on the card's board, as an
-- editor or a viewer; a workspace admin who only reaches the board isn't on it. The owner and
-- editors assign, like every other change to a card. Someone who comes off a board, by any road,
-- comes off its cards.

-- What a person is called on a board: the name they gave, or their email until they give one. Null
-- when their account is gone. Only the database's own functions call it.
create function private.person_label(person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), u.email)
  from auth.users u
  where u.id = person;
$$;

revoke all on function private.person_label(uuid) from public;

-- As before, and a change of assignee is written too. Like a column's name, the person's is kept as
-- it was then; it is null for nobody.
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

drop trigger cards_write_history on public.cards;
create trigger cards_write_history
  after insert or update of column_id, position, due_on, start_on, title, assignee_id on public.cards
  for each row execute function private.write_card_history();

-- Gives `target_card` to `person`, or to nobody when `person` is null. Someone who isn't on the
-- card's board is refused.
create function public.set_card_assignee(target_card uuid, person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
begin
  if person is not null then
    -- Locked, so they can't come off the board between this check and the assignment.
    perform 1 from public.board_members bm
    where bm.board_id = card_board and bm.user_id = person
    for key share;
    if not found then
      raise exception 'That person isn''t on this board.' using errcode = 'P0002';
    end if;
  end if;
  update public.cards set assignee_id = person, updated_at = now()
  where id = target_card and assignee_id is distinct from person;
end;
$$;

revoke all on function public.set_card_assignee(uuid, uuid) from public, anon;
grant execute on function public.set_card_assignee(uuid, uuid) to authenticated;

-- Someone who comes off a board (taken off, or leaving) comes off its cards, archived ones too.
-- When the whole board is going there is nothing to tidy.
create function private.unassign_on_leaving_board()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.boards b where b.id = old.board_id) then
    update public.cards set assignee_id = null, updated_at = now()
    where board_id = old.board_id and assignee_id = old.user_id;
  end if;
  return null;
end;
$$;

revoke all on function private.unassign_on_leaving_board() from public;

create trigger board_members_unassign_on_leaving
  after delete on public.board_members
  for each row execute function private.unassign_on_leaving_board();
