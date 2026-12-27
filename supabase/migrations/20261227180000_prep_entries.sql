-- One row per saved document: a day, a workout log, the plan, or the settings.
create table public.prep_entries (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('days', 'logs', 'plan', 'settings')),
  id         text        not null check (char_length(id) between 1 and 64),
  data       jsonb       not null default '{}'::jsonb
             check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- Signed-in people reach their own rows and nothing else. Signed-out visitors reach nothing.
alter table public.prep_entries enable row level security;
revoke all on public.prep_entries from public, anon, authenticated;
grant select, insert, update on public.prep_entries to authenticated;

create policy "Read own entries" on public.prep_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own entries" on public.prep_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own entries" on public.prep_entries
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Merge a patch into a document, key by key. Nested objects merge; anything else is replaced.
create schema prep_private;
revoke all on schema prep_private from public, anon;
grant usage on schema prep_private to authenticated;

create function prep_private.prep_merge(base jsonb, patch jsonb) returns jsonb
  language sql immutable set search_path = ''
as $$
  select case
    when jsonb_typeof(base) = 'object' and jsonb_typeof(patch) = 'object' then
      base || coalesce(
        (select jsonb_object_agg(p.key, prep_private.prep_merge(base -> p.key, p.value))
           from jsonb_each(patch) as p),
        '{}'::jsonb)
    else patch
  end
$$;
revoke all on function prep_private.prep_merge(jsonb, jsonb) from public, anon;
grant execute on function prep_private.prep_merge(jsonb, jsonb) to authenticated;

-- The app saves through this, so a patch from the phone never overwrites fields it did not touch.
-- It runs as the signed-in person, so the policies above still apply.
create function public.prep_save(p_kind text, p_id text, p_patch jsonb) returns jsonb
  language sql volatile security invoker set search_path = ''
as $$
  insert into public.prep_entries as e (kind, id, data)
  values (p_kind, p_id, p_patch)
  on conflict (user_id, kind, id) do update
    set data = prep_private.prep_merge(e.data, excluded.data), updated_at = now()
  returning e.data
$$;
revoke all on function public.prep_save(text, text, jsonb) from public, anon;
grant execute on function public.prep_save(text, text, jsonb) to authenticated;
