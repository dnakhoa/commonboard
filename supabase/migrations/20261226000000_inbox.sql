-- A workspace's capture inbox. Inbox cards stay out of boards until a person triages them into a
-- normal card. The table is readable by workspace members; all writes go through the functions
-- below so title, link and board permissions are checked in one place.

create table public.inbox_cards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 200),
  note text not null default '' check (char_length(note) <= 20000),
  link text,
  link_title text not null default '',
  due_on date,
  repeats public.card_repeat,
  pick_for public.my_day_part,
  someday boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index inbox_cards_workspace_idx on public.inbox_cards (workspace_id, created_at, id);
create index inbox_cards_created_by_idx on public.inbox_cards (created_by);

alter table public.inbox_cards enable row level security;

create policy "workspace members read their inbox"
  on public.inbox_cards for select
  to authenticated
  using ((select private.is_workspace_member(workspace_id)));

revoke all on public.inbox_cards from anon, authenticated;
grant select on public.inbox_cards to authenticated;
grant all on public.inbox_cards to service_role;

-- Captures one line into the signed-in person's workspace inbox. Planning words are kept on the
-- inbox row so triage can apply them to the normal card later.
create function public.capture_inbox_card(
  card_title text,
  card_note text default '',
  card_link text default '',
  card_link_title text default '',
  due date default null,
  rule public.card_repeat default null,
  pick public.my_day_part default null,
  park boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  clean_title text := btrim(coalesce(card_title, ''));
  clean_note text := btrim(coalesce(card_note, ''));
  clean_link text := btrim(coalesce(card_link, ''));
  clean_link_title text := left(btrim(coalesce(card_link_title, '')), 300);
  target_workspace uuid;
  new_id uuid;
begin
  if clean_title = '' then
    raise exception 'Give the card a title.' using errcode = '22023';
  end if;
  if char_length(clean_title) > 200 then
    raise exception 'Keep the card''s title to 200 characters.' using errcode = '22023';
  end if;
  if char_length(clean_note) > 20000 then
    raise exception 'Notes can be up to 20,000 characters.' using errcode = '22023';
  end if;
  if clean_link <> '' and (clean_link !~ '^https?://[^\s]+$' or char_length(clean_link) > 2000) then
    raise exception 'That doesn''t look like a web link or a DOI.' using errcode = '22023';
  end if;

  target_workspace := public.ensure_my_workspace();
  insert into public.inbox_cards (
    workspace_id, title, note, link, link_title, due_on, repeats, pick_for, someday, created_by
  )
  values (
    target_workspace, clean_title, clean_note, nullif(clean_link, ''), clean_link_title,
    due, rule, pick, coalesce(park, false), me
  )
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.capture_inbox_card(text, text, text, text, date, public.card_repeat, public.my_day_part, boolean) from public, anon;
grant execute on function public.capture_inbox_card(text, text, text, text, date, public.card_repeat, public.my_day_part, boolean) to authenticated;

-- Moves an inbox row into a normal card on a column in the same workspace, preserving everything
-- captured with it. A full My Day doesn't prevent triage: the card is still created in its column.
create function public.triage_inbox_card(target_inbox uuid, target_column uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
  item public.inbox_cards%rowtype;
  new_card uuid;
begin
  select * into item
  from public.inbox_cards i
  where i.id = target_inbox and private.is_workspace_member(i.workspace_id);
  if not found then
    raise exception 'That inbox card isn''t here any more.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
    from public.board_columns c
    join public.boards b on b.id = c.board_id
    where c.id = target_column
      and b.workspace_id = item.workspace_id
      and private.can_edit_board(b.id)
  ) then
    raise exception 'That column isn''t there any more.' using errcode = 'P0002';
  end if;

  new_card := public.create_card(target_column, item.title);
  if item.note <> '' then
    perform public.set_card_notes(new_card, item.note);
  end if;
  if item.link is not null then
    perform public.add_card_link(new_card, item.link, item.link_title);
  end if;
  if item.due_on is not null then
    perform public.set_card_due(new_card, item.due_on);
  end if;
  if item.repeats is not null then
    perform public.set_card_repeat(new_card, item.repeats);
  end if;
  if item.someday then
    perform public.add_someday_column(new_card);
  elsif item.pick_for is not null then
    begin
      perform public.pick_for_my_day(new_card, item.pick_for);
    exception when sqlstate '22023' then
      null;
    end;
  end if;

  delete from public.inbox_cards where id = target_inbox;
  return new_card;
end;
$$;

revoke all on function public.triage_inbox_card(uuid, uuid) from public, anon;
grant execute on function public.triage_inbox_card(uuid, uuid) to authenticated;

-- Removes an inbox row without making a card. Used by Undo after a quick capture.
create function public.delete_inbox_card(target_inbox uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  delete from public.inbox_cards i
  where i.id = target_inbox and private.is_workspace_member(i.workspace_id);
  if not found then
    raise exception 'That inbox card isn''t here any more.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.delete_inbox_card(uuid) from public, anon;
grant execute on function public.delete_inbox_card(uuid) to authenticated;
