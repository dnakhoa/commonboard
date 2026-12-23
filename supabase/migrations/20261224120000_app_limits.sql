-- What an app may do once someone has allowed it to work as them.
--
-- Supabase gives an allowed app (an AI agent, say) a token as good as the person's own session, so
-- row-level security lets it do all they can: share a board, archive it, remove a column. The app
-- could do that without going near CommonBoard's agent tools. So the database keeps the limits: an
-- app reads what the person can read, and calls only the functions the agent tools use. Everything
-- else is refused, functions added later included; a new agent tool adds what it calls to the list.
--
-- An app's token names it in `client_id`. A person's own session has none and is never stopped here.

-- PostgREST runs this as whoever is asking, signed out included, so it sits in a schema all of them
-- can use. The data API doesn't serve that schema.
create schema gate;
grant usage on schema gate to anon, authenticated, service_role;

create function gate.check_app_request()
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
    'close_day', 'reopen_day'
  ) then
    return;
  end if;

  raise exception 'An app can''t do that for you. Do it in CommonBoard.' using errcode = '42501';
end;
$$;

revoke all on function gate.check_app_request() from public;
grant execute on function gate.check_app_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'gate.check_app_request';
notify pgrst, 'reload config';

-- Files don't go through the data API. No agent tool opens, adds or removes one, so an app can't.
create policy "files: the person themselves, not an app they allowed"
  on storage.objects as restrictive for all
  to authenticated
  using (nullif((select auth.jwt()) ->> 'client_id', '') is null)
  with check (nullif((select auth.jwt()) ->> 'client_id', '') is null);

-- The token works at Supabase Auth too, where none of this is asked. With it an app could start
-- moving the account to an address of its own. CommonBoard has no way to change an address, so the
-- database refuses to start one; an administrator can still set it. (A password is never kept:
-- 20261208100300_no_passwords.sql.)
create function private.refuse_email_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'An account keeps the email address it was made with.' using errcode = '42501';
end;
$$;

revoke all on function private.refuse_email_change() from public;
grant execute on function private.refuse_email_change() to supabase_auth_admin;

create trigger users_refuse_email_change
  before update of email_change on auth.users
  for each row
  when (new.email_change <> '' and new.email_change is distinct from old.email_change)
  execute function private.refuse_email_change();
