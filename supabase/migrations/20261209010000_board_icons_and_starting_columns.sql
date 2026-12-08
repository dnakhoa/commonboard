-- A board can carry an icon (one emoji), and can start with columns of its creator's choosing
-- instead of the usual five, so a first board can begin as a reading list, a to-do list or a
-- project.

alter table public.boards
  add column icon text
  check (icon is null or (icon = btrim(icon) and char_length(icon) between 1 and 16));

-- Replaced by the version below, whose extra arguments default to the old behaviour, so a call
-- with only a workspace and a name still gets the usual five columns.
drop function public.create_board(uuid, text);

create function public.create_board(
  target_workspace uuid,
  board_name text,
  board_icon text default null,
  -- [{"name": "To read", "type": "todo"}, ...], left to right; null for the usual five.
  starting_columns jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean_name text := btrim(coalesce(board_name, ''));
  clean_icon text := nullif(btrim(coalesce(board_icon, '')), '');
  -- Order keys a0, a1, ... aZ, aa ... az sort byte-wise in this order and leave room around them.
  key_digits constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  wanted jsonb := coalesce(
    starting_columns,
    '[{"name": "To do", "type": "todo"},
      {"name": "Doing", "type": "doing"},
      {"name": "Waiting", "type": "waiting"},
      {"name": "Done", "type": "done"},
      {"name": "Not doing", "type": "set_aside"}]'::jsonb
  );
  one jsonb;
  column_name text;
  column_type text;
  new_board uuid;
  i integer;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = me
  ) then
    raise exception 'That workspace doesn''t exist.' using errcode = 'P0002';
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

  -- Check every column before writing anything, so a refusal leaves no half-made board.
  if jsonb_typeof(wanted) <> 'array' or jsonb_array_length(wanted) not between 1 and 12 then
    raise exception 'Give the board between 1 and 12 columns.' using errcode = '22023';
  end if;
  for one in select value from jsonb_array_elements(wanted) loop
    column_name := btrim(coalesce(one ->> 'name', ''));
    column_type := one ->> 'type';
    if column_name = '' or char_length(column_name) > 40 then
      raise exception 'Give every column a name of up to 40 characters.' using errcode = '22023';
    end if;
    if column_type is null
      or column_type not in (select unnest(enum_range(null::public.column_type))::text) then
      raise exception 'A column''s type must be to do, doing, waiting, done or set aside.'
        using errcode = '22023';
    end if;
  end loop;

  -- A clash of random codes is rare; try again with a new one when it happens.
  loop
    begin
      insert into public.boards (workspace_id, code, name, icon, created_by)
      values (
        target_workspace,
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        clean_name,
        clean_icon,
        me
      )
      returning id into new_board;
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;

  insert into public.board_members (board_id, user_id) values (new_board, me);

  i := 0;
  for one in select value from jsonb_array_elements(wanted) loop
    insert into public.board_columns (board_id, name, type, position)
    values (
      new_board,
      btrim(one ->> 'name'),
      (one ->> 'type')::public.column_type,
      'a' || substr(key_digits, i + 1, 1)
    );
    i := i + 1;
  end loop;

  return new_board;
end;
$$;

revoke all on function public.create_board(uuid, text, text, jsonb) from public, anon;
grant execute on function public.create_board(uuid, text, text, jsonb) to authenticated;
