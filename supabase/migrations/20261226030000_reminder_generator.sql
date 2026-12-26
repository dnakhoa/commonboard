-- Lazily generates the person's due, overdue and unfinished-plan reminders when they read
-- notifications. There is no scheduler in this app; the stable keys make repeated reads safe.

create function public.generate_reminders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    return;
  end if;

  insert into public.notifications (person_id, kind, card_id, board_id, actor_id, dedupe_key)
  select
    recipient.person,
    recipient.kind,
    k.id,
    k.board_id,
    null,
    'due:' || k.id || ':' || k.due_on || ':' || recipient.kind
  from public.cards k
  join public.board_columns c on c.id = k.column_id
  join public.boards b on b.id = k.board_id
  cross join lateral (
    select
      coalesce(k.assignee_id, k.created_by) as person,
      case
        when k.due_on = private.board_today(k.board_id) then 'due'::public.notification_kind
        else 'overdue'::public.notification_kind
      end as kind
  ) recipient
  left join public.person_settings s on s.user_id = recipient.person
  where recipient.person is not null
    and k.archived_at is null
    and b.archived_at is null
    and c.type <> 'done'
    and k.due_on is not null
    and k.due_on <= private.board_today(k.board_id)
    and private.person_can_open_board(recipient.person, k.board_id)
    and coalesce(s.remind_due, true)
  on conflict (person_id, dedupe_key) do nothing;

  insert into public.notifications (person_id, kind, card_id, board_id, actor_id, dedupe_key)
  select
    p.user_id,
    'plan'::public.notification_kind,
    k.id,
    k.board_id,
    null,
    'plan:' || k.id || ':' || p.picked_on
  from public.my_day_picks p
  join public.cards k on k.id = p.card_id
  join public.boards b on b.id = k.board_id
  left join public.day_closings d on d.user_id = p.user_id and d.closed_on = p.picked_on
  left join public.person_settings s on s.user_id = p.user_id
  where p.picked_on < private.board_today(k.board_id)
    and d.closed_on is null
    and k.finished_at is null
    and k.archived_at is null
    and b.archived_at is null
    and private.person_can_open_board(p.user_id, k.board_id)
    and coalesce(s.remind_plan, true)
    and p.picked_on = (
      select max(p2.picked_on)
      from public.my_day_picks p2
      where p2.user_id = p.user_id and p2.card_id = p.card_id
    )
  on conflict (person_id, dedupe_key) do nothing;
end;
$$;

revoke all on function public.generate_reminders() from public, anon;
grant execute on function public.generate_reminders() to authenticated;
