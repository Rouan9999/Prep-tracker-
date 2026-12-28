-- Photos of meals. They are far bigger than an entry, so they live in a table of their own and are fetched one by one.
create table public.prep_photos (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null check (id ~ '^[a-z0-9]{6,40}$'),
  data       text        not null check (octet_length(data) <= 240000 and data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- The same rule as the entries: a signed-in person reaches their own photos and nobody else's.
alter table public.prep_photos enable row level security;
revoke all on public.prep_photos from public, anon, authenticated;
grant select, insert, delete on public.prep_photos to authenticated;

create policy "Read own photos" on public.prep_photos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own photos" on public.prep_photos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Remove own photos" on public.prep_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

-- All three run as the signed-in person, so the policies above apply.
create function public.prep_photo(p_id text) returns text
  language sql stable security invoker set search_path = ''
as $$ select data from public.prep_photos where user_id = (select auth.uid()) and id = p_id $$;

create function public.prep_photo_save(p_id text, p_data text) returns void
  language sql volatile security invoker set search_path = ''
as $$ insert into public.prep_photos (id, data) values (p_id, p_data) on conflict (user_id, id) do nothing $$;

create function public.prep_photo_drop(p_id text) returns void
  language sql volatile security invoker set search_path = ''
as $$ delete from public.prep_photos where user_id = (select auth.uid()) and id = p_id $$;

revoke all on function public.prep_photo(text), public.prep_photo_save(text, text), public.prep_photo_drop(text)
  from public, anon;
grant execute on function public.prep_photo(text), public.prep_photo_save(text, text), public.prep_photo_drop(text)
  to authenticated;

-- Cardio can be set for certain days of the week (settings/app.cardio.days, such as ["mon", "thu"]).
create or replace function prep_private.goals(p_user uuid, p_day date) returns jsonb
  language sql stable set search_path = ''
as $$
  with doc as (
    select
      coalesce((select data from public.prep_entries
                where user_id = p_user and kind = 'settings' and id = 'app'), '{}') as c,
      coalesce((select data from public.prep_entries
                where user_id = p_user and kind = 'plan' and id = 'current'), '{}') as p
  ),
  food as (
    -- numbers for a stay at home replace the plan's until they end, and carbs take the calories left over
    select t, m || h || case
        when prep_private.num(h -> 'kcal') is not null and prep_private.num(h -> 'c') is null then
          jsonb_build_object('c', greatest(0, 5 * round((prep_private.num(h -> 'kcal')
            - 4 * coalesce(prep_private.num((m || h) -> 'p'), 0)
            - 9 * coalesce(prep_private.num((m || h) -> 'f'), 0)) / 20)))
        else '{}' end as g
    from doc, unnest(array['train', 'rest']) as t,
      -- with only one kind of day filled in, it counts for both
      lateral (select coalesce(case when prep_private.num(c -> 'macros' -> t -> 'kcal') > 0 then c -> 'macros' -> t end,
          c -> 'macros' -> case t when 'train' then 'rest' else 'train' end) as m,
        case when p_day::text <= c -> 'home' ->> 'until' then coalesce(c -> 'home' -> t, '{}') else '{}' end as h) as x
    where prep_private.num(m -> 'kcal') > 0
  )
  select jsonb_build_object(
    'food', (select coalesce(jsonb_object_agg(t, g), '{}') from food),
    'planned', (p -> 'week' ->> (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from p_day)::int]),
    'workouts', (select coalesce(jsonb_object_agg(w.key,
        (select coalesce(sum(jsonb_array_length(e -> 'sets')), 0)
         from jsonb_array_elements(w.value -> 'ex') as e where jsonb_typeof(e -> 'sets') = 'array')), '{}')
      from jsonb_each(coalesce(p -> 'workouts', '{}')) as w where jsonb_typeof(w.value -> 'ex') = 'array'),
    'steps', coalesce(
      (select value from jsonb_each(coalesce(c -> 'stepGoals', '{}')) where key <= p_day::text order by key desc limit 1),
      c -> 'stepGoal'),
    'cardio', coalesce(prep_private.num(c -> 'cardio' -> 'perWeek'), 3),
    -- picked days only count while there is one for every session
    'cardioDays', case when jsonb_typeof(c -> 'cardio' -> 'days') = 'array' then
      case when jsonb_array_length(c -> 'cardio' -> 'days') = coalesce(prep_private.num(c -> 'cardio' -> 'perWeek'), 3)
        then c -> 'cardio' -> 'days' end end,
    'water', coalesce(prep_private.num(c -> 'waterGoal'), 100),
    'supps', (select coalesce(jsonb_agg(trim('-' from regexp_replace(lower(s), '[^a-z0-9]+', '-', 'g'))), '[]')
      from jsonb_array_elements_text(coalesce(c -> 'supps', '[]')) as s)
  )
  from doc
$$;

create or replace function prep_private.parts(p_user uuid, p_day date, g jsonb) returns jsonb
  language plpgsql stable set search_path = ''
as $$
declare
  d jsonb := coalesce((select data from public.prep_entries
                       where user_id = p_user and kind = 'days' and id = p_day::text), '{}');
  l jsonb := coalesce((select data from public.prep_entries
                       where user_id = p_user and kind = 'logs' and id = p_day::text), '{}');
  key text := coalesce(nullif(l ->> 'workout', ''), g ->> 'planned');
  food jsonb := g -> 'food' -> case when g -> 'workouts' ? key then 'train' else 'rest' end;
  protein numeric := prep_private.num(food -> 'p');
  monday date := date_trunc('week', p_day)::date;
  steps numeric := prep_private.num(g -> 'steps');
  walked numeric := prep_private.num(d -> 'steps');
  week_avg numeric;
  sessions int := prep_private.num(g -> 'cardio');
  been int;
  due int[]; -- this week's picked cardio days up to this one, 1 for Monday
  sets int;
  planned_sets int := prep_private.num(g -> 'workouts' -> key);
begin
  select count(*) filter (where e.data -> 'cardio' ->> 'done' = 'true' and e.id < p_day::text),
         avg(prep_private.num(e.data -> 'steps'))
    into been, week_avg
    from public.prep_entries as e
    where e.user_id = p_user and e.kind = 'days' and e.id between monday::text and p_day::text;
  if jsonb_typeof(g -> 'cardioDays') = 'array' then
    select coalesce(array_agg(n order by n), '{}') into due
      from (select distinct array_position(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], x) as n
            from jsonb_array_elements_text(g -> 'cardioDays') as x) as picked
      where n <= extract(isodow from p_day);
  end if;
  select count(*) into sets
    from jsonb_each(coalesce(l -> 'ex', '{}')) as x, jsonb_each(coalesce(x.value -> 'sets', '{}')) as s
    where prep_private.num(s.value -> 'r') > 0;

  return jsonb_build_object(
    'kcal', prep_private.near(prep_private.num(d -> 'food' -> 'kcal'), prep_private.num(food -> 'kcal')),
    -- going over on protein costs nothing; the calories already count it
    'protein', prep_private.near(least(coalesce(prep_private.num(d -> 'food' -> 'p'), 0), protein), protein),
    'carbs', prep_private.near(prep_private.num(d -> 'food' -> 'c'), prep_private.num(food -> 'c')),
    'workout', case
      when l ->> 'done' = 'true' then 1
      when not coalesce(g -> 'workouts' ? (g ->> 'planned'), false) then null -- a planned rest day
      when l ->> 'skipped' = 'true' or coalesce(planned_sets, 0) = 0 then 0
      else least(1, sets::numeric / planned_sets) end,
    -- the goal is a weekly average, so a slow day is covered while the week is on goal
    'steps', case when steps > 0 then
      case when walked is null then 0 else least(1, greatest(walked, week_avg) / steps) end end,
    -- due on the picked days, unless earlier sessions this week already cover it. With no days picked,
    -- only a miss once there are fewer days left in the week than sessions still owed
    'cardio', case
      when d -> 'cardio' ->> 'done' = 'true' then 1
      when due is not null then
        case when due[array_upper(due, 1)] = extract(isodow from p_day) and been < cardinality(due) then 0 end
      when coalesce(sessions, 0) - been <= 7 - extract(isodow from p_day)::int then null
      else 0 end,
    'water', case when prep_private.num(g -> 'water') > 0 then
      least(1, coalesce(prep_private.num(d -> 'water'), 0) / prep_private.num(g -> 'water')) end,
    'supps', (select avg(case when d -> 'supps' ->> s = 'true' then 1 else 0 end)
              from jsonb_array_elements_text(g -> 'supps') as s),
    'weight', case when prep_private.num(d -> 'weight') > 0 then 1 else 0 end
  );
end
$$;
