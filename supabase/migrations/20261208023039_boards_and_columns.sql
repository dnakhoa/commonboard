-- Boards, who may open them, and their columns.
--
-- A board belongs to a workspace. Board membership decides who may open it; workspace admins
-- reach every board in their workspace. A person who can't open a board sees nothing of it, the
-- same as for a board that doesn't exist.
--
-- Each column has a type that gives its cards their meaning, whatever the column is called.
-- No table here is writable through the Data API; writes go through the functions below.

create type public.column_type as enum ('todo', 'doing', 'waiting', 'done', 'set_aside');

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Short random code that identifies the board in its link (/b/<name>-<code>).
  code text not null unique check (code ~ '^[a-z0-9]{8}$'),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index boards_workspace_id_idx on public.boards (workspace_id);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

create index board_members_user_id_idx on public.board_members (user_id);

create table public.board_columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  type public.column_type not null,
  -- Fractional order key: columns sort by it byte-wise, so a reorder rewrites one row.
  position text collate "C" not null check (position <> ''),
  -- How many cards the column should hold. Shown as a warning, never enforced.
  card_limit integer check (card_limit > 0),
  created_at timestamptz not null default now()
);

-- One name per board, ignoring case. Also serves lookups by board.
create unique index board_columns_board_name_key on public.board_columns (board_id, lower(name));
create index board_columns_board_position_idx on public.board_columns (board_id, position);

-- True when the signed-in person may open the board: they are on it, or they are an admin of
-- its workspace. Security definer so policies can use it without recursing into each other.
create function private.can_open_board(target_board uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.board_members bm
    where bm.board_id = target_board
      and bm.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.boards b
    join public.workspace_members m on m.workspace_id = b.workspace_id
    where b.id = target_board
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
  );
$$;

revoke all on function private.can_open_board(uuid) from public;
grant execute on function private.can_open_board(uuid) to authenticated;

alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.board_columns enable row level security;

create policy "people who can open a board read it"
  on public.boards for select
  to authenticated
  using ((select private.can_open_board(id)));

create policy "people who can open a board read its members"
  on public.board_members for select
  to authenticated
  using ((select private.can_open_board(board_id)));

create policy "people who can open a board read its columns"
  on public.board_columns for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.boards, public.board_members, public.board_columns from anon, authenticated;
grant select on public.boards, public.board_members, public.board_columns to authenticated;
grant all on public.boards, public.board_members, public.board_columns to service_role;

-- Creates a board in a workspace the signed-in person belongs to, with them on it and the five
-- starting columns. Returns the new board's id. A workspace the person isn't in gets the same
-- refusal as one that doesn't exist.
create function public.create_board(target_workspace uuid, board_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean_name text := btrim(coalesce(board_name, ''));
  new_board uuid;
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

  -- A clash of random codes is rare; try again with a new one when it happens.
  loop
    begin
      insert into public.boards (workspace_id, code, name, created_by)
      values (
        target_workspace,
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
        clean_name,
        me
      )
      returning id into new_board;
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;

  insert into public.board_members (board_id, user_id) values (new_board, me);

  -- Order keys a0..a4 sort in this order and leave room before, between and after.
  insert into public.board_columns (board_id, name, type, position)
  values
    (new_board, 'To do', 'todo', 'a0'),
    (new_board, 'Doing', 'doing', 'a1'),
    (new_board, 'Waiting', 'waiting', 'a2'),
    (new_board, 'Done', 'done', 'a3'),
    (new_board, 'Not doing', 'set_aside', 'a4');

  return new_board;
end;
$$;

revoke all on function public.create_board(uuid, text) from public, anon;
grant execute on function public.create_board(uuid, text) to authenticated;
