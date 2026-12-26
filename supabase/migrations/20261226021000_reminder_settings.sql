-- Reminder delivery stays in-app. Each generated reminder has a stable key so reading Home more
-- than once doesn't produce duplicates, and each person can turn due and unfinished-plan reminders
-- off independently. Assignments and mentions keep their existing behaviour.

alter table public.notifications drop constraint notifications_comment_with_kind;
alter table public.notifications
  add constraint notifications_comment_with_kind check (
    (kind = 'assigned' and comment_id is null)
    or (kind in ('mentioned', 'replied', 'commented') and comment_id is not null)
    or (kind in ('due', 'overdue', 'plan') and comment_id is null)
  );

alter table public.notifications add column dedupe_key text;
create unique index notifications_person_dedupe_idx
  on public.notifications (person_id, dedupe_key);

alter table public.person_settings
  add column remind_due boolean not null default true,
  add column remind_plan boolean not null default true;

create function public.set_reminder_preferences(remind_due boolean, remind_plan boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.require_sign_in();
begin
  insert into public.person_settings (user_id, remind_due, remind_plan)
  values (me, coalesce(remind_due, true), coalesce(remind_plan, true))
  on conflict (user_id) do update
  set remind_due = excluded.remind_due,
      remind_plan = excluded.remind_plan,
      updated_at = now();
end;
$$;

revoke all on function public.set_reminder_preferences(boolean, boolean) from public, anon;
grant execute on function public.set_reminder_preferences(boolean, boolean) to authenticated;
