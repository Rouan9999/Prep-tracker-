-- A place for an outside coach to read one person's prep and adjust the plan. Whoever has `coached` switched on in
-- prep_private.members is the only person these views and functions can see or change.
-- Nothing here is served by the API: it needs a direct connection to the database.
-- Reading: select coach.brief(); has it all. The views below it hold the details.
-- Changing: set_targets, set_workout, swap_exercise, set_day. Each one is written down in coach.changes and has an undo.

alter table prep_private.members add column if not exists coached boolean not null default false;
create unique index if not exists one_coached on prep_private.members (coached) where coached;

create schema if not exists coach;

create function coach.who() returns uuid
  language sql stable set search_path = ''
as $$ select user_id from prep_private.members where coached and user_id is not null $$;

create function coach.zone() returns text
  language sql stable set search_path = ''
as $$ select coalesce((select c.tz from prep_private.members as m join prep_private.crews as c on c.id = m.crew
                       where m.coached), 'UTC') $$;

create function coach.today() returns date
  language sql stable set search_path = ''
as $$ select (now() at time zone coach.zone())::date $$;

create function coach.entry(p_kind text, p_id text) returns jsonb
  language sql stable set search_path = ''
as $$ select coalesce((select data from public.prep_entries
                       where user_id = coach.who() and kind = p_kind and id = p_id), '{}') $$;

create function coach.slug(s text) returns text
  language sql immutable set search_path = ''
as $$ select trim('-' from regexp_replace(lower(coalesce(s, '')), '[^a-z0-9]+', '-', 'g')) $$;

create function coach.obj(v jsonb) returns jsonb
  language sql immutable set search_path = ''
as $$ select case when jsonb_typeof(v) = 'object' then v else '{}'::jsonb end $$;

create function coach.arr(v jsonb) returns jsonb
  language sql immutable set search_path = ''
as $$ select case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end $$;

-- What was asked of them that day. Old days keep the targets they had then.
create function coach.goals(p_day date) returns jsonb
  language sql stable set search_path = ''
as $$ select coalesce((select goals from prep_private.scores where user_id = coach.who() and day = p_day),
                      prep_private.goals(coach.who(), p_day)) $$;

-- ---------- food

create view coach.meals as
  with d as (
    select e.id::date as day, e.data, coach.goals(e.id::date) as g, coach.entry('logs', e.id) as l
    from public.prep_entries as e
    where e.user_id = coach.who() and e.kind = 'days' and e.id ~ '^\d{4}-\d\d-\d\d$'
  ),
  t as (
    select d.*, prep_private.num(g -> 'food'
        -> case when g -> 'workouts' ? coalesce(nullif(l ->> 'workout', ''), g ->> 'planned') then 'train' else 'rest' end
        -> 'kcal') as aim
    from d
  ),
  m as (
    select t.day, t.aim, x.value ->> 't' as meal, x.value ->> 'name' as food,
      date_trunc('minute', to_timestamp(prep_private.num(x.value -> 'at') / 1000) at time zone coach.zone()) as logged_at,
      prep_private.num(x.value -> 'kcal') as calories, prep_private.num(x.value -> 'p') as protein_g,
      prep_private.num(x.value -> 'c') as carbs_g, prep_private.num(x.value -> 'f') as fat_g
    from t, jsonb_each(coach.obj(t.data -> 'meals')) as x
    where jsonb_typeof(x.value) = 'object'
  ),
  whole as ( -- what was typed in for the day without saying which meal
    select t.day, t.aim, null::text, 'typed in as a total, not as a meal', null::timestamp,
      prep_private.num(t.data -> 'food' -> 'kcal') - coalesce(s.k, 0),
      greatest(0, prep_private.num(t.data -> 'food' -> 'p') - coalesce(s.p, 0)),
      greatest(0, prep_private.num(t.data -> 'food' -> 'c') - coalesce(s.c, 0)),
      greatest(0, prep_private.num(t.data -> 'food' -> 'f') - coalesce(s.f, 0))
    from t left join (select day, sum(calories) as k, sum(protein_g) as p, sum(carbs_g) as c, sum(fat_g) as f
                      from m group by day) as s on s.day = t.day
    where prep_private.num(t.data -> 'food' -> 'kcal') - coalesce(s.k, 0) >= 25
  )
  select day, meal, food, logged_at, calories, protein_g, carbs_g, fat_g,
    round(100 * calories / nullif(aim, 0)) as pct_of_days_calories,
    calories >= 0.5 * aim and meal is not null as big_meal
  from (select * from m union all select * from whole) as a;

-- ---------- training

create view coach.sets as
  with l as materialized (
    select e.id::date as day, e.data,
      -- body weight on that day, or the closest one before it
      coalesce((select prep_private.num(d.data -> 'weight') from public.prep_entries as d
                where d.user_id = e.user_id and d.kind = 'days' and d.id <= e.id
                  and prep_private.num(d.data -> 'weight') > 0 order by d.id desc limit 1),
               (select prep_private.num(d.data -> 'weight') from public.prep_entries as d
                where d.user_id = e.user_id and d.kind = 'days' and prep_private.num(d.data -> 'weight') > 0
                order by d.id limit 1)) as body
    from public.prep_entries as e
    where e.user_id = coach.who() and e.kind = 'logs' and e.id ~ '^\d{4}-\d\d-\d\d$'
  ),
  s as (
    select l.day, l.body, l.data ->> 'title' as workout, coalesce(prep_private.num(x.value -> 'o'), 99) as spot, x.key as exercise_id,
      x.value ->> 'name' as exercise, n.key::int + 1 as set_no, coach.arr(x.value -> 'target') ->> n.key::int as target_reps,
      prep_private.num(n.value -> 'w') as weight, coalesce(x.value ->> 'unit', 'lb') as unit,
      coalesce(n.value ->> 'help' = 'true', false) as assisted, prep_private.num(n.value -> 'r') as reps
    from l, jsonb_each(coach.obj(l.data -> 'ex')) as x, jsonb_each(coach.obj(x.value -> 'sets')) as n
    where jsonb_typeof(x.value) = 'object' and n.key ~ '^\d{1,2}$' and prep_private.num(n.value -> 'r') > 0
  )
  select day, workout, spot, exercise_id, exercise, set_no, target_reps, weight, unit, assisted, reps,
    case
      when target_reps !~ '^\s*\d+\s*(-\s*\d+\s*)?$' or target_reps is null then null
      when reps < substring(target_reps from '\d+')::numeric then 'under the rep target'
      when reps > substring(target_reps from '(\d+)\s*$')::numeric then 'over the rep target'
      else 'in the rep target' end as against_target,
    -- one number for how strong the set was: the single rep it points to. Assisted sets count body weight minus the help
    round((case when assisted then greatest(0, body * case unit when 'kg' then 0.4536 else 1 end - coalesce(weight, 0))
           else nullif(weight, 0) end) * (1 + reps / 30), 1) as est_1rm
  from s;

create view coach.lift_history as
  with a as (
    select day, workout, exercise, coach.slug(exercise) as k, min(spot) as spot, count(*) as sets_done, sum(reps) as total_reps,
      string_agg(case when assisted then coalesce('-' || weight::text || unit || ' help', 'assisted')
        when weight > 0 then weight::text || unit else 'body weight' end || ' x ' || reps, ', ' order by set_no) as sets,
      max(est_1rm) as est_1rm, max(reps) as top_reps,
      count(*) filter (where against_target = 'under the rep target') as sets_under_rep_target
    from coach.sets group by day, workout, exercise, coach.slug(exercise)
  ),
  b as (
    select *, lag(day) over w as last_day, lag(sets) over w as last_sets, lag(est_1rm) over w as last_1rm,
      lag(top_reps) over w as last_reps, max(est_1rm) over (w rows between unbounded preceding and 1 preceding) as best_before
    from a window w as (partition by k order by day)
  )
  select day, workout, spot, exercise, sets_done, sets, total_reps, sets_under_rep_target, est_1rm, last_day, last_sets,
    round(100 * (est_1rm - last_1rm) / nullif(last_1rm, 0), 1) as change_pct,
    case
      when last_day is null then 'first time'
      when est_1rm is not null and last_1rm is not null then
        -- within 1% is the same: body weight moves assisted sets a little every day
        case when est_1rm > last_1rm * 1.01 then 'up' when est_1rm < last_1rm * 0.99 then 'down' else 'same' end
      when top_reps > last_reps then 'up' when top_reps < last_reps then 'down' else 'same' end as against_last_time,
    round(100 * est_1rm / nullif(best_before, 0)) as pct_of_best
  from b;

create view coach.plan as
  select w.key as workout, w.value ->> 'title' as title,
    (select string_agg(d, ', ' order by o) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
       with ordinality as u (d, o) where p.data -> 'week' ->> d = w.key) as on_days,
    x.ordinality::int as spot, x.value ->> 'name' as exercise, x.value ->> 'id' as exercise_id,
    (select string_agg(r, ', ') from jsonb_array_elements_text(coach.arr(x.value -> 'sets')) as r) as rep_targets,
    jsonb_array_length(coach.arr(x.value -> 'sets')) as sets,
    nullif(x.value ->> 'warm', '') as warmups, nullif(x.value ->> 'note', '') as note
  from (select coach.entry('plan', 'current') as data) as p, jsonb_each(coach.obj(p.data -> 'workouts')) as w,
    jsonb_array_elements(coach.arr(w.value -> 'ex')) with ordinality as x
  where jsonb_typeof(w.value) = 'object';

create view coach.workouts as
  with l as materialized (
    select e.id::date as day, e.data, coach.goals(e.id::date) as g from public.prep_entries as e
    where e.user_id = coach.who() and e.kind = 'logs' and e.id ~ '^\d{4}-\d\d-\d\d$'
  ),
  h as materialized (
    select day, sum(sets_done) as sets, sum(total_reps) as reps, round(avg(pct_of_best)) as pct_of_best,
      sum(sets_under_rep_target) as under, count(*) filter (where against_last_time = 'up') as up,
      count(*) filter (where against_last_time = 'same') as same, count(*) filter (where against_last_time = 'down') as down
    from coach.lift_history group by day
  ),
  v as materialized (
    select day, round(sum(weight * reps) filter (where not assisted)) as volume,
      array_agg(exercise_id) || array_agg(coach.slug(exercise)) as did
    from coach.sets group by day
  ),
  p as materialized (select workout, spot, exercise, exercise_id from coach.plan)
  select l.day, trim(to_char(l.day, 'Day')) as weekday, l.data ->> 'title' as workout,
    case when l.data ->> 'done' = 'true' then 'finished' when l.data ->> 'skipped' = 'true' then 'skipped'
      when h.sets > 0 and l.day < coach.today() then 'started, never finished' when h.sets > 0 then 'under way'
      when l.day < coach.today() then 'opened, nothing logged' else 'opened' end as status,
    prep_private.num(l.data -> 'rating') as session_rating,
    coalesce(h.sets, 0) as sets_done, prep_private.num(l.g -> 'workouts' -> (l.data ->> 'workout')) as sets_planned,
    h.pct_of_best as intensity_pct_of_best, h.reps as total_reps, v.volume, h.under as sets_under_rep_target,
    h.up as lifts_up, h.same as lifts_same, h.down as lifts_down, nullif(trim(l.data ->> 'note'), '') as note,
    case when h.sets > 0 then (
      select string_agg(p.exercise, ', ' order by p.spot) from p
      where p.workout = l.data ->> 'workout' and p.exercise_id <> all (v.did) and coach.slug(p.exercise) <> all (v.did)
    ) end as planned_but_not_done
  from l left join h on h.day = l.day left join v on v.day = l.day;

create view coach.lifts as
  select l.exercise, n.times as times_done, l.day as last_done, l.sets as last_sets, l.est_1rm as last_est_1rm,
    l.against_last_time, l.change_pct, n.best_est_1rm, b.day as best_day, b.sets as best_sets,
    round(100 * (l.est_1rm - f.est_1rm) / nullif(f.est_1rm, 0), 1) as change_since_first_pct, f.day as first_done
  from (select distinct on (coach.slug(exercise)) *, coach.slug(exercise) as k from coach.lift_history
        order by coach.slug(exercise), day desc) as l
  join (select distinct on (coach.slug(exercise)) coach.slug(exercise) as k, day, est_1rm from coach.lift_history
        order by coach.slug(exercise), day) as f using (k)
  join (select distinct on (coach.slug(exercise)) coach.slug(exercise) as k, day, sets from coach.lift_history
        order by coach.slug(exercise), est_1rm desc nulls last, day desc) as b using (k)
  join (select coach.slug(exercise) as k, count(*) as times, max(est_1rm) as best_est_1rm from coach.lift_history
        group by 1) as n using (k);

-- ---------- one row per day, with the days nothing was logged

create view coach.days as
  with span as (
    select x::date as day from generate_series(
      (select min(id)::date from public.prep_entries where user_id = coach.who() and kind in ('days', 'logs')
         and id ~ '^\d{4}-\d\d-\d\d$'), coach.today(), interval '1 day') as x
  ),
  a as (
    select day, coach.entry('days', day::text) as d, coach.entry('logs', day::text) as l, coach.goals(day) as g from span
  ),
  b as materialized (
    select a.*, g -> 'workouts' ? coalesce(nullif(l ->> 'workout', ''), g ->> 'planned') is true as train,
      prep_private.num(d -> 'weight') as weight, prep_private.num(d -> 'food' -> 'kcal') as kcal
    from a
  ),
  c as (
    select b.*, g -> 'food' -> case when train then 'train' else 'rest' end as aim,
      (select avg(w.weight) from b as w where w.day between b.day - 6 and b.day) as average
    from b
  ),
  e as (select c.*, prep_private.num(aim -> 'kcal') as aim_kcal from c),
  s as (
    select s.day, s.parts from prep_private.scores as s where s.user_id = coach.who()
  ),
  m as materialized (
    select distinct on (day) day, food || ', ' || round(calories) || ' calories' as biggest
    from coach.meals where meal is not null order by day, calories desc nulls last
  ),
  t as materialized (select * from coach.workouts),
  w as (
    select '{"food": 35, "workout": 20, "steps": 15, "cardio": 10, "water": 10, "supps": 5, "weight": 5}'::jsonb
      || coalesce((select c.rules from prep_private.members as m join prep_private.crews as c on c.id = m.crew
                   where m.coached), '{}') as worth
  )
  select e.day, trim(to_char(e.day, 'Day')) as weekday, case when train then 'training day' else 'rest day' end as day_type,
    weight as weight_lb, round(average, 1) as weight_7_day_average,
    kcal as calories, aim_kcal as calorie_target, kcal - aim_kcal as calories_over_target,
    case
      when kcal is null then 'no food logged'
      when aim_kcal is null then null
      when kcal >= aim_kcal * 1.25 then 'way over: ' || round(kcal - aim_kcal) || ' calories above target, a cheat meal or cheat day'
      when kcal > aim_kcal * 1.05 then 'over'
      when e.day = coach.today() then 'day not over: ' || round(aim_kcal - kcal) || ' calories left'
      when kcal >= aim_kcal * 0.95 then 'on target'
      when kcal >= aim_kcal * 0.75 then 'under'
      else 'far under, or not everything was logged' end as food_verdict,
    m.biggest as biggest_meal,
    prep_private.num(d -> 'food' -> 'p') as protein_g, prep_private.num(aim -> 'p') as protein_target,
    prep_private.num(d -> 'food' -> 'c') as carbs_g, prep_private.num(aim -> 'c') as carbs_target,
    prep_private.num(d -> 'food' -> 'f') as fat_g, prep_private.num(aim -> 'f') as fat_target,
    prep_private.num(d -> 'steps') as steps, prep_private.num(g -> 'steps') as steps_target,
    prep_private.num(d -> 'water') as water_oz, prep_private.num(g -> 'water') as water_target,
    coalesce(d -> 'cardio' ->> 'done' = 'true', false) as cardio_done,
    case when d -> 'cardio' ->> 'done' = 'true' then
      concat_ws(', ', coalesce(d -> 'cardio' ->> 'type', 'cardio'), (d -> 'cardio' ->> 'min') || ' min',
        (d -> 'cardio' ->> 'mph') || ' mph', (d -> 'cardio' ->> 'incline') || '% incline') end as cardio,
    (select string_agg(x.key, ', ') from jsonb_each_text(coach.obj(d -> 'supps')) as x where x.value = 'true') as supplements,
    case when train then coalesce(l ->> 'title',
      coach.entry('plan', 'current') -> 'workouts' -> (g ->> 'planned') ->> 'title') end as workout,
    case when t.status is not null then t.status when not train then null
      when e.day < coach.today() then 'missed, nothing logged' else 'not started' end as workout_status,
    t.session_rating, t.intensity_pct_of_best, nullif(trim(d ->> 'note'), '') as note,
    round(prep_private.num(w.worth -> 'food') * prep_private.num(s.parts -> 'food'), 1) as food_points,
    (select round(100 * sum(prep_private.num(w.worth -> p.key) * prep_private.num(p.value))
                      / nullif(sum(prep_private.num(w.worth -> p.key)), 0))
     from jsonb_each(coach.obj(s.parts)) as p where jsonb_typeof(p.value) = 'number') as day_score
  from e cross join w left join s on s.day = e.day left join t on t.day = e.day left join m on m.day = e.day;

create view coach.weeks as
  with a as (
    select date_trunc('week', day)::date as week_of, count(*) as days, count(weight_lb) as weigh_ins,
      round(avg(weight_lb), 1) as average_weight, count(calories) as days_food_logged,
      round(avg(calories) filter (where day < coach.today())) as average_calories, round(avg(calorie_target)) as average_calorie_target,
      count(*) filter (where calories >= calorie_target * 1.25) as days_way_over,
      count(*) filter (where calories > calorie_target * 1.05 and calories < calorie_target * 1.25) as days_over,
      round(avg(protein_g) filter (where day < coach.today())) as average_protein, round(avg(protein_target)) as protein_target,
      round(avg(steps)) as average_steps, max(steps_target) as steps_target, round(avg(water_oz)) as average_water_oz,
      count(*) filter (where cardio_done) as cardio_sessions, count(*) filter (where workout_status = 'finished') as workouts_finished,
      count(*) filter (where day_type = 'training day' and (day < coach.today() or workout_status = 'finished')) as workouts_due,
      round(avg(session_rating), 1) as average_session_rating, round(avg(day_score)) as average_day_score
    from coach.days group by 1
  )
  select a.*, round(average_weight - lag(average_weight) over w, 1) as weight_change,
    round(100 * (average_weight - lag(average_weight) over w) / nullif(lag(average_weight) over w, 0), 2) as weight_change_pct
  from a window w as (order by week_of);

-- ---------- the plan

create view coach.targets as
  with a as (select prep_private.goals(coach.who(), coach.today()) as g, coach.entry('settings', 'app') as s)
  select k as day_type, prep_private.num(f -> 'kcal') as calories, prep_private.num(f -> 'p') as protein_g,
    prep_private.num(f -> 'c') as carbs_g, prep_private.num(f -> 'f') as fat_g,
    4 * prep_private.num(f -> 'p') + 4 * prep_private.num(f -> 'c') + 9 * prep_private.num(f -> 'f') as calories_in_those_macros,
    prep_private.num(g -> 'steps') as steps_a_day, prep_private.num(g -> 'water') as water_oz_a_day,
    prep_private.num(g -> 'cardio') as cardio_sessions_a_week,
    coalesce(case t when 'rest' then prep_private.num(s -> 'cardio' -> 'restMin') end, prep_private.num(s -> 'cardio' -> 'min'))
      as cardio_minutes, g -> 'supps' as supplements
  from a, (values ('training', 'train'), ('rest', 'rest')) as v (k, t), lateral (select g -> 'food' -> t as f) as y;

-- ---------- changing the plan

create table coach.changes (
  id        int         generated always as identity primary key,
  at        timestamptz not null default now(),
  what      text        not null,
  why       text        not null,
  kind      text        not null,
  entry     text        not null,
  put       jsonb       not null, -- what was merged in
  before    jsonb       not null, -- what to merge in to go back
  undone_at timestamptz
);
alter table coach.changes enable row level security;

create function coach.back(base jsonb, patch jsonb) returns jsonb
  language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(base) = 'object' and jsonb_typeof(patch) = 'object' then
      (select coalesce(jsonb_object_agg(p.key, coach.back(base -> p.key, p.value)), '{}') from jsonb_each(patch) as p)
    else coalesce(base, 'null') end
$$;

create function coach.put(p_kind text, p_entry text, p_patch jsonb, p_what text, p_why text) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  now_ jsonb;
  n int;
begin
  if coalesce(trim(p_why), '') = '' then raise exception 'Say why: pass why => ''...''.'; end if;
  select data into now_ from public.prep_entries
    where user_id = coach.who() and kind = p_kind and id = p_entry for update;
  if now_ is null then raise exception 'There is no % yet.', p_kind; end if;
  if prep_private.prep_merge(now_, p_patch) = now_ then raise exception 'Nothing would change: it already says that.'; end if;
  insert into coach.changes (what, why, kind, entry, put, before)
    values (p_what, trim(p_why), p_kind, p_entry, p_patch, coach.back(now_, p_patch)) returning id into n;
  update public.prep_entries set data = prep_private.prep_merge(data, p_patch), updated_at = now()
    where user_id = coach.who() and kind = p_kind and id = p_entry;
  return format('Saved as change %s: %s. It shows the next time the app opens. To take it back: select coach.undo(%s);', n, p_what, n);
end
$$;

create function coach.undo(change_id int) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  c coach.changes;
  now_ jsonb;
begin
  select * into c from coach.changes where id = change_id for update;
  if c.id is null then raise exception 'There is no change %.', change_id; end if;
  if c.undone_at is not null then raise exception 'Change % was already taken back.', change_id; end if;
  select data into now_ from public.prep_entries
    where user_id = coach.who() and kind = c.kind and id = c.entry for update;
  if prep_private.prep_merge(now_, c.put) <> now_ then
    raise exception 'That part of the plan was changed again after change %. Undo the newer one first, or set it directly.', change_id;
  end if;
  update public.prep_entries set data = prep_private.prep_merge(data, c.before), updated_at = now()
    where user_id = coach.who() and kind = c.kind and id = c.entry;
  update coach.changes set undone_at = now() where id = change_id;
  return format('Took back change %s: %s.', change_id, c.what);
end
$$;

-- Food goes in as one kind of day at a time: day => 'training' or 'rest'. Leave out what stays the same.
create function coach.set_targets(why text, day text default null, calories int default null, protein int default null,
    carbs int default null, fat int default null, steps int default null, water_oz int default null,
    cardio_sessions int default null, cardio_minutes int default null, cardio_rest_day_minutes int default null) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  s jsonb := coach.entry('settings', 'app');
  patch jsonb := '{}';
  says text[] := '{}';
  t text;
  old jsonb;
  new jsonb;
  adds numeric;
  k text;
begin
  if num_nonnulls(calories, protein, carbs, fat) > 0 then
    t := case lower(trim(day)) when 'training' then 'train' when 'train' then 'train' when 'rest' then 'rest' end;
    if t is null then raise exception 'Say which kind of day: day => ''training'' or day => ''rest''.'; end if;
    old := coach.obj(s -> 'macros' -> t);
    new := old || jsonb_strip_nulls(jsonb_build_object('kcal', calories, 'p', protein, 'c', carbs, 'f', fat));
    if num_nulls(prep_private.num(new -> 'kcal'), prep_private.num(new -> 'p'), prep_private.num(new -> 'c'),
                 prep_private.num(new -> 'f')) > 0 then
      raise exception 'Give calories, protein, carbs and fat together.';
    end if;
    if prep_private.num(new -> 'kcal') < 1600 then raise exception 'No day goes under 1,600 calories.'; end if;
    if prep_private.num(new -> 'kcal') > 5000 then raise exception '% calories is too high to be right.', new ->> 'kcal'; end if;
    if prep_private.num(new -> 'p') not between 80 and 350 or prep_private.num(new -> 'c') not between 20 and 900
       or prep_private.num(new -> 'f') not between 30 and 200 then
      raise exception 'Those macros are out of range: protein 80 to 350 g, carbs 20 to 900 g, fat 30 to 200 g.';
    end if;
    adds := 4 * prep_private.num(new -> 'p') + 4 * prep_private.num(new -> 'c') + 9 * prep_private.num(new -> 'f');
    if abs(adds - prep_private.num(new -> 'kcal')) > 0.03 * prep_private.num(new -> 'kcal') then
      raise exception 'The macros add up to % calories, not %. Make them match.', round(adds), new ->> 'kcal';
    end if;
    patch := jsonb_build_object('macros', jsonb_build_object(t, new));
    says := says || format('%s day %s calories, %sP %sC %sF (was %s calories, %sP %sC %sF)',
      case t when 'train' then 'training' else 'rest' end, new ->> 'kcal', new ->> 'p', new ->> 'c', new ->> 'f',
      coalesce(old ->> 'kcal', '?'), coalesce(old ->> 'p', '?'), coalesce(old ->> 'c', '?'), coalesce(old ->> 'f', '?'));
  end if;
  if steps is not null then
    if steps not between 3000 and 30000 then raise exception 'Steps go from 3,000 to 30,000 a day.'; end if;
    select max(x.key) into k from jsonb_each(coach.obj(s -> 'stepGoals')) as x where x.key <= coach.today()::text;
    says := says || format('%s steps a day (was %s)', steps, coalesce(s -> 'stepGoals' ->> k, s ->> 'stepGoal', '?'));
    patch := patch || case when k is null then jsonb_build_object('stepGoal', steps)
      else jsonb_build_object('stepGoals', jsonb_build_object(k, steps)) end;
  end if;
  if water_oz is not null then
    if water_oz not between 60 and 200 then raise exception 'Water goes from 60 to 200 oz a day.'; end if;
    says := says || format('%s oz of water a day (was %s)', water_oz, coalesce(s ->> 'waterGoal', '100'));
    patch := patch || jsonb_build_object('waterGoal', water_oz);
  end if;
  if num_nonnulls(cardio_sessions, cardio_minutes, cardio_rest_day_minutes) > 0 then
    if coalesce(cardio_sessions, 0) not between 0 and 7 then raise exception 'Cardio goes from 0 to 7 sessions a week.'; end if;
    if coalesce(cardio_minutes, 30) not between 5 and 75 or coalesce(cardio_rest_day_minutes, 30) not between 5 and 75 then
      raise exception 'A cardio session goes from 5 to 75 minutes.'; end if;
    new := jsonb_strip_nulls(jsonb_build_object('perWeek', cardio_sessions, 'min', cardio_minutes, 'restMin', cardio_rest_day_minutes));
    says := says || format('cardio %s a week, %s min, %s min on rest days (was %s a week, %s min, %s min)',
      coalesce(cardio_sessions::text, s -> 'cardio' ->> 'perWeek', '3'), coalesce(cardio_minutes::text, s -> 'cardio' ->> 'min', '?'),
      coalesce(cardio_rest_day_minutes::text, s -> 'cardio' ->> 'restMin', '?'), coalesce(s -> 'cardio' ->> 'perWeek', '3'),
      coalesce(s -> 'cardio' ->> 'min', '?'), coalesce(s -> 'cardio' ->> 'restMin', '?'));
    patch := patch || jsonb_build_object('cardio', new);
  end if;
  if patch = '{}' then raise exception 'Give at least one new target.'; end if;
  return coach.put('settings', 'app', patch, array_to_string(says, '; '), why);
end
$$;

-- The whole list for one workout, in order. An exercise that keeps its name keeps its history.
-- exercises => '[{"name": "Cable Fly", "sets": ["8-10", "8-10"], "note": ""}]'
create function coach.set_workout(why text, workout text, exercises jsonb, title text default null) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  p jsonb := coach.entry('plan', 'current');
  k text;
  old jsonb;
  list jsonb := '[]';
  e jsonb;
  was jsonb;
  name_ text;
  sets_ jsonb;
  id_ text;
  used text[];
  gone text;
  won text;
begin
  select x.key into k from jsonb_each(coach.obj(p -> 'workouts')) as x
    where x.key = coach.slug(workout) or coach.slug(x.value ->> 'title') = coach.slug(workout) order by x.key <> coach.slug(workout) limit 1;
  k := coalesce(k, coach.slug(workout));
  if k = '' then raise exception 'Say which workout.'; end if;
  old := coach.obj(p -> 'workouts' -> k);
  if jsonb_typeof(exercises) is distinct from 'array' or jsonb_array_length(exercises) not between 1 and 20 then
    raise exception 'exercises has to be a list of 1 to 20 exercises.';
  end if;
  select coalesce(array_agg(o.value ->> 'id'), '{}') into used from jsonb_array_elements(coach.arr(old -> 'ex')) as o
    where exists (select 1 from jsonb_array_elements(exercises) as n where coach.slug(n.value ->> 'name') = coach.slug(o.value ->> 'name'));
  for e in select value from jsonb_array_elements(exercises) loop
    name_ := left(trim(e ->> 'name'), 80);
    if coalesce(name_, '') = '' then raise exception 'Every exercise needs a name.'; end if;
    if exists (select 1 from jsonb_array_elements(list) as x where coach.slug(x.value ->> 'name') = coach.slug(name_)) then
      raise exception '% is in there twice.', name_;
    end if;
    select o.value into was from jsonb_array_elements(coach.arr(old -> 'ex')) as o where coach.slug(o.value ->> 'name') = coach.slug(name_) limit 1;
    sets_ := coalesce(e -> 'sets', was -> 'sets');
    if jsonb_typeof(sets_) is distinct from 'array' or jsonb_array_length(sets_) not between 1 and 10
       or exists (select 1 from jsonb_array_elements_text(sets_) as r where r !~ '^\s*\d{1,2}\s*(-\s*\d{1,2}\s*)?$') then
      raise exception '% needs sets as a list of rep targets, one per set, such as ["8-10", "8-10"].', name_;
    end if;
    select jsonb_agg(replace(r, ' ', '') order by o) into sets_ from jsonb_array_elements_text(sets_) with ordinality as x (r, o);
    id_ := was ->> 'id';
    if id_ is null then
      id_ := k || '-' || coach.slug(name_);
      while id_ = any (used) loop id_ := id_ || '-2'; end loop;
      used := used || id_;
    end if;
    list := list || jsonb_build_array(jsonb_build_object('id', id_, 'name', name_, 'sets', sets_,
      'warm', left(coalesce(e ->> 'warmups', was ->> 'warm', ''), 10), 'note', left(coalesce(e ->> 'note', was ->> 'note', ''), 300)));
  end loop;
  select string_agg(o.value ->> 'name', ', ') into gone from jsonb_array_elements(coach.arr(old -> 'ex')) as o
    where not exists (select 1 from jsonb_array_elements(list) as n where n.value ->> 'id' = o.value ->> 'id');
  select string_agg(n.value ->> 'name', ', ') into won from jsonb_array_elements(list) as n
    where not exists (select 1 from jsonb_array_elements(coach.arr(old -> 'ex')) as o where n.value ->> 'id' = o.value ->> 'id');
  return coach.put('plan', 'current', jsonb_build_object('workouts', jsonb_build_object(k, jsonb_build_object(
      'title', coalesce(nullif(left(trim(title), 40), ''), old ->> 'title', left(initcap(workout), 40)),
      'order', coalesce(old -> 'order', to_jsonb((select count(*) from jsonb_each(coach.obj(p -> 'workouts'))))), 'ex', list))),
    coalesce(old ->> 'title', initcap(workout)) || ': ' || jsonb_array_length(list) || case jsonb_array_length(list) when 1 then ' exercise' else ' exercises' end || coalesce(', adds ' || won, '')
      || coalesce(', drops ' || gone, ''), why);
end
$$;

-- One exercise for another in the same spot, with the same sets.
create function coach.swap_exercise(why text, workout text, old_exercise text, new_exercise text) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  w text;
  list jsonb;
begin
  select x.key, x.value -> 'ex' into w, list from jsonb_each(coach.obj(coach.entry('plan', 'current') -> 'workouts')) as x
    where x.key = coach.slug(workout) or coach.slug(x.value ->> 'title') = coach.slug(workout) order by x.key <> coach.slug(workout) limit 1;
  if w is null then raise exception 'There is no workout called %.', workout; end if;
  if coalesce(trim(new_exercise), '') = '' then raise exception 'Say what to do instead.'; end if;
  if not exists (select 1 from jsonb_array_elements(coach.arr(list)) as e where coach.slug(e.value ->> 'name') = coach.slug(old_exercise)) then
    raise exception '% is not in %. It has: %.', old_exercise, w,
      (select string_agg(e.value ->> 'name', ', ') from jsonb_array_elements(coach.arr(list)) as e);
  end if;
  if exists (select 1 from jsonb_array_elements(list) as e where coach.slug(e.value ->> 'name') = coach.slug(new_exercise)) then
    raise exception '% is already in %.', new_exercise, w;
  end if;
  select jsonb_agg(case when coach.slug(e.value ->> 'name') = coach.slug(old_exercise)
      then e.value || jsonb_build_object('name', left(trim(new_exercise), 80), 'note', '') else e.value end order by e.ordinality)
    into list from jsonb_array_elements(list) with ordinality as e;
  return coach.put('plan', 'current', jsonb_build_object('workouts', jsonb_build_object(w, jsonb_build_object('ex', list))),
    format('%s: %s instead of %s', initcap(w), trim(new_exercise), old_exercise), why);
end
$$;

-- weekday => 'mon' and so on. workout => one from the plan, or 'rest'.
create function coach.set_day(why text, weekday text, workout text) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  p jsonb := coach.entry('plan', 'current');
  d text := left(lower(trim(weekday)), 3);
  w text;
begin
  if d is null or d <> all (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) then raise exception 'weekday has to be mon to sun.'; end if;
  if lower(trim(workout)) in ('rest', 'off', '') then w := '';
  else
    select x.key into w from jsonb_each(coach.obj(p -> 'workouts')) as x
      where x.key = coach.slug(workout) or coach.slug(x.value ->> 'title') = coach.slug(workout) order by x.key <> coach.slug(workout) limit 1;
    if w is null then raise exception 'There is no workout called %. Make it first with coach.set_workout.', workout; end if;
  end if;
  return coach.put('plan', 'current', jsonb_build_object('week', jsonb_build_object(d, w)),
    format('%s: %s instead of %s', initcap(d), coalesce(nullif(w, ''), 'rest'), coalesce(nullif(p -> 'week' ->> d, ''), 'rest')), why);
end
$$;

-- ---------- what stands out, and everything at once

create view coach.heads_up as
  with every as materialized (select * from coach.days),
  recent as (select * from every where day > coach.today() - 14),
  past as (select * from recent where day < coach.today())
  select day, 'food' as about, weekday || ': ' || round(calories_over_target) || ' calories over target'
      || coalesce('. Biggest meal: ' || biggest_meal, '') as what
    from recent where calories >= calorie_target * 1.25
  union all select day, 'food', weekday || ': one meal was ' || pct_of_days_calories || '% of the day''s calories (' || food || ', '
      || round(calories) || ')' from (select m.*, trim(to_char(m.day, 'Day')) as weekday from coach.meals as m) as m
    where big_meal and day > coach.today() - 14 and not exists (select 1 from recent as r where r.day = m.day and r.calories >= r.calorie_target * 1.25)
  union all select day, 'food', weekday || ': no food logged' from past where calories is null
  union all select coach.today(), 'food', 'Protein averaged ' || round(avg(protein_g)) || ' g over the last 7 days, target '
      || round(avg(protein_target)) from past where day >= coach.today() - 7 and protein_g is not null
    having avg(protein_g) < 0.85 * avg(protein_target)
  union all select day, 'training', weekday || ': ' || coalesce(workout, 'workout') || ' ' || workout_status from past
    where workout_status is not null and workout_status <> 'finished'
  union all select day, 'training', exercise || ' down ' || abs(change_pct) || '%: ' || sets || ' (last time ' || last_sets || ')'
    from coach.lift_history where against_last_time = 'down' and change_pct <= -5 and day > coach.today() - 14
  union all select day, 'training', workout || ' session rated ' || session_rating || ' of 10' from coach.workouts
    where session_rating <= 5 and day > coach.today() - 14
  union all select day, 'note', 'Wrote: "' || note || '"' from coach.workouts where note is not null and day > coach.today() - 14
  union all select coach.today(), 'steps', 'Steps averaged ' || round(avg(steps)) || ' over the last 7 days, target ' || max(steps_target)
    from past where day >= coach.today() - 7 and steps is not null having avg(steps) < 0.85 * max(steps_target)
  union all select coach.today(), 'weight', 'No weigh-in since ' || coalesce(max(day)::text, 'the start') from every
    where weight_lb is not null having coalesce(max(day), '2000-01-01') < coach.today() - 2
  union all select week_of, 'weight', 'Average weight moved ' || weight_change || ' lb (' || weight_change_pct || '%) from the week before'
    from coach.weeks where week_of = date_trunc('week', coach.today())::date - 7 and weigh_ins >= 3
      and (weight_change_pct > 0 or weight_change_pct < -1.2)
  union all select coach.today(), 'targets', initcap(day_type) || ' day is set to ' || calories || ' calories, but its macros add up to '
      || calories_in_those_macros from coach.targets where abs(calories - calories_in_those_macros) > 0.05 * calories;

create function coach.brief(p_days int default 14) returns jsonb
  language sql stable set search_path = ''
as $$
  with n as (select coach.today() - least(greatest(coalesce(p_days, 14), 1), 120) as since),
  h as materialized (select * from coach.lift_history)
  select jsonb_strip_nulls(jsonb_build_object(
    'today', to_char(coach.today(), 'YYYY-MM-DD, FMDay'),
    'show_date', coach.entry('settings', 'app') ->> 'show',
    'days_to_show', case when coach.entry('settings', 'app') ->> 'show' ~ '^\d{4}-\d\d-\d\d$'
      then (coach.entry('settings', 'app') ->> 'show')::date - coach.today() end,
    'stage_weight_goal', coach.entry('settings', 'app') -> 'goalWeight',
    'about', coach.entry('settings', 'app') -> 'about',
    'goals', coach.entry('plan', 'why') -> 'goals',
    'heads_up', (select jsonb_agg(jsonb_build_object('day', day, 'about', about, 'what', what) order by day desc, about) from coach.heads_up),
    'targets', (select jsonb_agg(to_jsonb(t) order by day_type desc) from coach.targets as t),
    'weeks', (select jsonb_agg(to_jsonb(w) order by week_of desc) from (select * from coach.weeks order by week_of desc limit 8) as w),
    'days', (select jsonb_agg(to_jsonb(d) order by day desc) from coach.days as d, n where day > since),
    'meals', (select jsonb_agg(to_jsonb(m) order by day desc, logged_at) from coach.meals as m, n where day > greatest(since, coach.today() - 14)),
    'workouts', (select jsonb_agg(to_jsonb(w) || jsonb_build_object('lifts', (
        select jsonb_agg(jsonb_build_object('exercise', exercise, 'sets', sets, 'last_time', last_sets, 'against_last_time', against_last_time,
          'change_pct', change_pct) order by spot, exercise) from h where h.day = w.day)) order by day desc)
      from coach.workouts as w, n where day > since),
    'best_lifts', (select jsonb_agg(to_jsonb(l) order by last_done desc, exercise) from coach.lifts as l),
    'plan', (select jsonb_object_agg(workout, x) from (
      select workout, jsonb_build_object('title', max(title), 'on_days', max(on_days), 'exercises', jsonb_agg(jsonb_build_object(
        'name', exercise, 'sets', rep_targets, 'note', note) order by spot)) as x from coach.plan group by workout) as p),
    'your_last_changes', (select jsonb_agg(to_jsonb(c) order by id desc) from (
      select id, (at at time zone coach.zone())::date as day, what, why, undone_at is not null as undone from coach.changes order by id desc limit 10) as c)
  ))
$$;

-- ---------- notes for whoever opens the database

comment on schema coach is 'START HERE if you are the coach. select coach.brief(); returns everything about the person you coach. Only read and change things in this schema.';
comment on function coach.brief(int) is 'Everything at once: heads-ups, targets, weeks, days, meals, workouts with every set, best lifts, the plan, recent changes. coach.brief(60) goes back 60 days.';
comment on view coach.heads_up is 'What stands out in the last 14 days: cheat meals, days over target, missed workouts, lifts going down, bad sessions, notes, slow weigh-ins.';
comment on view coach.days is 'One row per day: weight, food against target with a verdict, steps, water, cardio, supplements, workout, session rating, points. Empty means not logged.';
comment on view coach.meals is 'Every meal logged. big_meal means at least half of that day''s calories in one meal.';
comment on view coach.weeks is 'One row per week, Monday first: average weight and how it moved, food, steps, cardio, workouts.';
comment on view coach.workouts is 'One row per workout. session_rating is how it felt to them, 1 to 10. intensity_pct_of_best compares the top sets with their best before that day: 100 matched it, above 100 is a record, under 95 is an easy or bad day.';
comment on view coach.sets is 'Every set: rep target, weight, reps. When assisted is true, weight is the pounds the machine takes off, so less is stronger. No weight means body weight.';
comment on view coach.lift_history is 'Every exercise of every workout next to the time before.';
comment on view coach.lifts is 'One row per exercise: last time, best ever, change since the first time.';
comment on view coach.plan is 'The training split: every exercise with its rep targets, one per set.';
comment on view coach.targets is 'Current daily targets for training days and rest days.';
comment on table coach.changes is 'Every change made to the plan from here, with why. Undo with coach.undo(id).';
comment on function coach.set_targets(text, text, int, int, int, int, int, int, int, int, int) is 'select coach.set_targets(why => ''...'', day => ''training'', calories => 2300, protein => 180, carbs => 270, fat => 55); also steps, water_oz, cardio_sessions, cardio_minutes, cardio_rest_day_minutes.';
comment on function coach.set_workout(text, text, jsonb, text) is 'Replaces the whole list of one workout: select coach.set_workout(why => ''...'', workout => ''push'', exercises => ''[{"name": "Cable Fly", "sets": ["8-10", "8-10"]}]'');';
comment on function coach.swap_exercise(text, text, text, text) is 'select coach.swap_exercise(why => ''...'', workout => ''push'', old_exercise => ''...'', new_exercise => ''...'');';
comment on function coach.set_day(text, text, text) is 'select coach.set_day(why => ''...'', weekday => ''thu'', workout => ''rest'');';
comment on table public.prep_entries is 'Raw app entries of more than one person. A coach never reads or changes this directly: use the coach schema.';

revoke all on schema coach from public, anon, authenticated;
revoke all on all tables in schema coach from public, anon, authenticated;
revoke all on all functions in schema coach from public, anon, authenticated;
