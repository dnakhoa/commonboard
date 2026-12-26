-- New in-app reminder kinds. They are added separately from the functions that use them so the
-- enum values are visible when those functions are created.

alter type public.notification_kind add value 'due';
alter type public.notification_kind add value 'overdue';
alter type public.notification_kind add value 'plan';
