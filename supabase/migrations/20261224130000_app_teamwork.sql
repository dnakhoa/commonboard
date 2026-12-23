-- Lets an allowed app do what the teamwork agent tools do: see who is on a board and what is new for
-- the person, read and write comments, give a card to someone, fill in custom fields, and make a card
-- from a template. The function is the one 20261224120000_app_limits.sql made, with those seven added.
--
-- Changing or deleting a comment, resolving a thread, marking news as read, and setting up a board's
-- fields and templates stay the person's own to do in CommonBoard.

create or replace function gate.check_app_request()
returns void
language plpgsql
set search_path = ''
as $$
declare
  path text := coalesce(current_setting('request.path', true), '');
begin
  if nullif(auth.jwt() ->> 'client_id', '') is null then
    return;
  end if;

  if path not like '/rpc/%' then
    if current_setting('request.method', true) in ('GET', 'HEAD') then
      return;
    end if;
  elsif substr(path, 6) in (
    -- Boards and columns
    'ensure_my_workspace', 'create_board', 'update_board', 'bring_back_repeating_cards',
    'add_column', 'update_column', 'set_column_limit',
    -- Cards
    'create_card', 'rename_card', 'move_card', 'undo_last_move', 'archive_card', 'restore_card',
    'set_card_due', 'set_card_start', 'set_card_repeat', 'set_card_notes',
    'add_card_label', 'remove_card_label', 'add_card_link', 'remove_card_link',
    'add_checklist_item', 'set_checklist_item_done', 'remove_checklist_item',
    -- The day
    'pick_for_my_day', 'unpick_from_my_day', 'send_to_someday', 'bring_to_today',
    'close_day', 'reopen_day',
    -- People, comments and fields
    'board_people', 'my_notifications', 'comments_on_card', 'add_comment',
    'set_card_assignee', 'set_card_field', 'create_card_from_template'
  ) then
    return;
  end if;

  raise exception 'An app can''t do that for you. Do it in CommonBoard.' using errcode = '42501';
end;
$$;
