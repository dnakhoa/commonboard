-- Custom fields: what a board tracks on its cards beyond what every card has. A field is text, a
-- number, a date, a choice from named options (each in one of the six board colours), a person on
-- the board, a web link or a checkbox.
--
-- Fields are the board's shape, like its columns, so its owner adds, renames, reorders and removes
-- them, up to twenty. The owner and editors fill them in on cards. A card has at most one value per
-- field, kept in the column for its type, and the table itself refuses a value of any other type. No
-- value is no row; an unticked checkbox is no value.

create type public.field_type as enum ('text', 'number', 'date', 'choice', 'person', 'link', 'checkbox');

create table public.board_fields (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  -- Set when the field is made, and kept: values of one type don't turn into another.
  type public.field_type not null,
  -- 1, 2, 3, ... in the order the board shows them.
  position integer not null,
  created_at timestamptz not null default now(),
  constraint board_fields_id_board_id_key unique (id, board_id),
  -- Lets a value say it is of its field's type.
  constraint board_fields_id_board_id_type_key unique (id, board_id, type)
);

-- One name per board, ignoring case. Also serves lookups by board.
create unique index board_fields_board_name_key on public.board_fields (board_id, lower(name));

alter table public.board_fields enable row level security;

create policy "people who can open a board read its fields"
  on public.board_fields for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.board_fields from anon, authenticated;
grant select on public.board_fields to authenticated;
grant all on public.board_fields to service_role;

-- What a choice field can be set to.
create table public.board_field_options (
  id uuid primary key default gen_random_uuid(),
  field_id uuid not null,
  board_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  colour public.board_colour not null,
  position integer not null,
  created_at timestamptz not null default now(),
  -- Lets a value say its option is one of its own field's.
  constraint board_field_options_id_field_id_key unique (id, field_id),
  foreign key (field_id, board_id) references public.board_fields (id, board_id) on delete cascade
);

create unique index board_field_options_field_name_key on public.board_field_options (field_id, lower(name));

alter table public.board_field_options enable row level security;

create policy "people who can open a board read its fields' options"
  on public.board_field_options for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.board_field_options from anon, authenticated;
grant select on public.board_field_options to authenticated;
grant all on public.board_field_options to service_role;

create table public.card_field_values (
  card_id uuid not null,
  field_id uuid not null,
  board_id uuid not null,
  type public.field_type not null,
  -- For text and link.
  text_value text,
  number_value numeric,
  date_value date,
  option_id uuid,
  person_id uuid references auth.users (id) on delete cascade,
  checked boolean,
  updated_at timestamptz not null default now(),
  primary key (card_id, field_id),
  constraint card_field_values_fits_type check (
    num_nonnulls(text_value, number_value, date_value, option_id, person_id, checked) = 1
    and case type
      when 'text' then char_length(text_value) between 1 and 500
      when 'link' then text_value ~ '^https?://[^\s]+$' and char_length(text_value) <= 2000
      when 'number' then abs(number_value) < 1e15
      when 'date' then date_value is not null
      when 'choice' then option_id is not null
      when 'person' then person_id is not null
      when 'checkbox' then checked is true
    end is true
  ),
  -- A card, its fields and their values are always on the same board.
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade,
  foreign key (field_id, board_id, type) references public.board_fields (id, board_id, type) on delete cascade,
  foreign key (option_id, field_id) references public.board_field_options (id, field_id) on delete cascade
);

create index card_field_values_field_idx on public.card_field_values (field_id, board_id, type);
create index card_field_values_option_idx on public.card_field_values (option_id, field_id);
create index card_field_values_person_idx on public.card_field_values (person_id);

alter table public.card_field_values enable row level security;

create policy "people who can open a board read its cards' field values"
  on public.card_field_values for select
  to authenticated
  using ((select private.can_open_board(board_id)));

revoke all on public.card_field_values from anon, authenticated;
grant select on public.card_field_values to authenticated;
grant all on public.card_field_values to service_role;

-- History ---------------------------------------------------------------------------------------

-- A change to a custom field is a field_changed row whose field is 'custom', with the field's name
-- as it was then in field_name.
alter table public.card_history add column field_name text;

-- A value as a person reads it: an option's or person's name, a day as 2026-12-24, 'yes' for a
-- ticked checkbox.
create function private.field_value_label(one public.card_field_values)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case one.type
    when 'number' then one.number_value::text
    when 'date' then to_char(one.date_value, 'YYYY-MM-DD')
    when 'choice' then (select o.name from public.board_field_options o where o.id = one.option_id)
    when 'person' then private.person_label(one.person_id)
    when 'checkbox' then 'yes'
    else one.text_value
  end;
$$;

revoke all on function private.field_value_label(public.card_field_values) from public;

-- Writes a changed value to the card's history. Values that go because their field, card or board is
-- going are not changes to the card. A function that tells the card's story itself (a new card's first
-- values, say) sets commonboard.quiet while it works.
create function private.write_field_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  one public.card_field_values%rowtype;
  field_called text;
  was text;
  becomes text;
begin
  if coalesce(current_setting('commonboard.quiet', true), '') = 'on' then
    return null;
  end if;
  if tg_op = 'DELETE' then
    one := old;
  else
    one := new;
    becomes := private.field_value_label(new);
  end if;
  if tg_op <> 'INSERT' then
    was := private.field_value_label(old);
  end if;
  if one.type = 'checkbox' then
    was := coalesce(was, 'no');
    becomes := coalesce(becomes, 'no');
  end if;

  select f.name into field_called
  from public.board_fields f
  join public.boards b on b.id = f.board_id
  where f.id = one.field_id;
  if field_called is null
    or was is not distinct from becomes
    or not exists (select 1 from public.cards k where k.id = one.card_id) then
    return null;
  end if;
  insert into public.card_history
    (card_id, board_id, event, field, field_name, old_value, new_value, actor_id)
  values
    (one.card_id, one.board_id, 'field_changed', 'custom', field_called, was, becomes, (select auth.uid()));
  return null;
end;
$$;

revoke all on function private.write_field_history() from public;

create trigger card_field_values_write_history
  after insert or update or delete on public.card_field_values
  for each row execute function private.write_field_history();

-- Someone who comes off a board comes off its cards' person fields too.
create function private.clear_person_fields_on_leaving()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.card_field_values v where v.board_id = old.board_id and v.person_id = old.user_id;
  return null;
end;
$$;

revoke all on function private.clear_person_fields_on_leaving() from public;

create trigger board_members_clear_person_fields
  after delete on public.board_members
  for each row execute function private.clear_person_fields_on_leaving();

-- Checks ----------------------------------------------------------------------------------------

-- Refuses unless the signed-in person owns `target_board`, in the words of `refusal` when they can
-- open it. Locks the board, so one change to its shape happens at a time.
create function private.require_board_owner(target_board uuid, refusal text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_sign_in();
  perform 1 from public.boards b where b.id = target_board;
  if not found or not private.can_open_board(target_board) then
    raise exception 'That board doesn''t exist.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(target_board) then
    raise exception '%', refusal using errcode = '55000';
  end if;
  perform 1 from public.boards b where b.id = target_board for update;
end;
$$;

revoke all on function private.require_board_owner(uuid, text) from public;

-- The board of a field the person may change, locked, or a refusal written for people.
create function private.editable_field_board(target_field uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  field_board uuid;
begin
  perform private.require_sign_in();
  select f.board_id into field_board from public.board_fields f where f.id = target_field;
  if field_board is null or not private.can_open_board(field_board) then
    raise exception 'That field doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.require_board_owner(field_board, 'Only the board''s owner can change its fields.');
  return field_board;
end;
$$;

revoke all on function private.editable_field_board(uuid) from public;

-- The field of an option the person may change, with its board locked, or a refusal.
create function private.editable_option_field(target_option uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  option_field uuid;
  option_board uuid;
begin
  perform private.require_sign_in();
  select o.field_id, o.board_id into option_field, option_board
  from public.board_field_options o
  where o.id = target_option;
  if option_field is null or not private.can_open_board(option_board) then
    raise exception 'That option doesn''t exist.' using errcode = 'P0002';
  end if;
  perform private.require_board_owner(option_board, 'Only the board''s owner can change its fields.');
  return option_field;
end;
$$;

revoke all on function private.editable_option_field(uuid) from public;

-- Checks a field name, and that no other field on the board has it. Returns it trimmed.
create function private.checked_field_name(target_board uuid, field_name text, except_field uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(field_name, ''));
begin
  if clean = '' then
    raise exception 'Give the field a name.' using errcode = '22023';
  end if;
  if char_length(clean) > 40 then
    raise exception 'Keep a field''s name to 40 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.board_fields f
    where f.board_id = target_board and lower(f.name) = lower(clean) and f.id is distinct from except_field
  ) then
    raise exception 'There''s already a field called "%".', clean using errcode = '22023';
  end if;
  return clean;
end;
$$;

revoke all on function private.checked_field_name(uuid, text, uuid) from public;

-- Checks an option's name, and that no other option of the field has it. Returns it trimmed.
create function private.checked_option_name(target_field uuid, option_name text, except_option uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(option_name, ''));
begin
  if clean = '' then
    raise exception 'Give the option a name.' using errcode = '22023';
  end if;
  if char_length(clean) > 40 then
    raise exception 'Keep an option to 40 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.board_field_options o
    where o.field_id = target_field and lower(o.name) = lower(clean) and o.id is distinct from except_option
  ) then
    raise exception 'There''s already an option called "%".', clean using errcode = '22023';
  end if;
  return clean;
end;
$$;

revoke all on function private.checked_option_name(uuid, text, uuid) from public;

-- `ordered` with `item` just before `before_item`, or at the end when that is null or not there.
create function private.placed_before(ordered uuid[], item uuid, before_item uuid)
returns uuid[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  others uuid[] := array_remove(ordered, item);
  at integer := array_position(others, before_item);
begin
  if at is null then
    return others || item;
  end if;
  return others[1:at - 1] || item || others[at:];
end;
$$;

revoke all on function private.placed_before(uuid[], uuid, uuid) from public;

-- The board's fields ----------------------------------------------------------------------------

-- Adds an option to the foot of a choice field, in `option_colour` or the next of the six. Its
-- callers have checked the person and locked the board. Returns its id.
create function private.make_option(target_field uuid, option_name text, option_colour text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := private.checked_option_name(target_field, option_name);
  others bigint := (select count(*) from public.board_field_options o where o.field_id = target_field);
  made uuid;
begin
  if others >= 50 then
    raise exception 'A field can have up to 50 options.' using errcode = '22023';
  end if;
  if option_colour is not null
    and option_colour not in (select unnest(enum_range(null::public.board_colour))::text) then
    raise exception 'Pick one of the six board colours.' using errcode = '22023';
  end if;
  insert into public.board_field_options (field_id, board_id, name, colour, position)
  select
    f.id, f.board_id, clean,
    coalesce(option_colour::public.board_colour, private.nth_board_colour(others)),
    coalesce((select max(o.position) from public.board_field_options o where o.field_id = f.id), 0) + 1
  from public.board_fields f
  where f.id = target_field
  returning id into made;
  return made;
end;
$$;

revoke all on function private.make_option(uuid, text, text) from public;

-- Adds a field to the end of `target_board`'s. A choice field starts with `options`, in order:
-- [{"name": "Idea", "colour": "mint"}, ...], where a missing colour is the next of the six. Returns
-- its id.
create function public.add_field(
  target_board uuid,
  field_name text,
  field_type public.field_type,
  options jsonb default '[]'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted jsonb := coalesce(options, '[]');
  clean text;
  one jsonb;
  new_field uuid;
begin
  perform private.require_board_owner(target_board, 'Only the board''s owner can change its fields.');
  if field_type is null then
    raise exception 'Pick a type for the field.' using errcode = '22023';
  end if;
  if (select count(*) from public.board_fields f where f.board_id = target_board) >= 20 then
    raise exception 'A board can have up to 20 fields.' using errcode = '22023';
  end if;
  if jsonb_typeof(wanted) <> 'array' or (field_type <> 'choice' and jsonb_array_length(wanted) > 0) then
    raise exception 'Only a choice field has options.' using errcode = '22023';
  end if;
  clean := private.checked_field_name(target_board, field_name);

  insert into public.board_fields (board_id, name, type, position)
  values (
    target_board, clean, field_type,
    coalesce((select max(f.position) from public.board_fields f where f.board_id = target_board), 0) + 1
  )
  returning id into new_field;
  for one in select value from jsonb_array_elements(wanted) loop
    perform private.make_option(new_field, one ->> 'name', one ->> 'colour');
  end loop;
  return new_field;
end;
$$;

revoke all on function public.add_field(uuid, text, public.field_type, jsonb) from public, anon;
grant execute on function public.add_field(uuid, text, public.field_type, jsonb) to authenticated;

create function public.rename_field(target_field uuid, field_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  field_board uuid := private.editable_field_board(target_field);
begin
  update public.board_fields set name = private.checked_field_name(field_board, field_name, target_field)
  where id = target_field;
end;
$$;

revoke all on function public.rename_field(uuid, text) from public, anon;
grant execute on function public.rename_field(uuid, text) to authenticated;

-- Moves `target_field` to just before `before_field`, or to the end.
create function public.move_field(target_field uuid, before_field uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  field_board uuid := private.editable_field_board(target_field);
  ordered uuid[];
begin
  if before_field = target_field then
    return;
  end if;
  select array_agg(f.id order by f.position, f.id) into ordered
  from public.board_fields f
  where f.board_id = field_board;
  if before_field is not null and not (before_field = any (ordered)) then
    raise exception 'That field doesn''t exist.' using errcode = 'P0002';
  end if;
  update public.board_fields f set position = o.n
  from unnest(private.placed_before(ordered, target_field, before_field)) with ordinality as o (id, n)
  where f.id = o.id;
end;
$$;

revoke all on function public.move_field(uuid, uuid) from public, anon;
grant execute on function public.move_field(uuid, uuid) to authenticated;

-- Removes a field from the board, with its value on every card.
create function public.remove_field(target_field uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_field_board(target_field);
  delete from public.board_fields where id = target_field;
end;
$$;

revoke all on function public.remove_field(uuid) from public, anon;
grant execute on function public.remove_field(uuid) to authenticated;

-- Adds an option to a choice field, in `option_colour` or the next of the six. Returns its id.
create function public.add_field_option(
  target_field uuid,
  option_name text,
  option_colour public.board_colour default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_field_board(target_field);
  if not exists (select 1 from public.board_fields f where f.id = target_field and f.type = 'choice') then
    raise exception 'Only a choice field has options.' using errcode = '22023';
  end if;
  return private.make_option(target_field, option_name, option_colour::text);
end;
$$;

revoke all on function public.add_field_option(uuid, text, public.board_colour) from public, anon;
grant execute on function public.add_field_option(uuid, text, public.board_colour) to authenticated;

-- Renames an option and sets its colour. Cards that have it show the change.
create function public.update_field_option(target_option uuid, option_name text, option_colour public.board_colour)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  option_field uuid := private.editable_option_field(target_option);
begin
  if option_colour is null then
    raise exception 'Pick one of the six board colours.' using errcode = '22023';
  end if;
  update public.board_field_options
  set name = private.checked_option_name(option_field, option_name, target_option), colour = option_colour
  where id = target_option;
end;
$$;

revoke all on function public.update_field_option(uuid, text, public.board_colour) from public, anon;
grant execute on function public.update_field_option(uuid, text, public.board_colour) to authenticated;

-- Moves `target_option` to just before `before_option`, or to the end.
create function public.move_field_option(target_option uuid, before_option uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  option_field uuid := private.editable_option_field(target_option);
  ordered uuid[];
begin
  if before_option = target_option then
    return;
  end if;
  select array_agg(o.id order by o.position, o.id) into ordered
  from public.board_field_options o
  where o.field_id = option_field;
  if before_option is not null and not (before_option = any (ordered)) then
    raise exception 'That option doesn''t exist.' using errcode = 'P0002';
  end if;
  update public.board_field_options o set position = placed.n
  from unnest(private.placed_before(ordered, target_option, before_option)) with ordinality as placed (id, n)
  where o.id = placed.id;
end;
$$;

revoke all on function public.move_field_option(uuid, uuid) from public, anon;
grant execute on function public.move_field_option(uuid, uuid) to authenticated;

-- Removes an option. Cards that had it have no value for the field any more, and their history
-- says what it was.
create function public.remove_field_option(target_option uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_option_field(target_option);
  delete from public.card_field_values v where v.option_id = target_option;
  delete from public.board_field_options where id = target_option;
end;
$$;

revoke all on function public.remove_field_option(uuid) from public, anon;
grant execute on function public.remove_field_option(uuid) to authenticated;

-- Values on cards -------------------------------------------------------------------------------

-- `new_value` as `target_field` keeps it, or null when it is no value (blank, or an unticked
-- checkbox). Refuses one that doesn't fit the field's type, in words for people. A value is JSON: a
-- string for text, a link, a day ("2026-12-24"), an option's id or a person's id; a number; or true.
create function private.checked_field_value(target_field uuid, new_value jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  field public.board_fields%rowtype;
  given text := btrim(coalesce(new_value #>> '{}', ''), E' \t\r\n');
  amount numeric;
  picked uuid;
begin
  select f.* into field from public.board_fields f where f.id = target_field;
  if given = '' then
    return null;
  end if;
  if jsonb_typeof(new_value) in ('object', 'array') then
    raise exception '"%" takes one value.', field.name using errcode = '22023';
  end if;

  case field.type
    when 'text' then
      if char_length(given) > 500 then
        raise exception '"%" holds up to 500 characters.', field.name using errcode = '22023';
      end if;
      return to_jsonb(given);

    when 'number' then
      if given !~ '^[+-]?([0-9]+[.]?[0-9]*|[.][0-9]+)$' then
        raise exception '"%" takes a number.', field.name using errcode = '22023';
      end if;
      amount := trim_scale(given::numeric);
      if abs(amount) >= 1e15 or scale(amount) > 6 then
        raise exception '"%" takes a number of up to 15 digits, with up to 6 after the point.', field.name
          using errcode = '22023';
      end if;
      return to_jsonb(amount);

    when 'date' then
      if given !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(given, 'date') then
        raise exception '"%" takes a day like 2026-12-24.', field.name using errcode = '22023';
      end if;
      return to_jsonb(given);

    when 'choice' then
      select o.id into picked
      from public.board_field_options o
      where o.field_id = target_field and o.id::text = lower(given);
      if picked is null then
        raise exception '"%" doesn''t have that option.', field.name using errcode = '22023';
      end if;
      return to_jsonb(picked);

    when 'person' then
      select bm.user_id into picked
      from public.board_members bm
      where bm.board_id = field.board_id and bm.user_id::text = lower(given);
      if picked is null then
        raise exception 'That person isn''t on this board.' using errcode = 'P0002';
      end if;
      return to_jsonb(picked);

    when 'link' then
      if given !~ '^https?://[^\s]+$' or char_length(given) > 2000 then
        raise exception '"%" takes a web link.', field.name using errcode = '22023';
      end if;
      return to_jsonb(given);

    when 'checkbox' then
      if given not in ('true', 'false') then
        raise exception '"%" is ticked or it isn''t.', field.name using errcode = '22023';
      end if;
      return case when given = 'true' then 'true'::jsonb end;
  end case;
end;
$$;

revoke all on function private.checked_field_value(uuid, jsonb) from public;

-- Sets one field on a card of `card_board`, or clears it. Its callers have checked the person.
create function private.write_card_field(target_card uuid, card_board uuid, target_field uuid, new_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind public.field_type;
  clean jsonb;
  said text;
begin
  select f.type into kind
  from public.board_fields f
  where f.id = target_field and f.board_id = card_board
  for key share;
  if kind is null then
    raise exception 'That field doesn''t exist.' using errcode = 'P0002';
  end if;

  clean := private.checked_field_value(target_field, new_value);
  if clean is null then
    delete from public.card_field_values v where v.card_id = target_card and v.field_id = target_field;
    return;
  end if;
  said := clean #>> '{}';

  insert into public.card_field_values as v (
    card_id, field_id, board_id, type,
    text_value, number_value, date_value, option_id, person_id, checked
  )
  values (
    target_card, target_field, card_board, kind,
    case when kind in ('text', 'link') then said end,
    case when kind = 'number' then said::numeric end,
    case when kind = 'date' then said::date end,
    case when kind = 'choice' then said::uuid end,
    case when kind = 'person' then said::uuid end,
    case when kind = 'checkbox' then true end
  )
  on conflict (card_id, field_id) do update
  set text_value = excluded.text_value,
      number_value = excluded.number_value,
      date_value = excluded.date_value,
      option_id = excluded.option_id,
      person_id = excluded.person_id,
      checked = excluded.checked,
      updated_at = now();
end;
$$;

revoke all on function private.write_card_field(uuid, uuid, uuid, jsonb) from public;

-- Sets a custom field on `target_card`, or clears it with null, a blank or false. The value is
-- checked against the field's type.
create function public.set_card_field(target_card uuid, target_field uuid, new_value jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  card_board uuid := private.editable_card_board(target_card);
begin
  perform private.write_card_field(target_card, card_board, target_field, new_value);
end;
$$;

revoke all on function public.set_card_field(uuid, uuid, jsonb) from public, anon;
grant execute on function public.set_card_field(uuid, uuid, jsonb) to authenticated;
