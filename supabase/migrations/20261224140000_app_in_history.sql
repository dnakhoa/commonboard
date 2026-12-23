-- Which app made a change, when one made it for the person: "Claude" beside "moved from To do to
-- Doing". Null for what the person did themselves in CommonBoard.
--
-- It is a default on the column, so every way of writing history fills it in without being told. The
-- name is the app's own word for itself, good for telling changes apart and not for deciding
-- anything.

alter table public.card_history add column app_name text;

create function private.asking_app()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  client text := nullif(auth.jwt() ->> 'client_id', '');
  said text;
begin
  -- A repeating card comes back because its day came, whoever happens to be looking.
  if current_setting('request.path', true) = '/rpc/bring_back_repeating_cards' then
    return null;
  end if;

  if client is null then
    -- An agent on the person's own computer has their own session, and says its name with each request.
    said := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-app-name';
  else
    -- An allowed app goes by the name it registered, whatever else it says. Without one it is still
    -- an app, and a change must not fail for want of its name.
    begin
      select c.client_name into said from auth.oauth_clients c where c.id::text = client;
    exception when undefined_table or undefined_column or insufficient_privilege then
      said := null;
    end;
    said := coalesce(nullif(btrim(said), ''), 'An app');
  end if;
  return nullif(left(btrim(regexp_replace(said, '[[:cntrl:]]+', ' ', 'g')), 60), '');
end;
$$;

revoke all on function private.asking_app() from public;

-- Set after the column is there, so rows written before stay null.
alter table public.card_history alter column app_name set default private.asking_app();
