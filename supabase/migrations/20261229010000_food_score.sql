-- Food points used to need nearly a full day of eating before they moved. Now they grow with every meal: the food
-- score (js/fuel.js, change them together) times how much of the day's calories are in.

-- How well what has been eaten so far fits the day's targets, 0 to 1, times the share of the day's calories eaten.
-- Protein, carbs and fat should come in at the same pace as the calories. Protein behind that pace costs, extra
-- protein is free, and fat ahead of it costs the most. Being off counts as a share of what should be eaten by now, and
-- never of less than 40% of the day. It stays one number, so nobody's calories or macros can be worked out from it.
create function prep_private.fuel(food jsonb, goal jsonb) returns numeric
  language plpgsql immutable set search_path = ''
as $$
declare
  k numeric := prep_private.num(food -> 'kcal');
  p numeric := prep_private.num(food -> 'p');
  c numeric := prep_private.num(food -> 'c');
  f numeric := prep_private.num(food -> 'f');
  gk numeric := prep_private.num(goal -> 'kcal');
  gp numeric := prep_private.num(goal -> 'p');
  gc numeric := prep_private.num(goal -> 'c');
  gf numeric := prep_private.num(goal -> 'f');
  macros numeric := 4 * coalesce(gp, 0) + 4 * coalesce(gc, 0) + 9 * coalesce(gf, 0);
  s numeric; -- how far into the day the calories are
  off numeric;
  got numeric := 0;
  worth numeric := 0;
  over numeric;
begin
  if not coalesce(gk > 0, false) then return null; end if;
  if not coalesce(k > 0, false) then return 0; end if;
  -- one missing number can be told from the calories
  if num_nulls(p, c, f) = 1 then
    p := coalesce(p, greatest(0, (k - 4 * c - 9 * f) / 4));
    c := coalesce(c, greatest(0, (k - 4 * p - 9 * f) / 4));
    f := coalesce(f, greatest(0, (k - 4 * p - 4 * c) / 9));
  end if;
  s := case when macros > 0 then least(1, k / macros) else 0 end;
  if p is not null and gp > 0 then
    off := (p - gp * s) / (gp * greatest(s, 0.4));
    got := got + 40 * greatest(0, least(1, (0.55 + off) / 0.5));
    worth := worth + 40;
  end if;
  if f is not null and gf > 0 then
    off := (f - gf * s) / (gf * greatest(s, 0.4));
    got := got + 40 * greatest(0, least(1, case when off > 0 then (0.9 - off) / 0.85 else 1 + (off + 0.4) / 1.2 end));
    worth := worth + 40;
  end if;
  if c is not null and gc > 0 then
    off := (c - gc * s) / (gc * greatest(s, 0.4));
    got := got + 20 * greatest(0, least(1, (0.6 - abs(off)) / 0.5));
    worth := worth + 20;
  end if;
  -- past 5% over on calories it drops, to nothing at 25%
  over := greatest(0, least(1, 1 - (k / gk - 1.05) / 0.2));
  -- calories with no protein, carbs or fat still earn some
  return (case when worth > 0 then got / worth else 0.4 end) * over * least(1, k / gk / 0.95);
end
$$;
revoke all on function prep_private.fuel(jsonb, jsonb) from public, anon, authenticated;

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
    'food', prep_private.fuel(d -> 'food', food),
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

create or replace function public.prep_board() returns jsonb
  language sql stable security definer set search_path = ''
as $$
  with mine as (
    select c.id, '{"food": 35, "workout": 20, "steps": 15, "cardio": 10, "water": 10, "supps": 5,
                   "weight": 5}'::jsonb || c.rules as w
    from prep_private.members as m join prep_private.crews as c on c.id = m.crew
    where m.user_id = (select auth.uid())
  ),
  part as (
    select s.user_id, s.day, p.key as name,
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

-- judge every day so far the new way, each against the targets it had
select prep_private.score(user_id, day) from prep_private.scores;
drop function prep_private.near(numeric, numeric);
