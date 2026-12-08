-- Every board has one of six pastel colours, which its cards wear on Home. A new board takes the
-- next colour in the order below, counting the boards its workspace already has, and existing
-- boards are given theirs the same way, in the order they were made.

create type public.board_colour as enum ('lavender', 'mint', 'peach', 'lime', 'sky', 'rose');

-- The colour of a workspace's board number `n` (counting from 0) in creation order.
create function private.nth_board_colour(n bigint)
returns public.board_colour
language sql
stable
set search_path = ''
as $$
  select (enum_range(null::public.board_colour))[(n % 6)::integer + 1];
$$;

revoke all on function private.nth_board_colour(bigint) from public;
grant execute on function private.nth_board_colour(bigint) to authenticated;

alter table public.boards add column colour public.board_colour;

update public.boards b
set colour = private.nth_board_colour(ordered.n)
from (
  select id, row_number() over (partition by workspace_id order by created_at, id) - 1 as n
  from public.boards
) ordered
where ordered.id = b.id;

alter table public.boards alter column colour set not null;

-- The same as before, except that the new board takes the workspace's next colour.
create or replace function public.create_board(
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
  new_colour public.board_colour;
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

  -- Counted across the whole workspace, including boards the creator isn't on.
  select private.nth_board_colour(count(*))
  into new_colour
  from public.boards b
  where b.workspace_id = target_workspace;

  -- A clash of random codes is rare; try again with a new one when it happens.
  loop
    begin
      insert into public.boards (workspace_id, code, name, icon, colour, created_by)
      values (
        target_workspace,
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        clean_name,
        clean_icon,
        new_colour,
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

-- Replaced by the version below, whose colour argument defaults to keeping the board's colour.
drop function public.update_board(uuid, text, text);

-- Renames `target_board`, sets its icon (null or blank for none) and, when one is given, its
-- colour: one of the six names.
create function public.update_board(
  target_board uuid,
  board_name text,
  board_icon text default null,
  board_colour text default null
)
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
  if board_colour is not null
    and board_colour not in (select unnest(enum_range(null::public.board_colour))::text) then
    raise exception 'Pick one of the six board colours.' using errcode = '22023';
  end if;

  update public.boards
  set name = clean_name,
      icon = clean_icon,
      colour = coalesce(board_colour::public.board_colour, colour)
  where id = target_board;
end;
$$;

revoke all on function public.update_board(uuid, text, text, text) from public, anon;
grant execute on function public.update_board(uuid, text, text, text) to authenticated;
