-- Index the remaining created_by foreign keys, as cards already does, so removing a person
-- (which sets these to null) doesn't scan every workspace and board.

create index workspaces_created_by_idx on public.workspaces (created_by);
create index boards_created_by_idx on public.boards (created_by);
