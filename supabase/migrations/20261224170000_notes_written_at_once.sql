-- Saves a card's notes only if they still say `was`, and answers whether it did. Two people who save
-- at the same moment can't write over each other: the second is told, and joins the two versions.
create function public.replace_card_notes(target_card uuid, was text, notes text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_says text;
begin
  perform private.editable_card_board(target_card);
  select k.description into now_says from public.cards k where k.id = target_card for update;
  if now_says is distinct from was then
    return false;
  end if;
  perform public.set_card_notes(target_card, notes);
  return true;
end;
$$;

revoke all on function public.replace_card_notes(uuid, text, text) from public, anon;
grant execute on function public.replace_card_notes(uuid, text, text) to authenticated;
