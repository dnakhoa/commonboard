-- Notifications: what happened on a board that a person would want to hear about. A card was given
-- to them, a comment mentioned them, someone replied in a thread they started, or someone commented
-- on a card that is theirs.
--
-- The database writes them, as it does a card's history, so they are right whichever path made the
-- change. Nobody hears about what they did themselves, each comment is heard once (as a mention
-- when it is one), and only people who can open the board are told. Each person reads and settles
-- their own and nobody else's. They stay inside the app: nothing is emailed.

create type public.notification_kind as enum ('assigned', 'mentioned', 'replied', 'commented');

create table public.notifications (
  id bigint generated always as identity primary key,
  -- Who hears about it.
  person_id uuid not null references auth.users (id) on delete cascade,
  kind public.notification_kind not null,
  card_id uuid not null,
  board_id uuid not null,
  -- The comment it is about; null for a card given to them.
  comment_id uuid references public.card_comments (id) on delete cascade,
  -- Who did it. Null once their account is gone.
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_comment_with_kind check ((kind = 'assigned') = (comment_id is null)),
  -- One comment is heard once by each person.
  constraint notifications_comment_id_person_id_key unique (comment_id, person_id),
  -- A notification goes where its card goes.
  foreign key (card_id, board_id) references public.cards (id, board_id) on update cascade on delete cascade
);

create index notifications_person_idx on public.notifications (person_id, id desc);
create index notifications_unread_idx on public.notifications (person_id) where read_at is null;
create index notifications_card_idx on public.notifications (card_id, board_id);
create index notifications_actor_idx on public.notifications (actor_id);

alter table public.notifications enable row level security;

-- Someone who has come off a board no longer sees what it told them.
create policy "people read their own notifications, on boards they can open"
  on public.notifications for select
  to authenticated
  using (person_id = (select auth.uid()) and (select private.can_open_board(board_id)));

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- Telling people --------------------------------------------------------------------------------

-- Whether `person` can open `target_board`: they are on it, or an admin of its workspace. Like
-- private.can_open_board, for someone other than the person signed in.
create function private.person_can_open_board(person uuid, target_board uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.board_members bm
    where bm.board_id = target_board and bm.user_id = person
  )
  or exists (
    select 1
    from public.boards b
    join public.workspace_members m on m.workspace_id = b.workspace_id
    where b.id = target_board and m.user_id = person and m.role = 'admin'
  );
$$;

revoke all on function private.person_can_open_board(uuid, uuid) from public;

-- A card given to someone tells them. Taken off them again before they read that, the note goes too.
create function private.tell_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  was uuid;
begin
  if tg_op = 'UPDATE' then
    was := old.assignee_id;
  end if;
  if new.assignee_id is not distinct from was then
    return null;
  end if;

  delete from public.notifications n
  where n.card_id = new.id and n.person_id = was and n.kind = 'assigned' and n.read_at is null;

  if new.assignee_id is distinct from me and private.person_can_open_board(new.assignee_id, new.board_id) then
    insert into public.notifications (person_id, kind, card_id, board_id, actor_id)
    values (new.assignee_id, 'assigned', new.id, new.board_id, me);
  end if;
  return null;
end;
$$;

revoke all on function private.tell_assignee() from public;

create trigger cards_tell_assignee
  after insert or update of assignee_id on public.cards
  for each row execute function private.tell_assignee();

-- A comment tells whoever started its thread, then whoever the card is given to.
create function private.tell_about_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (person_id, kind, card_id, board_id, comment_id, actor_id)
  select told.person, told.kind, new.card_id, new.board_id, new.id, new.author_id
  from (
    select c.author_id as person, 'replied'::public.notification_kind as kind, 1 as n
    from public.card_comments c
    where c.id = new.parent_id
    union all
    select k.assignee_id, 'commented', 2
    from public.cards k
    where k.id = new.card_id
  ) told
  where told.person is distinct from new.author_id
    and private.person_can_open_board(told.person, new.board_id)
  order by told.n
  on conflict (comment_id, person_id) do nothing;
  return null;
end;
$$;

revoke all on function private.tell_about_comment() from public;

create trigger card_comments_tell
  after insert on public.card_comments
  for each row execute function private.tell_about_comment();

-- A mention tells the person, in place of the plainer note the same comment may have left them. An
-- edit that adds a mention tells them then.
create function private.tell_mentioned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (person_id, kind, card_id, board_id, comment_id, actor_id)
  select new.person_id, 'mentioned', c.card_id, c.board_id, c.id, c.author_id
  from public.card_comments c
  where c.id = new.comment_id
    and new.person_id is distinct from c.author_id
    and private.person_can_open_board(new.person_id, c.board_id)
  on conflict (comment_id, person_id) do update set kind = 'mentioned', read_at = null;
  return null;
end;
$$;

revoke all on function private.tell_mentioned() from public;

create trigger card_comment_mentions_tell
  after insert on public.card_comment_mentions
  for each row execute function private.tell_mentioned();

-- A deleted comment that keeps its place in a thread is no longer anything to hear about. (One
-- deleted outright takes its notifications with it.)
create function private.forget_deleted_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.notifications n where n.comment_id = new.id;
  end if;
  return null;
end;
$$;

revoke all on function private.forget_deleted_comment() from public;

create trigger card_comments_forget_deleted
  after update of deleted_at on public.card_comments
  for each row execute function private.forget_deleted_comment();

-- Reading and settling --------------------------------------------------------------------------

-- The signed-in person's notifications, newest first, `how_many` at most (1 to 100), each with its
-- card and board, who did it and how the comment starts. `before_id` is the last one already shown,
-- to read further back.
create function public.my_notifications(how_many integer default 30, before_id bigint default null)
returns table (
  id bigint,
  kind public.notification_kind,
  created_at timestamptz,
  read_at timestamptz,
  actor_name text,
  card_id uuid,
  card_number integer,
  card_title text,
  card_archived boolean,
  board_id uuid,
  board_code text,
  board_name text,
  board_icon text,
  board_colour public.board_colour,
  comment_id uuid,
  comment_body text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    n.id, n.kind, n.created_at, n.read_at,
    private.person_label(n.actor_id),
    k.id, k.number, k.title, k.archived_at is not null or b.archived_at is not null,
    b.id, b.code, b.name, b.icon, b.colour,
    c.id, left(c.body, 300)
  from public.notifications n
  join public.cards k on k.id = n.card_id
  join public.boards b on b.id = n.board_id
  left join public.card_comments c on c.id = n.comment_id
  where n.person_id = (select auth.uid())
    and private.can_open_board(n.board_id)
    and (before_id is null or n.id < before_id)
  order by n.id desc
  limit least(greatest(coalesce(how_many, 30), 1), 100);
$$;

revoke all on function public.my_notifications(integer, bigint) from public, anon;
grant execute on function public.my_notifications(integer, bigint) to authenticated;

-- Marks one of the person's notifications read. One read already keeps the time it was read.
create function public.mark_notification_read(target_notification bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  update public.notifications n set read_at = coalesce(n.read_at, now())
  where n.id = target_notification and n.person_id = me;
  if not found then
    raise exception 'That notification doesn''t exist.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.mark_notification_read(bigint) from public, anon;
grant execute on function public.mark_notification_read(bigint) to authenticated;

-- Marks all the person's notifications read, up to and including `up_to` when it's given: the newest
-- one they were shown, so one that arrives meanwhile stays unread.
create function public.mark_all_notifications_read(up_to bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  update public.notifications n set read_at = now()
  where n.person_id = me and n.read_at is null and (up_to is null or n.id <= up_to);
end;
$$;

revoke all on function public.mark_all_notifications_read(bigint) from public, anon;
grant execute on function public.mark_all_notifications_read(bigint) to authenticated;
