-- Files on a card.
--
-- A card keeps up to 20 files of up to 25 MB each. The bytes live in the private `card-files`
-- storage bucket at "<card id>/<file id>"; `card_files` holds what the card shows (name, size,
-- type) and where the bytes are. Anyone who can open a board can open its cards' files; anyone
-- who can change a card can add and remove them. Like links, adding or removing a file is not
-- written to the card's history.
--
-- How a file arrives: the app asks storage for a signed upload address (allowed only to people
-- who can change the card, by the insert policy below), the browser sends the bytes there, and
-- `add_card_file` then puts what actually arrived on the card. Nothing the browser says about
-- the file's size or type is kept: both are read from the stored object.

-- The bucket ----------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('card-files', 'card-files', false, 26214400);

-- The card a stored file belongs to, read from its path, "<card id>/<file id>". Null for any
-- other path, so the policies below refuse it.
create function private.card_of_file_path(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
  end;
$$;

revoke all on function private.card_of_file_path(text) from public;
grant execute on function private.card_of_file_path(text) to authenticated;

-- True when the signed-in person may open the card that `object_name` belongs to.
create function private.can_open_card_file(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cards k
    where k.id = private.card_of_file_path(object_name)
      and private.can_open_board(k.board_id)
  );
$$;

revoke all on function private.can_open_card_file(text) from public;
grant execute on function private.can_open_card_file(text) to authenticated;

-- True when the signed-in person may change the card that `object_name` belongs to.
create function private.can_change_card_file(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cards k
    where k.id = private.card_of_file_path(object_name)
      and k.archived_at is null
      and private.can_edit_board(k.board_id)
  );
$$;

revoke all on function private.can_change_card_file(text) from public;
grant execute on function private.can_change_card_file(text) to authenticated;

create policy "card files: people who can open the card read them"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'card-files' and private.can_open_card_file(name));

create policy "card files: people who can change the card add them"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'card-files' and private.can_change_card_file(name));

create policy "card files: people who can change the card remove them"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'card-files' and private.can_change_card_file(name));

-- What a card shows ---------------------------------------------------------------------------

create table public.card_files (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  -- The name it had on the person's computer: shown on the card, and given back on download.
  name text not null check (char_length(name) between 1 and 255),
  size_bytes bigint not null check (size_bytes >= 0),
  content_type text not null default '' check (char_length(content_type) <= 255),
  -- Where its bytes are in the card-files bucket: "<card id>/<file id>".
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

create index card_files_card_idx on public.card_files (card_id, created_at);
create index card_files_board_idx on public.card_files (board_id);

alter table public.card_files enable row level security;

create policy "people who can open a board read its files"
  on public.card_files for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_files from anon, authenticated;
grant select on public.card_files to authenticated;
grant all on public.card_files to service_role;

-- Puts the file stored at `file_path` on `target_card`, as `file_name`. The file must have
-- finished uploading to that card's folder. Returns its id; the same id again when it is
-- already on the card.
create function public.add_card_file(target_card uuid, file_path text, file_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  clean_name text := left(btrim(coalesce(file_name, '')), 255);
  stored jsonb;
  file_id uuid;
begin
  if private.card_of_file_path(file_path) is distinct from target_card then
    raise exception 'That file belongs to another card.' using errcode = '22023';
  end if;

  select f.id into file_id from public.card_files f where f.storage_path = file_path;
  if file_id is not null then
    return file_id;
  end if;

  select o.metadata into stored
  from storage.objects o
  where o.bucket_id = 'card-files' and o.name = file_path;
  if not found then
    raise exception 'That file didn''t finish uploading. Try again.' using errcode = '22023';
  end if;

  if (select count(*) from public.card_files f where f.card_id = target_card) >= 20 then
    raise exception 'A card can have up to 20 files.' using errcode = '22023';
  end if;

  insert into public.card_files (card_id, board_id, name, size_bytes, content_type, storage_path)
  values (
    target_card,
    card_board,
    case when clean_name = '' then 'File' else clean_name end,
    coalesce((stored ->> 'size')::bigint, 0),
    left(coalesce(stored ->> 'mimetype', ''), 255),
    file_path
  )
  returning id into file_id;
  return file_id;
end;
$$;

revoke all on function public.add_card_file(uuid, text, text) from public, anon;
grant execute on function public.add_card_file(uuid, text, text) to authenticated;

-- Takes a file off its card. Returns where its bytes are, for the app to delete them from
-- storage as the same person (the delete policy above).
create function public.remove_card_file(target_file uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  file_card uuid;
  file_path text;
begin
  perform private.require_sign_in();
  select f.card_id, f.storage_path into file_card, file_path
  from public.card_files f
  where f.id = target_file and private.can_open_board(f.board_id);
  if file_card is null then
    raise exception 'That file doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.editable_card_board(file_card);
  delete from public.card_files where id = target_file;
  return file_path;
end;
$$;

revoke all on function public.remove_card_file(uuid) from public, anon;
grant execute on function public.remove_card_file(uuid) to authenticated;
