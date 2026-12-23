-- Card templates, and duplicating a card.
--
-- A board keeps up to thirty templates. Each is what a kind of card starts with: a title (often
-- none, since that is what differs each time), notes, a checklist, labels and custom field values.
-- Templates are part of the board's shape, so its owner keeps them; the owner and editors make cards
-- from them. A template is saved as a whole. What it holds stays true: a label, field or option that
-- leaves the board, and a person who does, leave its templates too.

create table public.card_templates (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  -- What the template is called in a list. Not the title of the cards made from it.
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  title text not null default '' check (title = btrim(title) and char_length(title) <= 200),
  notes text not null default '' check (char_length(notes) <= 20000),
  -- The checklist's items, top to bottom.
  checklist text[] not null default '{}' check (cardinality(checklist) <= 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint card_templates_id_board_id_key unique (id, board_id)
);

create unique index card_templates_board_name_key on public.card_templates (board_id, lower(name));

alter table public.card_templates enable row level security;

create policy "people who can open a board read its templates"
  on public.card_templates for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_templates from anon, authenticated;
grant select on public.card_templates to authenticated;
grant all on public.card_templates to service_role;

create table public.card_template_labels (
  template_id uuid not null,
  label_id uuid not null,
  board_id uuid not null,
  primary key (template_id, label_id),
  foreign key (template_id, board_id) references public.card_templates (id, board_id) on delete cascade,
  foreign key (label_id, board_id) references public.board_labels (id, board_id) on delete cascade
);

create index card_template_labels_label_idx on public.card_template_labels (label_id, board_id);

alter table public.card_template_labels enable row level security;

create policy "people who can open a board read its templates' labels"
  on public.card_template_labels for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_template_labels from anon, authenticated;
grant select on public.card_template_labels to authenticated;
grant all on public.card_template_labels to service_role;

create table public.card_template_fields (
  template_id uuid not null,
  field_id uuid not null,
  board_id uuid not null,
  -- As private.checked_field_value gives it, which is how set_card_field takes it.
  value jsonb not null,
  primary key (template_id, field_id),
  foreign key (template_id, board_id) references public.card_templates (id, board_id) on delete cascade,
  foreign key (field_id, board_id) references public.board_fields (id, board_id) on delete cascade
);

create index card_template_fields_field_idx on public.card_template_fields (field_id, board_id);

alter table public.card_template_fields enable row level security;

create policy "people who can open a board read its templates' field values"
  on public.card_template_fields for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_template_fields from anon, authenticated;
grant select on public.card_template_fields to authenticated;
grant all on public.card_template_fields to service_role;

-- What leaves a board leaves its templates. Labels and whole fields go by their references.
create function private.forget_option_in_templates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.card_template_fields t
  where t.field_id = old.field_id and t.value = to_jsonb(old.id);
  return null;
end;
$$;

revoke all on function private.forget_option_in_templates() from public;

create trigger board_field_options_forget_in_templates
  after delete on public.board_field_options
  for each row execute function private.forget_option_in_templates();

create function private.forget_person_in_templates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.card_template_fields t
  using public.board_fields f
  where f.id = t.field_id
    and f.type = 'person'
    and t.board_id = old.board_id
    and t.value = to_jsonb(old.user_id);
  return null;
end;
$$;

revoke all on function private.forget_person_in_templates() from public;

create trigger board_members_forget_in_templates
  after delete on public.board_members
  for each row execute function private.forget_person_in_templates();

-- Keeping templates ------------------------------------------------------------------------------

-- The board of a template the person may change, locked, or a refusal written for people.
create function private.editable_template_board(target_template uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  template_board uuid;
begin
  perform private.require_sign_in();
  select t.board_id into template_board from public.card_templates t where t.id = target_template;
  if template_board is null or not private.can_open_board(template_board) then
    raise exception 'That template doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.require_board_owner(template_board, 'Only the board''s owner can change its templates.');
  return template_board;
end;
$$;

revoke all on function private.editable_template_board(uuid) from public;

-- Writes a whole template: makes it when `target_template` is null, or replaces what it holds. Its
-- callers have checked the person and locked the board. Returns its id.
create function private.write_card_template(
  target_board uuid,
  target_template uuid,
  template_name text,
  card_title text,
  card_notes text,
  checklist text[],
  labels uuid[],
  field_values jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(template_name, ''));
  clean_title text := btrim(coalesce(card_title, ''));
  clean_notes text := btrim(coalesce(card_notes, ''));
  items text[];
  written uuid := target_template;
  one record;
  clean_value jsonb;
begin
  if clean_name = '' then
    raise exception 'Give the template a name.' using errcode = '22023';
  end if;
  if char_length(clean_name) > 80 then
    raise exception 'Keep a template''s name to 80 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.card_templates t
    where t.board_id = target_board and lower(t.name) = lower(clean_name) and t.id is distinct from target_template
  ) then
    raise exception 'There''s already a template called "%".', clean_name using errcode = '22023';
  end if;
  if char_length(clean_title) > 200 then
    raise exception 'Keep a card''s title to 200 characters.' using errcode = '22023';
  end if;
  if char_length(clean_notes) > 20000 then
    raise exception 'Notes can be up to 20,000 characters.' using errcode = '22023';
  end if;

  select coalesce(array_agg(btrim(item.text) order by item.n), '{}') into items
  from unnest(coalesce(checklist, '{}')) with ordinality as item (text, n)
  where btrim(coalesce(item.text, '')) <> '';
  if cardinality(items) > 50 then
    raise exception 'A checklist can have up to 50 items.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(items) as item (text) where char_length(item.text) > 200) then
    raise exception 'Keep a checklist item to 200 characters.' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(coalesce(labels, '{}')) as worn (id)
    where not exists (select 1 from public.board_labels l where l.id = worn.id and l.board_id = target_board)
  ) then
    raise exception 'That label doesn''t exist.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(coalesce(field_values, '{}')) <> 'object' then
    raise exception 'Give field values by field.' using errcode = '22023';
  end if;

  if written is null then
    if (select count(*) from public.card_templates t where t.board_id = target_board) >= 30 then
      raise exception 'A board can have up to 30 templates.' using errcode = '22023';
    end if;
    insert into public.card_templates (board_id, name, title, notes, checklist)
    values (target_board, clean_name, clean_title, clean_notes, items)
    returning id into written;
  else
    update public.card_templates t
    set name = clean_name, title = clean_title, notes = clean_notes, checklist = items, updated_at = now()
    where t.id = written;
    delete from public.card_template_labels t where t.template_id = written;
    delete from public.card_template_fields t where t.template_id = written;
  end if;

  insert into public.card_template_labels (template_id, label_id, board_id)
  select distinct written, worn.id, target_board
  from unnest(coalesce(labels, '{}')) as worn (id);

  for one in select e.key, e.value from jsonb_each(coalesce(field_values, '{}')) e loop
    if not exists (
      select 1 from public.board_fields f where f.id::text = lower(one.key) and f.board_id = target_board
    ) then
      raise exception 'That field doesn''t exist.' using errcode = 'P0002';
    end if;
    clean_value := private.checked_field_value(one.key::uuid, one.value);
    if clean_value is not null then
      insert into public.card_template_fields (template_id, field_id, board_id, value)
      values (written, one.key::uuid, target_board, clean_value);
    end if;
  end loop;
  return written;
end;
$$;

revoke all on function private.write_card_template(uuid, uuid, text, text, text, text[], uuid[], jsonb) from public;

-- Adds a template to `target_board`: `checklist` is its items, `labels` label ids, and
-- `field_values` {"<field id>": value, ...} with values as set_card_field takes them. Returns its id.
create function public.add_card_template(
  target_board uuid,
  template_name text,
  card_title text default '',
  card_notes text default '',
  checklist text[] default '{}',
  labels uuid[] default '{}',
  field_values jsonb default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_board_owner(target_board, 'Only the board''s owner can change its templates.');
  return private.write_card_template(
    target_board, null, template_name, card_title, card_notes, checklist, labels, field_values
  );
end;
$$;

revoke all on function public.add_card_template(uuid, text, text, text, text[], uuid[], jsonb) from public, anon;
grant execute on function public.add_card_template(uuid, text, text, text, text[], uuid[], jsonb) to authenticated;

-- Replaces everything a template holds. Cards made from it before stay as they are.
create function public.update_card_template(
  target_template uuid,
  template_name text,
  card_title text,
  card_notes text,
  checklist text[],
  labels uuid[],
  field_values jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.write_card_template(
    private.editable_template_board(target_template), target_template,
    template_name, card_title, card_notes, checklist, labels, field_values
  );
end;
$$;

revoke all on function public.update_card_template(uuid, text, text, text, text[], uuid[], jsonb) from public, anon;
grant execute on function public.update_card_template(uuid, text, text, text, text[], uuid[], jsonb) to authenticated;

create function public.remove_card_template(target_template uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_template_board(target_template);
  delete from public.card_templates where id = target_template;
end;
$$;

revoke all on function public.remove_card_template(uuid) from public, anon;
grant execute on function public.remove_card_template(uuid) to authenticated;

-- Making cards ------------------------------------------------------------------------------------

-- The column a card goes to when nobody picks one: the board's leftmost to-do column, or its
-- leftmost column when it has none.
create function private.first_column(target_board uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select c.id
  from public.board_columns c
  where c.board_id = target_board
  order by (c.type = 'todo') desc, c.position, c.id
  limit 1;
$$;

revoke all on function private.first_column(uuid) from public;

-- Takes the next `how_many` card numbers of `target_board` and returns the first. Like create_card,
-- this locks the board, so cards on it are made one at a time.
create function private.take_card_numbers(target_board uuid, how_many integer default 1)
returns integer
language sql
set search_path = ''
as $$
  update public.boards
  set last_card_number = last_card_number + how_many
  where id = target_board
  returning last_card_number - how_many + 1;
$$;

revoke all on function private.take_card_numbers(uuid, integer) from public;

-- Makes a card from `target_template` at the foot of `target_column`, or of the board's first to-do
-- column. `card_title` stands in for the template's title, and is needed when that is blank.
-- Returns the card's id.
create function public.create_card_from_template(
  target_template uuid,
  target_column uuid default null,
  card_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  template public.card_templates%rowtype;
  goes_to uuid;
  clean_title text;
  new_number integer;
  new_card uuid;
  one record;
begin
  perform private.require_sign_in();
  select t.* into template from public.card_templates t where t.id = target_template;
  if template.id is null or not private.can_edit_board(template.board_id) then
    raise exception 'That template doesn''t exist.' using errcode = 'P0002';
  end if;
  goes_to := coalesce(target_column, private.first_column(template.board_id));
  if not exists (select 1 from public.board_columns c where c.id = goes_to and c.board_id = template.board_id) then
    raise exception 'That column doesn''t exist.' using errcode = 'P0002';
  end if;
  clean_title := coalesce(nullif(btrim(card_title), ''), template.title);
  if clean_title = '' then
    raise exception 'Give the card a title.' using errcode = '22023';
  end if;
  if char_length(clean_title) > 200 then
    raise exception 'Keep a card''s title to 200 characters.' using errcode = '22023';
  end if;

  new_number := private.take_card_numbers(template.board_id);
  insert into public.cards (board_id, column_id, position, number, title, description, created_by)
  values (
    template.board_id,
    goes_to,
    private.position_between((select max(k.position) from public.cards k where k.column_id = goes_to), null),
    new_number,
    clean_title,
    template.notes,
    (select auth.uid())
  )
  returning id into new_card;

  insert into public.card_checklist_items (card_id, board_id, text, position)
  select new_card, template.board_id, item.text, item.n
  from unnest(template.checklist) with ordinality as item (text, n);
  insert into public.card_labels (card_id, label_id, board_id)
  select new_card, t.label_id, t.board_id
  from public.card_template_labels t
  where t.template_id = target_template;

  -- What a card starts with isn't a change to it.
  perform set_config('commonboard.quiet', 'on', true);
  for one in select t.field_id, t.value from public.card_template_fields t where t.template_id = target_template loop
    perform private.write_card_field(new_card, template.board_id, one.field_id, one.value);
  end loop;
  perform set_config('commonboard.quiet', '', true);
  return new_card;
end;
$$;

revoke all on function public.create_card_from_template(uuid, uuid, text) from public, anon;
grant execute on function public.create_card_from_template(uuid, uuid, text) to authenticated;

-- Makes a second card like `target_card`, just below it in its column: the same title, notes,
-- checklist with its ticks, links, labels, days, assignee and custom fields. What happened to the
-- first card stays with it (comments, files, history), and so does how it repeats, so that only one
-- of the two keeps coming back. Returns the new card's id.
create function public.duplicate_card(target_card uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
  original public.cards%rowtype;
  new_number integer := private.take_card_numbers(card_board);
  new_card uuid;
begin
  select k.* into original from public.cards k where k.id = target_card;

  insert into public.cards (
    board_id, column_id, position, number, title, description,
    assignee_id, start_on, due_on, first_due_on, created_by
  )
  values (
    card_board,
    original.column_id,
    private.position_between(original.position, (
      select min(k.position) from public.cards k
      where k.column_id = original.column_id and k.position > original.position
    )),
    new_number,
    original.title,
    original.description,
    original.assignee_id,
    original.start_on,
    original.due_on,
    original.due_on,
    (select auth.uid())
  )
  returning id into new_card;

  insert into public.card_checklist_items (card_id, board_id, text, done, position)
  select new_card, i.board_id, i.text, i.done, i.position
  from public.card_checklist_items i
  where i.card_id = target_card;
  -- Links are shown in the order they were added.
  insert into public.card_links (card_id, board_id, url, title, created_at)
  select new_card, l.board_id, l.url, l.title, l.created_at
  from public.card_links l
  where l.card_id = target_card;
  insert into public.card_labels (card_id, label_id, board_id)
  select new_card, l.label_id, l.board_id
  from public.card_labels l
  where l.card_id = target_card;

  perform set_config('commonboard.quiet', 'on', true);
  insert into public.card_field_values (
    card_id, field_id, board_id, type,
    text_value, number_value, date_value, option_id, person_id, checked
  )
  select
    new_card, v.field_id, v.board_id, v.type,
    v.text_value, v.number_value, v.date_value, v.option_id, v.person_id, v.checked
  from public.card_field_values v
  where v.card_id = target_card;
  perform set_config('commonboard.quiet', '', true);
  return new_card;
end;
$$;

revoke all on function public.duplicate_card(uuid) from public, anon;
grant execute on function public.duplicate_card(uuid) to authenticated;
