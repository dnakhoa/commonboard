-- Shared boards: a board's people, what each may do, and invites by email.
--
-- A board is shared one board at a time, the way a document is: there are no team spaces. Its
-- owner is the person who made it (boards.created_by). Everyone else on it can edit its cards or
-- only view them. The owner alone changes the board itself (its name, icon, colour and columns)
-- and decides who stays on it. An editor may invite more people, as editors or viewers.
--
-- An invite to an email that already has an account puts that person on the board at once. An
-- email with no account waits in board_invites until its first sign-in, when it is claimed. The
-- person sees once who added them, until they dismiss it.

create type public.board_role as enum ('editor', 'viewer');

alter table public.board_members
  add column role public.board_role not null default 'editor',
  -- Who put them on the board. Null for the person who made it.
  add column added_by uuid references auth.users (id) on delete set null,
  -- When they dismissed the note saying who added them. Null until then.
  add column welcomed_at timestamptz;

create index board_members_added_by_idx on public.board_members (added_by);

create table public.board_invites (
  board_id uuid not null references public.boards (id) on delete cascade,
  -- Kept trimmed and in lower case, so one address has one invite per board.
  email text not null check (email = lower(btrim(email)) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  role public.board_role not null default 'editor',
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (board_id, email)
);

create index board_invites_email_idx on public.board_invites (email);
create index board_invites_invited_by_idx on public.board_invites (invited_by);

alter table public.board_invites enable row level security;

create policy "people who can open a board read its invites"
  on public.board_invites for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.board_invites from anon, authenticated;
grant select on public.board_invites to authenticated;
grant all on public.board_invites to service_role;

-- A shared board's cards read their days on its workspace's clock, so the people on a board read
-- that workspace's name and time zone too. They don't become its members.
create function private.is_on_a_board_in(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.board_members bm
    join public.boards b on b.id = bm.board_id
    where b.workspace_id = target_workspace
      and bm.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_on_a_board_in(uuid) from public;
grant execute on function private.is_on_a_board_in(uuid) to authenticated;

create policy "people on one of its boards read a workspace"
  on public.workspaces for select
  to authenticated
  using ((select private.is_on_a_board_in(id)));

-- Who may do what -----------------------------------------------------------------------------

-- True when the signed-in person owns the board: they made it, or they are an admin of its
-- workspace.
create function private.can_manage_board(target_board uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.boards b
    where b.id = target_board and b.created_by = (select auth.uid())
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

revoke all on function private.can_manage_board(uuid) from public;
grant execute on function private.can_manage_board(uuid) to authenticated;

-- Changing a board's cards now needs the owner or an editor: a viewer opens the board and
-- changes nothing. Every card write already goes through this check.
create or replace function private.can_edit_board(target_board uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_board(target_board)
  or exists (
    select 1 from public.board_members bm
    where bm.board_id = target_board
      and bm.user_id = (select auth.uid())
      and bm.role = 'editor'
  );
$$;

-- The column a column write touches, locked, when the signed-in person owns its board. Columns
-- are the board's shape, so only its owner changes them.
create or replace function private.editable_column_board(target_column uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  column_board uuid;
begin
  perform private.require_sign_in();
  select c.board_id into column_board from public.board_columns c where c.id = target_column;
  if column_board is null or not private.can_open_board(column_board) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(column_board) then
    raise exception 'Only the board''s owner can change its columns.' using errcode = '55000';
  end if;
  perform 1 from public.boards b where b.id = column_board for update;
  return column_board;
end;
$$;

-- Renaming a board, and its icon and colour, is the owner's.
create or replace function public.update_board(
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
    or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(target_board) then
    raise exception 'Only the board''s owner can rename it.' using errcode = '55000';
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

-- Adding a column is the owner's too.
create or replace function public.add_column(
  target_board uuid,
  column_name text,
  column_type public.column_type,
  before_column uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text;
  new_column uuid;
  ordered uuid[];
  at integer;
begin
  perform private.require_sign_in();
  if not exists (select 1 from public.boards b where b.id = target_board)
    or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(target_board) then
    raise exception 'Only the board''s owner can change its columns.' using errcode = '55000';
  end if;
  perform 1 from public.boards b where b.id = target_board for update;
  if column_type is null then
    raise exception 'Pick a type for the column.' using errcode = '22023';
  end if;
  if (select count(*) from public.board_columns c where c.board_id = target_board) >= 20 then
    raise exception 'A board can have up to 20 columns.' using errcode = '22023';
  end if;
  clean := private.checked_column_name(target_board, column_name, null);

  insert into public.board_columns (board_id, name, type, position)
  values (target_board, clean, column_type, 'z')
  returning id into new_column;

  ordered := array_remove(private.column_order(target_board), new_column);
  at := array_position(ordered, before_column);
  if at is null then
    ordered := ordered || new_column;
  else
    ordered := ordered[1:at - 1] || new_column || ordered[at:];
  end if;
  perform private.write_column_order(target_board, ordered);
  return new_column;
end;
$$;

-- Sharing -------------------------------------------------------------------------------------

-- Shares `target_board` with `invitee_email`. Returns 'added' when the email has an account (the
-- person is on the board now), 'invited' when it has none yet (they join at their first sign-in),
-- or 'already' when they are on it or invited already. The owner and editors may share.
create function public.share_board(
  target_board uuid,
  invitee_email text,
  invitee_role public.board_role default 'editor'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := lower(btrim(coalesce(invitee_email, '')));
  invitee uuid;
begin
  perform private.require_sign_in();
  if not exists (select 1 from public.boards b where b.id = target_board)
    or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(target_board) then
    raise exception 'You can view this board, so you can''t share it.' using errcode = '55000';
  end if;
  if clean !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  perform 1 from public.boards b where b.id = target_board for update;

  select u.id into invitee from auth.users u where lower(u.email) = clean limit 1;

  if invitee is not null then
    if exists (
      select 1 from public.board_members bm
      where bm.board_id = target_board and bm.user_id = invitee
    ) then
      return 'already';
    end if;
  elsif exists (
    select 1 from public.board_invites i where i.board_id = target_board and i.email = clean
  ) then
    return 'already';
  end if;

  if (select count(*) from public.board_members bm where bm.board_id = target_board)
    + (select count(*) from public.board_invites i where i.board_id = target_board) >= 50 then
    raise exception 'A board can have up to 50 people.' using errcode = '22023';
  end if;

  if invitee is not null then
    insert into public.board_members (board_id, user_id, role, added_by)
    values (target_board, invitee, coalesce(invitee_role, 'editor'), me);
    return 'added';
  end if;

  insert into public.board_invites (board_id, email, role, invited_by)
  values (target_board, clean, coalesce(invitee_role, 'editor'), me);
  return 'invited';
end;
$$;

revoke all on function public.share_board(uuid, text, public.board_role) from public, anon;
grant execute on function public.share_board(uuid, text, public.board_role) to authenticated;

-- Takes back an invite that hasn't been used. The owner and editors may.
create function public.cancel_board_invite(target_board uuid, invitee_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(target_board) then
    raise exception 'You can view this board, so you can''t change who''s on it.' using errcode = '55000';
  end if;
  delete from public.board_invites i
  where i.board_id = target_board and i.email = lower(btrim(coalesce(invitee_email, '')));
end;
$$;

revoke all on function public.cancel_board_invite(uuid, text) from public, anon;
grant execute on function public.cancel_board_invite(uuid, text) to authenticated;

-- Lets `person` edit the board's cards or only view them. The owner's.
create function public.set_board_role(target_board uuid, person uuid, new_role public.board_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(target_board) then
    raise exception 'Only the board''s owner can change what people can do.' using errcode = '55000';
  end if;
  if new_role is null then
    raise exception 'Pick Can edit or Can view.' using errcode = '22023';
  end if;
  if exists (select 1 from public.boards b where b.id = target_board and b.created_by = person) then
    raise exception 'The board''s owner can always edit it.' using errcode = '55000';
  end if;
  update public.board_members
  set role = new_role
  where board_id = target_board and user_id = person;
  if not found then
    raise exception 'That person isn''t on this board.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_board_role(uuid, uuid, public.board_role) from public, anon;
grant execute on function public.set_board_role(uuid, uuid, public.board_role) to authenticated;

-- Takes `person` off the board: the owner may take anyone else off, and anyone may leave. The
-- owner stays.
create function public.remove_from_board(target_board uuid, person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  perform private.require_sign_in();
  if not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if person is distinct from me and not private.can_manage_board(target_board) then
    raise exception 'Only the board''s owner can take people off it.' using errcode = '55000';
  end if;
  if exists (select 1 from public.boards b where b.id = target_board and b.created_by = person) then
    raise exception 'The board''s owner stays on it.' using errcode = '55000';
  end if;
  delete from public.board_members bm where bm.board_id = target_board and bm.user_id = person;
end;
$$;

revoke all on function public.remove_from_board(uuid, uuid) from public, anon;
grant execute on function public.remove_from_board(uuid, uuid) to authenticated;

-- Dismisses, for the signed-in person, the note saying who added them to `target_board`.
create function public.dismiss_board_welcome(target_board uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  update public.board_members
  set welcomed_at = coalesce(welcomed_at, now())
  where board_id = target_board and user_id = (select auth.uid());
end;
$$;

revoke all on function public.dismiss_board_welcome(uuid) from public, anon;
grant execute on function public.dismiss_board_welcome(uuid) to authenticated;

-- The people on `target_board`, or on every board the signed-in person can open when it's null:
-- their name (null until they give one), email, and what they may do. `added_by_name` and
-- `welcome_pending` are filled only on the signed-in person's own rows.
create function public.board_people(target_board uuid default null)
returns table (
  board_id uuid,
  person_id uuid,
  name text,
  email text,
  role text,
  joined_at timestamptz,
  is_me boolean,
  added_by_name text,
  welcome_pending boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    bm.board_id,
    bm.user_id,
    nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
    u.email,
    case when b.created_by = bm.user_id then 'owner' else bm.role::text end,
    bm.created_at,
    bm.user_id = (select auth.uid()),
    case when bm.user_id = (select auth.uid())
      then coalesce(nullif(btrim(a.raw_user_meta_data ->> 'display_name'), ''), a.email) end,
    bm.user_id = (select auth.uid()) and bm.added_by is not null and bm.welcomed_at is null
  from public.board_members bm
  join public.boards b on b.id = bm.board_id
  join auth.users u on u.id = bm.user_id
  left join auth.users a on a.id = bm.added_by
  where (target_board is null or bm.board_id = target_board)
    and private.can_open_board(bm.board_id)
  order by bm.board_id, (b.created_by = bm.user_id) desc, bm.created_at, bm.user_id;
$$;

revoke all on function public.board_people(uuid) from public, anon;
grant execute on function public.board_people(uuid) to authenticated;

-- Claiming invites ----------------------------------------------------------------------------

-- The app calls this on every signed-in visit. It now also puts the person on any board an
-- invite to their email is waiting for, then forgets those invites.
create or replace function public.ensure_my_workspace()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  my_email text := lower((select auth.jwt()) ->> 'email');
  browser_time_zone text := (select auth.jwt()) -> 'user_metadata' ->> 'time_zone';
  found_workspace uuid;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ensure_my_workspace:' || me::text, 0));

  if my_email is not null and exists (select 1 from public.board_invites i where i.email = my_email) then
    insert into public.board_members (board_id, user_id, role, added_by)
    select i.board_id, me, i.role, i.invited_by
    from public.board_invites i
    where i.email = my_email
    on conflict (board_id, user_id) do nothing;
    delete from public.board_invites i where i.email = my_email;
  end if;

  select m.workspace_id into found_workspace
  from public.workspace_members m
  where m.user_id = me
  order by m.created_at, m.workspace_id
  limit 1;

  if found_workspace is not null then
    return found_workspace;
  end if;

  insert into public.workspaces (name, created_by, time_zone)
  values (
    'My workspace',
    me,
    case when private.is_time_zone(browser_time_zone) then browser_time_zone else 'UTC' end
  )
  returning id into found_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (found_workspace, me, 'admin');

  return found_workspace;
end;
$$;

-- Home reaches shared boards ------------------------------------------------------------------
-- Someday and the day's done cards read "the person's boards": the boards in their workspace and
-- the boards shared with them. (Cards that come back are brought back when their board opens.)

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
          and h.event in ('created', 'moved', 'move_undone')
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

-- The day is read on the person's own workspace clock, whichever board the card is on.
create or replace function public.my_done_cards(target_workspace uuid, target_day date)
returns table (id uuid, title text)
language sql
stable
security invoker
set search_path = ''
as $$
  select k.id, k.title
  from (
    select h.card_id, min(h.happened_at) as first_at
    from public.card_history h
    join public.board_columns c on c.id = h.to_column_id and c.type = 'done'
    join public.boards b on b.id = c.board_id
    join public.workspaces w on w.id = target_workspace
    where (b.workspace_id = target_workspace or private.can_open_board(b.id))
      and h.actor_id = (select auth.uid())
      and h.event in ('created', 'moved')
      and (h.happened_at at time zone w.time_zone)::date = target_day
    group by h.card_id
  ) finished
  join public.cards k on k.id = finished.card_id
  where k.archived_at is null
  order by finished.first_at, k.id;
$$;
