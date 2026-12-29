-- One photo of yourself a day, kept large enough to become a video later. `days/{date}.shot` holds the id of the one
-- that counts for that day. Kept as plain JPEG bytes, a quarter smaller than as text.
create table public.prep_shots (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (id ~ '^[a-z0-9]{6,40}$'),
  day        date        not null check (day between '2020-01-01' and '2100-01-01'),
  data       bytea       not null check (octet_length(data) <= 800000 and substring(data from 1 for 3) = '\xffd8ff'::bytea),
  small      bytea       not null check (octet_length(small) <= 80000 and substring(small from 1 for 3) = '\xffd8ff'::bytea),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
-- JPEG does not get smaller, so don't try
alter table public.prep_shots alter column data set storage external, alter column small set storage external;

-- The same rule as everything else: a signed-in person reaches their own and nobody else's.
alter table public.prep_shots enable row level security;
revoke all on public.prep_shots from public, anon, authenticated;
grant select, insert, delete on public.prep_shots to authenticated;

create policy "Read own daily photos" on public.prep_shots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own daily photos" on public.prep_shots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Remove own daily photos" on public.prep_shots
  for delete to authenticated using ((select auth.uid()) = user_id);

-- All four run as the signed-in person, so the policies above apply.
create function public.prep_shot(p_id text) returns text
  language sql stable security invoker set search_path = ''
as $$
  select 'data:image/jpeg;base64,' || translate(encode(data, 'base64'), E'\n', '')
  from public.prep_shots where user_id = (select auth.uid()) and id = p_id
$$;

create function public.prep_shot_small(p_ids text[]) returns jsonb
  language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_object_agg(id, 'data:image/jpeg;base64,' || translate(encode(small, 'base64'), E'\n', '')), '{}')
  from public.prep_shots where user_id = (select auth.uid()) and id = any(p_ids[1:40])
$$;

create function public.prep_shot_save(p_id text, p_day date, p_data text, p_small text) returns void
  language sql volatile security invoker set search_path = ''
as $$
  insert into public.prep_shots (id, day, data, small)
  values (p_id, p_day, decode(split_part(p_data, ',', 2), 'base64'), decode(split_part(p_small, ',', 2), 'base64'))
  on conflict (user_id, id) do nothing
$$;

create function public.prep_shot_drop(p_id text) returns void
  language sql volatile security invoker set search_path = ''
as $$ delete from public.prep_shots where user_id = (select auth.uid()) and id = p_id $$;

revoke all on function public.prep_shot(text), public.prep_shot_small(text[]),
  public.prep_shot_save(text, date, text, text), public.prep_shot_drop(text) from public, anon;
grant execute on function public.prep_shot(text), public.prep_shot_small(text[]),
  public.prep_shot_save(text, date, text, text), public.prep_shot_drop(text) to authenticated;
