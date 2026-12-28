-- Accountability. People in the same crew see each other's daily scores and what earned them,
-- never the entries behind them. Everything here sits in prep_private, which the API does not serve;
-- the only way to it is prep_board() at the bottom.

-- A crew competes together. `rules` changes what each part is worth, for example '{"steps": 20}'.
create table prep_private.crews (
  id    uuid  primary key default gen_random_uuid(),
  tz    text  not null default 'UTC',
  rules jsonb not null default '{}'::jsonb
);

-- user_id stays empty until that person has a login. Points count from `since`.
create table prep_private.members (
  crew    uuid not null references prep_private.crews (id) on delete cascade,
  name    text not null check (char_length(name) between 1 and 40),
  user_id uuid unique references auth.users (id) on delete set null,
  since   date,
  primary key (crew, name)
);

-- One row per day with something logged. `goals` keeps the targets as they stood that day, so a new plan
-- never changes old scores. `parts` is the share of each target met, 0 to 1, or null if nothing was asked.
create table prep_private.scores (
  user_id uuid  not null references auth.users (id) on delete cascade,
  day     date  not null,
  goals   jsonb not null,
  parts   jsonb not null,
  primary key (user_id, day)
);

alter table prep_private.crews enable row level security;
alter table prep_private.members enable row level security;
alter table prep_private.scores enable row level security;
revoke all on prep_private.crews, prep_private.members, prep_private.scores from public, anon, authenticated;

create function prep_private.num(v jsonb) returns numeric
  language sql immutable set search_path = ''
as $$ select case when v #>> '{}' ~ '^-?\d+(\.\d+)?$' then (v #>> '{}')::numeric end $$;

-- What a person was asked to do on a day. Mirrors how the app picks its targets.
create function prep_private.goals(p_user uuid, p_day date) returns jsonb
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
    'water', coalesce(prep_private.num(c -> 'waterGoal'), 100),
    'supps', (select coalesce(jsonb_agg(trim('-' from regexp_replace(lower(s), '[^a-z0-9]+', '-', 'g'))), '[]')
      from jsonb_array_elements_text(coalesce(c -> 'supps', '[]')) as s)
  )
  from doc
$$;

-- Within 5% of a target is full marks, and it falls to nothing at 25% off, over or under.
create function prep_private.near(v numeric, target numeric) returns numeric
  language sql immutable set search_path = ''
as $$
  select case when target > 0 then
    greatest(0, least(1, (0.25 - abs(coalesce(v, 0) - target) / target) / 0.2)) end
$$;

create function prep_private.parts(p_user uuid, p_day date, g jsonb) returns jsonb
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
  sets int;
  planned_sets int := prep_private.num(g -> 'workouts' -> key);
begin
  select count(*) filter (where e.data -> 'cardio' ->> 'done' = 'true' and e.id < p_day::text),
         avg(prep_private.num(e.data -> 'steps'))
    into been, week_avg
    from public.prep_entries as e
    where e.user_id = p_user and e.kind = 'days' and e.id between monday::text and p_day::text;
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
    -- only a miss once there are fewer days left in the week than sessions still owed
    'cardio', case
      when d -> 'cardio' ->> 'done' = 'true' then 1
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

-- Scores a day again, and the days after it that week, since steps and cardio carry through the week.
create function prep_private.score(p_user uuid, p_day date) returns void
  language sql volatile set search_path = ''
as $$
  insert into prep_private.scores as s (user_id, day, goals, parts)
  select p_user, x.day, x.g, prep_private.parts(p_user, x.day, x.g)
  from (
    select n.day, coalesce(
        case when n.day < (now() at time zone coalesce(
            (select c.tz from prep_private.members as m join prep_private.crews as c on c.id = m.crew
             where m.user_id = p_user), 'UTC'))::date then o.goals end,
        prep_private.goals(p_user, n.day)) as g
    from (select p_day + i as day from generate_series(0, 7 - extract(isodow from p_day)::int) as i) as n
    left join prep_private.scores as o on o.user_id = p_user and o.day = n.day
    where n.day = p_day or o.day is not null
  ) as x
  on conflict (user_id, day) do update set goals = excluded.goals, parts = excluded.parts
$$;

-- Keeps scores current as entries are saved. A problem here must never stop an entry from saving.
create function prep_private.on_entry() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind in ('days', 'logs') and new.id ~ '^\d{4}-\d\d-\d\d$' then
    perform prep_private.score(new.user_id, new.id::date);
  elsif (new.kind = 'plan' and new.id = 'current') or (new.kind = 'settings' and new.id = 'app') then
    -- new targets count from today on
    perform prep_private.score(new.user_id, s.day) from prep_private.scores as s
      where s.user_id = new.user_id and s.day >= (now() at time zone 'UTC')::date - 1;
  end if;
  return null;
exception when others then
  raise warning 'prep score: %', sqlerrm;
  return null;
end
$$;
create trigger score_entry after insert or update on public.prep_entries
  for each row execute function prep_private.on_entry();

revoke all on function prep_private.num(jsonb), prep_private.goals(uuid, date), prep_private.near(numeric, numeric),
  prep_private.parts(uuid, date, jsonb), prep_private.score(uuid, date), prep_private.on_entry()
  from public, anon, authenticated;

-- The crew's scores, for a signed-in member of it. Everyone else gets null.
create function public.prep_board() returns jsonb
  language sql stable security definer set search_path = ''
as $$
  with mine as (
    select c.id, '{"kcal": 15, "protein": 15, "carbs": 5, "workout": 20, "steps": 15, "cardio": 10, "water": 10,
                   "supps": 5, "weight": 5}'::jsonb || c.rules as w
    from prep_private.members as m join prep_private.crews as c on c.id = m.crew
    where m.user_id = (select auth.uid())
  ),
  part as ( -- food is told as one number, so nobody's calories or macros can be worked out one by one
    select s.user_id, s.day, case when p.key in ('kcal', 'protein', 'carbs') then 'food' else p.key end as name,
      sum(prep_private.num(mine.w -> p.key)) as worth,
      sum(prep_private.num(mine.w -> p.key) * prep_private.num(p.value)) as got
    from mine
    join prep_private.members as m on m.crew = mine.id
    join prep_private.scores as s on s.user_id = m.user_id and s.day >= m.since
    cross join jsonb_each(s.parts) as p
    where p.value <> 'null'::jsonb
    group by 1, 2, 3
  ),
  days as (
    select user_id, jsonb_object_agg(day, parts) as days
    from (select user_id, day, jsonb_object_agg(name, jsonb_build_array(round(got, 2), worth)) as parts
          from part where worth > 0 group by 1, 2) as x
    group by 1
  )
  select jsonb_build_object('worth', mine.w, 'people', (
    select jsonb_agg(jsonb_build_object('name', m.name, 'me', m.user_id is not distinct from (select auth.uid()),
        'in', m.user_id is not null, 'since', m.since, 'days', coalesce(d.days, '{}'))
      order by m.user_id is not distinct from (select auth.uid()) desc, m.name)
    from prep_private.members as m left join days as d on d.user_id = m.user_id where m.crew = mine.id))
  from mine
$$;
revoke all on function public.prep_board() from public, anon;
grant execute on function public.prep_board() to authenticated;
