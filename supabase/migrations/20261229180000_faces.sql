-- Everybody's cartoon head: how it's drawn (hair, colors, glasses and so on, see js/faces.js), kept here with the
-- names because the code is public. No look, no head: the app shows the plain body instead.
alter table prep_private.members add column if not exists face jsonb;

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
        'in', m.user_id is not null, 'since', m.since, 'face', m.face, 'days', coalesce(d.days, '{}'))
      order by m.user_id is not distinct from (select auth.uid()) desc, m.name)
    from prep_private.members as m left join days as d on d.user_id = m.user_id where m.crew = mine.id))
  from mine
$$;
