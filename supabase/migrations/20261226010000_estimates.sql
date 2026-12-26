-- Optional time estimates on cards. The estimate is planning information for the current day,
-- not a measure of a person. It is stored on the card so every view can use it.

alter table public.cards
  add column estimate_minutes integer;

alter table public.cards
  add constraint cards_estimate_minutes_check
  check (estimate_minutes is null or estimate_minutes between 1 and 480);

-- Keep estimate changes in the card's history, like its other fields.
create function private.write_estimate_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if new.estimate_minutes is distinct from old.estimate_minutes then
    insert into public.card_history (card_id, board_id, event, field, old_value, new_value, actor_id)
    values (
      new.id,
      new.board_id,
      'field_changed',
      'estimate',
      old.estimate_minutes::text,
      new.estimate_minutes::text,
      me
    );
  end if;
  return null;
end;
$$;

revoke all on function private.write_estimate_history() from public;

create trigger cards_estimate_history
  after update of estimate_minutes on public.cards
  for each row execute function private.write_estimate_history();

-- Sets a card's estimate in minutes, or clears it with null. The database authorizes the card
-- and validates the range so every client gets the same behaviour.
create function public.set_card_estimate(target_card uuid, minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.editable_card_board(target_card);
  if minutes is not null and minutes not between 1 and 480 then
    raise exception 'Pick an estimate from 1 to 480 minutes, or no estimate.' using errcode = '22023';
  end if;
  update public.cards
  set estimate_minutes = minutes, updated_at = now()
  where id = target_card and estimate_minutes is distinct from minutes;
end;
$$;

revoke all on function public.set_card_estimate(uuid, integer) from public, anon;
grant execute on function public.set_card_estimate(uuid, integer) to authenticated;
