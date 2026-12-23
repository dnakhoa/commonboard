-- Saved views: a name for a way of looking at a board. What a view shows is the query string the
-- address bar already holds, so a saved view opens exactly what its link would.
--
-- A view is its maker's own, or shared with everyone on the board. Anyone who can open the board
-- keeps views of their own; sharing one changes what everybody sees, so it takes the owner or an
-- editor. A shared view is its maker's to change, and its maker's or the board owner's to remove.

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  person_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  -- Without its "?". Empty for the board as it opens.
  query text not null default '' check (query !~ '[[:space:]#]' and query !~ '^[?]' and char_length(query) <= 2000),
  is_shared boolean not null default false,
  created_at timestamptz not null default now()
);

-- A person's own names on a board are each used once, and so are the shared ones.
create unique index saved_views_person_name_key on public.saved_views (board_id, person_id, lower(name));
create unique index saved_views_shared_name_key on public.saved_views (board_id, lower(name)) where is_shared;
create index saved_views_person_idx on public.saved_views (person_id);

alter table public.saved_views enable row level security;

create policy "people read a board's shared views and their own"
  on public.saved_views for select
  to authenticated
  using ((is_shared or person_id = (select auth.uid())) and (select private.can_open_board(board_id)));

revoke all on public.saved_views from anon, authenticated;
grant select on public.saved_views to authenticated;
grant all on public.saved_views to service_role;

-- Checks a view's name, its query and whether the person may share it, and writes it: a new one when
-- `target_view` is null. Returns its id.
create function private.write_view(
  target_board uuid,
  target_view uuid,
  view_name text,
  view_query text,
  shared boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean_name text := btrim(coalesce(view_name, ''));
  clean_query text := regexp_replace(btrim(coalesce(view_query, '')), '^[?]+', '');
  everyones boolean := coalesce(shared, false);
  written uuid;
begin
  if clean_name = '' then
    raise exception 'Give the view a name.' using errcode = '22023';
  end if;
  if char_length(clean_name) > 60 then
    raise exception 'Keep a view''s name to 60 characters.' using errcode = '22023';
  end if;
  if clean_query ~ '[[:space:]#]' or char_length(clean_query) > 2000 then
    raise exception 'That view can''t be saved: its link isn''t one the board makes.' using errcode = '22023';
  end if;
  if everyones and not private.can_edit_board(target_board) then
    raise exception 'You can view this board, so the views you save are your own.' using errcode = '55000';
  end if;
  -- One at a time per board, so two views can't take the same name.
  perform 1 from public.boards b where b.id = target_board for update;
  if exists (
    select 1 from public.saved_views v
    where v.board_id = target_board
      and lower(v.name) = lower(clean_name)
      and v.id is distinct from target_view
      and (v.person_id = me or (v.is_shared and everyones))
  ) then
    raise exception 'There''s already a view called "%".', clean_name using errcode = '22023';
  end if;

  if target_view is not null then
    update public.saved_views v
    set name = clean_name, query = clean_query, is_shared = everyones
    where v.id = target_view;
    return target_view;
  end if;
  if (select count(*) from public.saved_views v where v.board_id = target_board and v.person_id = me) >= 50 then
    raise exception 'You can save up to 50 views on a board.' using errcode = '22023';
  end if;
  insert into public.saved_views (board_id, person_id, name, query, is_shared)
  values (target_board, me, clean_name, clean_query, everyones)
  returning id into written;
  return written;
end;
$$;

revoke all on function private.write_view(uuid, uuid, text, text, boolean) from public;

-- Saves a view of `target_board` for the signed-in person, or for everyone on the board when
-- `shared`. Returns its id.
create function public.save_view(target_board uuid, view_name text, view_query text, shared boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  if target_board is null or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  return private.write_view(target_board, null, view_name, view_query, shared);
end;
$$;

revoke all on function public.save_view(uuid, text, text, boolean) from public, anon;
grant execute on function public.save_view(uuid, text, text, boolean) to authenticated;

-- A view the person can see, or a refusal written for people.
create function private.visible_view(target_view uuid)
returns public.saved_views
language plpgsql
security definer
set search_path = ''
as $$
declare
  seen public.saved_views%rowtype;
begin
  perform private.require_sign_in();
  select v.* into seen
  from public.saved_views v
  where v.id = target_view and (v.is_shared or v.person_id = (select auth.uid()));
  if seen.id is null or not private.can_open_board(seen.board_id) then
    raise exception 'That view doesn''t exist.' using errcode = 'P0002';
  end if;
  return seen;
end;
$$;

revoke all on function private.visible_view(uuid) from public;

-- Renames one of the person's own views, sets what it shows, and shares it or takes it back.
create function public.update_view(target_view uuid, view_name text, view_query text, shared boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seen public.saved_views%rowtype := private.visible_view(target_view);
begin
  if seen.person_id <> (select auth.uid()) then
    raise exception 'Only the person who saved a view can change it.' using errcode = '55000';
  end if;
  perform private.write_view(seen.board_id, target_view, view_name, view_query, shared);
end;
$$;

revoke all on function public.update_view(uuid, text, text, boolean) from public, anon;
grant execute on function public.update_view(uuid, text, text, boolean) to authenticated;

-- Removes a view: the person's own, or any shared one on a board they own.
create function public.remove_view(target_view uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seen public.saved_views%rowtype := private.visible_view(target_view);
begin
  if seen.person_id <> (select auth.uid()) and not private.can_manage_board(seen.board_id) then
    raise exception 'Only the person who saved a view, or the board''s owner, can remove it.' using errcode = '55000';
  end if;
  delete from public.saved_views v where v.id = target_view;
end;
$$;

revoke all on function public.remove_view(uuid) from public, anon;
grant execute on function public.remove_view(uuid) to authenticated;

-- The views the signed-in person sees on `target_board`, oldest first: the shared ones and their
-- own. Row-level security decides, as in their own reads.
create function public.views_on_board(target_board uuid)
returns table (id uuid, name text, query text, is_shared boolean, is_mine boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.id, v.name, v.query, v.is_shared, v.person_id = (select auth.uid())
  from public.saved_views v
  where v.board_id = target_board
  order by v.created_at, v.id;
$$;

revoke all on function public.views_on_board(uuid) from public, anon;
grant execute on function public.views_on_board(uuid) to authenticated;
