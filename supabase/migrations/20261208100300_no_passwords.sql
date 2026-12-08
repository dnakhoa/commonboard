-- Nobody signs in with a password.
--
-- CommonBoard signs people in only with an emailed link. Supabase's password sign-up can't be
-- switched off on its own, and with email confirmations on it still lets anyone attach a
-- password to an address they don't own: once the real owner signs in by link (which confirms
-- the address), that password would open their account. So no account keeps a password: any
-- password written to auth.users is blanked, and a password sign-in always fails.

create function private.blank_password()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.encrypted_password := '';
  return new;
end;
$$;

revoke all on function private.blank_password() from public;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.blank_password() to supabase_auth_admin;

create trigger users_blank_password
  before insert or update of encrypted_password on auth.users
  for each row
  execute function private.blank_password();

-- Accounts made before this.
update auth.users set encrypted_password = '' where encrypted_password <> '';
