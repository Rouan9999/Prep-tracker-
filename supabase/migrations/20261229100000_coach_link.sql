-- 1. How the day felt (`days/{date}.feel`, 1 rough to 5 great) and the Monday check-in join what a coach sees.
-- 2. A coach can be let in with a link that reaches one person only. The person makes it in the app, where it is shown
--    once; only its hash is kept. The edge function `coach` is the door: it knows nothing but the key in its address.

-- Whoever the link belongs to. Without a link, on a direct connection, it is still the one with `coached` on.
create or replace function coach.who() returns uuid
  language sql stable set search_path = ''
as $$ select coalesce(nullif(current_setting('coach.who', true), '')::uuid,
                      (select user_id from prep_private.members where coached and user_id is not null)) $$;

create or replace function coach.zone() returns text
  language sql stable set search_path = ''
as $$ select coalesce((select c.tz from prep_private.members as m join prep_private.crews as c on c.id = m.crew
                       where m.user_id = coach.who()), 'UTC') $$;

alter table coach.changes add column user_id uuid not null default coach.who() references auth.users (id) on delete cascade;

create or replace view coach.days as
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
                   where m.user_id = coach.who()), '{}') as worth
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
     from jsonb_each(coach.obj(s.parts)) as p where jsonb_typeof(p.value) = 'number') as day_score,
    prep_private.num(d -> 'feel') as feeling
  from e cross join w left join s on s.day = e.day left join t on t.day = e.day left join m on m.day = e.day;

create or replace view coach.weeks as
  with every as materialized (select * from coach.days),
  a as (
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
    from every group by 1
  ),
  f as (
    select date_trunc('week', day)::date as week_of, round(avg(feeling), 1) as average_feeling,
      count(*) filter (where feeling <= 2) as days_felt_low
    from every group by 1
  )
  select a.*, round(average_weight - lag(average_weight) over w, 1) as weight_change,
    round(100 * (average_weight - lag(average_weight) over w) / nullif(lag(average_weight) over w, 0), 2) as weight_change_pct,
    f.average_feeling, f.days_felt_low
  from a join f using (week_of) window w as (order by week_of);

create or replace view coach.heads_up as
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
  union all select day, 'feeling', weekday || ': felt ' || case feeling when 1 then 'rough' else 'low' end || ', ' || feeling || ' of 5'
      || coalesce('. Wrote: "' || note || '"', '') from recent where feeling <= 2
  union all select day, 'note', weekday || ', wrote: "' || note || '"' from recent where note is not null and coalesce(feeling, 3) > 2
  union all select coach.today(), 'feeling', 'Feeling averaged ' || round(avg(feeling), 1) || ' of 5 over the last 7 days'
    from recent where day > coach.today() - 7 and feeling is not null having avg(feeling) < 2.75 and count(*) >= 3
  union all select coach.today(), 'steps', 'Steps averaged ' || round(avg(steps)) || ' over the last 7 days, target ' || max(steps_target)
    from past where day >= coach.today() - 7 and steps is not null having avg(steps) < 0.85 * max(steps_target)
  union all select coach.today(), 'weight', 'No weigh-in since ' || coalesce(max(day)::text, 'the start') from every
    where weight_lb is not null having coalesce(max(day), '2000-01-01') < coach.today() - 2
  union all select week_of, 'weight', 'Average weight moved ' || weight_change || ' lb (' || weight_change_pct || '%) from the week before'
    from coach.weeks where week_of = date_trunc('week', coach.today())::date - 7 and weigh_ins >= 3
      and (weight_change_pct > 0 or weight_change_pct < -1.2)
  union all select coach.today(), 'targets', initcap(day_type) || ' day is set to ' || calories || ' calories, but its macros add up to '
      || calories_in_those_macros from coach.targets where abs(calories - calories_in_those_macros) > 0.05 * calories;

create or replace function coach.put(p_kind text, p_entry text, p_patch jsonb, p_what text, p_why text) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  now_ jsonb;
  n int;
begin
  if coalesce(trim(p_why), '') = '' then raise exception 'Say why.'; end if;
  select data into now_ from public.prep_entries
    where user_id = coach.who() and kind = p_kind and id = p_entry for update;
  if now_ is null then raise exception 'There is no % yet.', p_kind; end if;
  if prep_private.prep_merge(now_, p_patch) = now_ then raise exception 'Nothing would change: it already says that.'; end if;
  insert into coach.changes (what, why, kind, entry, put, before)
    values (p_what, trim(p_why), p_kind, p_entry, p_patch, coach.back(now_, p_patch)) returning id into n;
  update public.prep_entries set data = prep_private.prep_merge(data, p_patch), updated_at = now()
    where user_id = coach.who() and kind = p_kind and id = p_entry;
  return format('Saved as change %s: %s. It shows the next time the app opens. To take it back, undo change %s.', n, p_what, n);
end
$$;

create or replace function coach.undo(change_id int) returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  c coach.changes;
  now_ jsonb;
begin
  select * into c from coach.changes where id = change_id and user_id = coach.who() for update;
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

create or replace function coach.brief(p_days int default 14) returns jsonb
  language sql stable set search_path = ''
as $$
  with n as (select coach.today() - least(greatest(coalesce(p_days, 14), 1), 120) as since),
  h as materialized (select * from coach.lift_history)
  select jsonb_strip_nulls(jsonb_build_object(
    'today', to_char(coach.today(), 'YYYY-MM-DD, FMDay'),
    'show_date', coach.entry('settings', 'app') ->> 'show',
    'days_to_show', case when coach.entry('settings', 'app') ->> 'show' ~ '^\d{4}-\d\d-\d\d$'
      then (coach.entry('settings', 'app') ->> 'show')::date - coach.today() end,
    'check_in', jsonb_build_object(
      'when', 'every Monday morning', 'is_today', extract(isodow from coach.today()) = 1,
      'next', coach.today() + (8 - extract(isodow from coach.today())::int) % 7,
      'last_full_week_starts', date_trunc('week', coach.today())::date - 7),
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
      select id, (at at time zone coach.zone())::date as day, what, why, undone_at is not null as undone from coach.changes
        where user_id = coach.who() order by id desc limit 10) as c)
  ))
$$;

comment on view coach.days is 'One row per day: weight, food against target with a verdict, steps, water, cardio, supplements, workout, session rating, feeling (1 rough, 2 low, 3 OK, 4 good, 5 great), points. Empty means not logged.';

-- ---------- the link

create table prep_private.coach_keys (
  user_id uuid        primary key references auth.users (id) on delete cascade,
  hash    text        not null unique,
  made_at timestamptz not null default now(),
  used_at timestamptz
);
alter table prep_private.coach_keys enable row level security;
revoke all on prep_private.coach_keys from public, anon, authenticated;

-- For the signed-in person, about their own link: 'look' at it, make a 'new' one (the old one stops working), or 'off'.
create function public.prep_coach_link(p_do text default 'look') returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  k text;
begin
  if me is null or not exists (select 1 from prep_private.members where user_id = me) then
    raise exception 'Not for this account.' using errcode = '42501';
  end if;
  if p_do = 'new' then
    k := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    insert into prep_private.coach_keys (user_id, hash) values (me, encode(sha256(convert_to(k, 'UTF8')), 'hex'))
      on conflict (user_id) do update set hash = excluded.hash, made_at = now(), used_at = null;
  elsif p_do = 'off' then
    delete from prep_private.coach_keys where user_id = me;
  end if;
  return (select jsonb_build_object('on', count(*) > 0, 'made_at', max(made_at), 'used_at', max(used_at), 'key', k)
          from prep_private.coach_keys where user_id = me);
end
$$;

-- One request from a coach. Without a valid key it answers null, whatever was asked. What the coach got wrong comes back
-- as {"error": "..."}, so it can fix it.
create function public.prep_coach_call(p_key text, p_tool text default null, p_args jsonb default '{}') returns jsonb
  language plpgsql volatile security definer set search_path = '' set statement_timeout = '20s'
as $$
declare
  a jsonb := coalesce(p_args, '{}');
  me uuid;
  t text;
  d text;
  out_ jsonb;
begin
  update prep_private.coach_keys set used_at = now()
    where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') returning user_id into me;
  if me is null then return null; end if;
  perform set_config('coach.who', me::text, true);
  case p_tool
    when 'get_report' then out_ := coach.brief(coalesce((a ->> 'days')::int, 14));
    when 'look_up' then
      t := a ->> 'what';
      d := case t when 'weeks' then 'week_of' when 'lifts' then 'last_done' when 'plan' then '' when 'targets' then ''
        when 'days' then 'day' when 'meals' then 'day' when 'workouts' then 'day' when 'sets' then 'day'
        when 'lift_history' then 'day' end;
      if d is null then
        raise exception 'what has to be one of: days, weeks, meals, workouts, sets, lift_history, lifts, plan, targets.';
      end if;
      execute format('select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(v))), ''[]'') from (select * from coach.%I where true%s%s%s limit 500) as v',
        t,
        case when d <> '' and a ->> 'from' is not null then format(' and %I >= %L::date', d, a ->> 'from') else '' end,
        case when d <> '' and a ->> 'to' is not null then format(' and %I <= %L::date', d, a ->> 'to') else '' end,
        case when t in ('sets', 'lift_history', 'lifts', 'plan') and a ->> 'exercise' is not null
          then format(' and strpos(coach.slug(exercise), coach.slug(%L)) > 0', a ->> 'exercise') else '' end
          || case when d <> '' then format(' order by %I desc', d) else '' end) into out_;
    when 'set_targets' then out_ := to_jsonb(coach.set_targets(why => a ->> 'why', day => a ->> 'day',
      calories => (a ->> 'calories')::int, protein => (a ->> 'protein')::int, carbs => (a ->> 'carbs')::int, fat => (a ->> 'fat')::int,
      steps => (a ->> 'steps')::int, water_oz => (a ->> 'water_oz')::int, cardio_sessions => (a ->> 'cardio_sessions')::int,
      cardio_minutes => (a ->> 'cardio_minutes')::int, cardio_rest_day_minutes => (a ->> 'cardio_rest_day_minutes')::int));
    when 'swap_exercise' then out_ := to_jsonb(coach.swap_exercise(a ->> 'why', a ->> 'workout', a ->> 'old_exercise', a ->> 'new_exercise'));
    when 'set_workout' then out_ := to_jsonb(coach.set_workout(a ->> 'why', a ->> 'workout', a -> 'exercises', a ->> 'title'));
    when 'set_day' then out_ := to_jsonb(coach.set_day(a ->> 'why', a ->> 'weekday', a ->> 'workout'));
    when 'undo_change' then out_ := to_jsonb(coach.undo((a ->> 'change_id')::int));
    else if p_tool is not null then raise exception 'There is no tool called %.', p_tool; end if;
  end case;
  return jsonb_build_object('result', out_);
exception
  when raise_exception or data_exception or check_violation then return jsonb_build_object('error', sqlerrm);
end
$$;

revoke all on function public.prep_coach_link(text), public.prep_coach_call(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.prep_coach_link(text) to authenticated;
grant execute on function public.prep_coach_call(text, text, jsonb) to anon;
