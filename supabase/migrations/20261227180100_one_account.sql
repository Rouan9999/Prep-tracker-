-- This app has one owner. Once their account exists, the database refuses every other sign-up.
create function private.prep_one_account() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('prep_one_account'));
  if exists (select 1 from auth.users) then
    raise exception 'This app already has its one account.';
  end if;
  return new;
end
$$;
revoke all on function private.prep_one_account() from public, anon, authenticated;

create trigger prep_one_account
  before insert on auth.users
  for each row execute function private.prep_one_account();
