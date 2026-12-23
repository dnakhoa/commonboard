-- Comments on a card, in threads one level deep, and the people they mention.
--
-- Everyone who can open a board can read its cards' comments and add their own, viewers included:
-- a comment is a person speaking, not a change to the card. Only its writer edits a comment; its
-- writer or the board's owner deletes it. A thread is resolved, and reopened, by the owner, an
-- editor or whoever started it. A comment is plain text. An archived card takes no new comments and
-- no changes to the ones it has.
--
-- The people a comment mentions are kept beside it as references, chosen when it is written, so
-- nothing has to be read back out of its text. Like links and files, comments are not written to the
-- card's history.

create table public.card_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null,
  board_id uuid not null,
  -- The comment that started the thread; null for that comment itself.
  parent_id uuid,
  -- Null once the writer's account is gone, or the comment is deleted.
  author_id uuid references auth.users (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  -- When its text last changed. Null while it reads as first written.
  edited_at timestamptz,
  -- A deleted comment that still has replies stays as an empty place at the head of its thread.
  deleted_at timestamptz,
  -- Kept on the thread's first comment only.
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  constraint card_comments_body_length check (
    case when deleted_at is null then char_length(body) between 1 and 5000 else body = '' end
  ),
  constraint card_comments_thread_resolved check (parent_id is null or resolved_at is null),
  constraint card_comments_id_card_id_key unique (id, card_id),
  constraint card_comments_id_board_id_key unique (id, board_id),
  -- A comment goes where its card goes, and a reply is always on its thread's card.
  foreign key (card_id, board_id) references public.cards (id, board_id) on update cascade on delete cascade,
  foreign key (parent_id, card_id) references public.card_comments (id, card_id) on delete cascade
);

create index card_comments_card_idx on public.card_comments (card_id, created_at);
create index card_comments_parent_idx on public.card_comments (parent_id);
create index card_comments_author_idx on public.card_comments (author_id);
create index card_comments_resolved_by_idx on public.card_comments (resolved_by);

alter table public.card_comments enable row level security;

create policy "people who can open a board read its comments"
  on public.card_comments for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_comments from anon, authenticated;
grant select on public.card_comments to authenticated;
grant all on public.card_comments to service_role;

create table public.card_comment_mentions (
  comment_id uuid not null,
  person_id uuid not null references auth.users (id) on delete cascade,
  board_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, person_id),
  foreign key (comment_id, board_id) references public.card_comments (id, board_id)
    on update cascade on delete cascade
);

create index card_comment_mentions_person_idx on public.card_comment_mentions (person_id);

alter table public.card_comment_mentions enable row level security;

create policy "people who can open a board read who its comments mention"
  on public.card_comment_mentions for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_comment_mentions from anon, authenticated;
grant select on public.card_comment_mentions to authenticated;
grant all on public.card_comment_mentions to service_role;

-- Checks --------------------------------------------------------------------------------------

-- The board of a card the person may comment on: one they can open that isn't archived. Refuses in
-- the same words as a card that doesn't exist, and keeps the card on its board meanwhile.
create function private.open_card_board(target_card uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid;
begin
  perform private.require_sign_in();
  select k.board_id into card_board
  from public.cards k
  where k.id = target_card and k.archived_at is null
  for key share;
  if card_board is null or not private.can_open_board(card_board) then
    raise exception 'That card doesn''t exist.' using errcode = 'P0002';
  end if;
  return card_board;
end;
$$;

revoke all on function private.open_card_board(uuid) from public;

-- A comment the person can reach, on a card that isn't archived, or a refusal written for people.
-- Locks its thread, so one change to a thread happens at a time.
create function private.reachable_comment(target_comment uuid)
returns public.card_comments
language plpgsql
security definer
set search_path = ''
as $$
declare
  thread uuid;
  reached public.card_comments%rowtype;
begin
  perform private.require_sign_in();
  select coalesce(c.parent_id, c.id) into thread from public.card_comments c where c.id = target_comment;
  perform 1 from public.card_comments c where c.id = thread for update;
  select c.* into reached
  from public.card_comments c
  join public.cards k on k.id = c.card_id and k.archived_at is null
  where c.id = target_comment;
  if reached.id is null or not private.can_open_board(reached.board_id) then
    raise exception 'That comment doesn''t exist.' using errcode = 'P0002';
  end if;
  return reached;
end;
$$;

revoke all on function private.reachable_comment(uuid) from public;

-- A comment's text, without the blank space around it.
create function private.checked_comment_text(comment_text text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(comment_text, ''), E' \t\r\n');
begin
  if clean = '' then
    raise exception 'Write the comment first.' using errcode = '22023';
  end if;
  if char_length(clean) > 5000 then
    raise exception 'A comment can be up to 5,000 characters.' using errcode = '22023';
  end if;
  return clean;
end;
$$;

revoke all on function private.checked_comment_text(text) from public;

-- Makes `mentioned` the people `target_comment` mentions. Anyone new must be on the board; someone
-- mentioned before who has left since stays mentioned while the list keeps them.
create function private.write_mentions(target_comment uuid, comment_board uuid, mentioned uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.card_comment_mentions m
  where m.comment_id = target_comment and not (m.person_id = any (mentioned));

  if exists (
    select 1
    from unnest(mentioned) as named (person)
    where not exists (
        select 1 from public.board_members bm where bm.board_id = comment_board and bm.user_id = named.person
      )
      and not exists (
        select 1 from public.card_comment_mentions m
        where m.comment_id = target_comment and m.person_id = named.person
      )
  ) then
    raise exception 'That person isn''t on this board.' using errcode = 'P0002';
  end if;

  insert into public.card_comment_mentions (comment_id, person_id, board_id)
  select distinct target_comment, named.person, comment_board
  from unnest(mentioned) as named (person)
  on conflict do nothing;
end;
$$;

revoke all on function private.write_mentions(uuid, uuid, uuid[]) from public;

-- Writing comments -----------------------------------------------------------------------------

-- Adds a comment to `target_card`, mentioning the people in `mentioned`. With `reply_to` it goes in
-- that comment's thread: a reply to a reply sits beside it, since threads are one level deep.
-- Returns its id.
create function public.add_comment(
  target_card uuid,
  comment_text text,
  reply_to uuid default null,
  mentioned uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.open_card_board(target_card);
  clean text := private.checked_comment_text(comment_text);
  answered public.card_comments%rowtype;
  new_comment uuid;
begin
  if reply_to is not null then
    answered := private.reachable_comment(reply_to);
    if answered.card_id <> target_card then
      raise exception 'That comment is on another card.' using errcode = '22023';
    end if;
  end if;

  insert into public.card_comments (card_id, board_id, parent_id, author_id, body)
  values (target_card, card_board, coalesce(answered.parent_id, answered.id), (select auth.uid()), clean)
  returning id into new_comment;
  perform private.write_mentions(new_comment, card_board, coalesce(mentioned, '{}'));
  return new_comment;
end;
$$;

revoke all on function public.add_comment(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.add_comment(uuid, text, uuid, uuid[]) to authenticated;

-- Rewrites the person's own comment. `mentioned` replaces the people it mentions; left null, they
-- stay as they are.
create function public.edit_comment(target_comment uuid, comment_text text, mentioned uuid[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  written public.card_comments%rowtype := private.reachable_comment(target_comment);
  clean text;
begin
  if written.deleted_at is not null then
    raise exception 'That comment doesn''t exist.' using errcode = 'P0002';
  end if;
  if written.author_id is distinct from (select auth.uid()) then
    raise exception 'Only the person who wrote a comment can change it.' using errcode = '55000';
  end if;
  clean := private.checked_comment_text(comment_text);
  update public.card_comments set body = clean, edited_at = now()
  where id = target_comment and body <> clean;
  if mentioned is not null then
    perform private.write_mentions(target_comment, written.board_id, mentioned);
  end if;
end;
$$;

revoke all on function public.edit_comment(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_comment(uuid, text, uuid[]) to authenticated;

-- Deletes a comment: the person's own, or any on a board they own. The first comment of a thread
-- with replies leaves an empty place, so other people's replies stay; that place goes with the last
-- of them.
create function public.delete_comment(target_comment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  written public.card_comments%rowtype := private.reachable_comment(target_comment);
begin
  if written.deleted_at is not null then
    raise exception 'That comment doesn''t exist.' using errcode = 'P0002';
  end if;
  if written.author_id is distinct from (select auth.uid()) and not private.can_manage_board(written.board_id) then
    raise exception 'Only the person who wrote a comment, or the board''s owner, can delete it.'
      using errcode = '55000';
  end if;

  if exists (select 1 from public.card_comments c where c.parent_id = target_comment) then
    delete from public.card_comment_mentions m where m.comment_id = target_comment;
    update public.card_comments
    set body = '', author_id = null, edited_at = null, deleted_at = now()
    where id = target_comment;
    return;
  end if;

  delete from public.card_comments where id = target_comment;
  delete from public.card_comments c
  where c.id = written.parent_id
    and c.deleted_at is not null
    and not exists (select 1 from public.card_comments r where r.parent_id = c.id);
end;
$$;

revoke all on function public.delete_comment(uuid) from public, anon;
grant execute on function public.delete_comment(uuid) to authenticated;

-- Resolves the thread `target_comment` is in, or reopens it: the owner, an editor or the person who
-- started the thread may. Resolving a resolved thread keeps the first time.
create function public.set_thread_resolved(target_comment uuid, is_resolved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  written public.card_comments%rowtype := private.reachable_comment(target_comment);
  thread uuid := coalesce(written.parent_id, written.id);
begin
  if not private.can_edit_board(written.board_id) and not exists (
    select 1 from public.card_comments c where c.id = thread and c.author_id = (select auth.uid())
  ) then
    raise exception 'You can view this board, so you can resolve only the threads you started.'
      using errcode = '55000';
  end if;
  if coalesce(is_resolved, false) then
    update public.card_comments set resolved_at = now(), resolved_by = (select auth.uid())
    where id = thread and resolved_at is null;
  else
    update public.card_comments set resolved_at = null, resolved_by = null
    where id = thread and resolved_at is not null;
  end if;
end;
$$;

revoke all on function public.set_thread_resolved(uuid, boolean) from public, anon;
grant execute on function public.set_thread_resolved(uuid, boolean) to authenticated;

-- Reading comments ------------------------------------------------------------------------------

-- The comments on `target_card`, oldest first, with the names of the people who wrote, resolved and
-- are mentioned in them: `mentions` is [{"id": uuid, "name": text}, ...]. A name still reads after
-- its person leaves the board. No rows when the person can't open the card's board.
create function public.comments_on_card(target_card uuid)
returns table (
  id uuid,
  parent_id uuid,
  author_id uuid,
  author_name text,
  is_mine boolean,
  body text,
  mentions jsonb,
  created_at timestamptz,
  edited_at timestamptz,
  is_deleted boolean,
  resolved_at timestamptz,
  resolved_by_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.parent_id,
    c.author_id,
    private.person_label(c.author_id),
    coalesce(c.author_id = (select auth.uid()), false),
    c.body,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', m.person_id, 'name', private.person_label(m.person_id))
        order by private.person_label(m.person_id), m.person_id)
      from public.card_comment_mentions m
      where m.comment_id = c.id
    ), '[]'),
    c.created_at,
    c.edited_at,
    c.deleted_at is not null,
    c.resolved_at,
    private.person_label(c.resolved_by)
  from public.card_comments c
  where c.card_id = target_card
    and (select private.can_open_board(k.board_id) from public.cards k where k.id = target_card)
  order by c.created_at, c.id;
$$;

revoke all on function public.comments_on_card(uuid) from public, anon;
grant execute on function public.comments_on_card(uuid) to authenticated;
