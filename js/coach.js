// Check-ins with an outside coach, such as ChatGPT. brief() writes the message to paste there: how to coach, the plan
// and the last two weeks. read() takes the plan it sends back and turns it into something the app can save.
// The coach never gets into the account: nothing changes until the person looks at it and loads it.

const DAY = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};
const DAYS = Object.keys(DAY);
export const LEAST = 1600; // no day is ever loaded below this many calories

const EXAMPLE = {
  training_day: { calories: 2400, protein: 180, carbs: 290, fat: 55 },
  rest_day: { calories: 2100, protein: 180, carbs: 215, fat: 55 },
  steps: 10000,
  cardio: { sessions_a_week: 3, minutes: 30 },
  water_oz: 100,
  week: { mon: 'push', tue: 'pull', wed: 'legs', thu: '', fri: 'upper', sat: 'lower', sun: '' },
  workouts: {
    push: {
      title: 'Push',
      exercises: [
        { name: 'Incline Dumbbell Press', sets: ['6-8', '8-10'], warmups: '2', note: 'Slow on the way down' },
      ],
    },
  },
};

const drop = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/* the plan as it stands, in the same shape the coach answers in */
export const asPlan = ({ macros = {}, steps, cardio, water, week = {}, workouts = {} }) => {
  const day = m => m && { calories: m.kcal, protein: m.p, carbs: m.c, fat: m.f };
  return drop({
    training_day: day(macros.train),
    rest_day: day(macros.rest),
    steps,
    cardio: cardio && drop({ sessions_a_week: cardio.perWeek, minutes: cardio.min, rest_day_minutes: cardio.restMin }),
    water_oz: water,
    week: Object.keys(workouts).length ? Object.fromEntries(DAYS.map(d => [d, week[d] || ''])) : undefined,
    workouts: Object.keys(workouts).length
      ? Object.fromEntries(
          Object.entries(workouts).map(([k, w]) => [
            k,
            {
              title: w.title,
              exercises: (w.ex || []).map(e => drop({ name: e.name, sets: e.sets, warmups: e.warm, note: e.note })),
            },
          ]),
        )
      : undefined,
  });
};

export const brief = ({ about, show, days, averages, log, lifts, plan }) =>
  `You are my natural bodybuilding prep coach. This is my check-in from my tracking app, with my plan and my last two weeks. ${show}

HOW TO COACH ME
- Go by the 7-day averages, never one weigh-in. Losing 0.5 to 1% of my body weight a week is the right pace.
- Change one thing at a time and only when the trend calls for it: steps first, then cardio, then 100 to 150 calories, mostly from carbs.
- Keep protein around 1 g per lb of body weight. Never set any day under ${LEAST} calories.
- I'm drug tested. No diuretics, fat burners, or cutting water or salt.
- If I mention fainting, chest pain, bingeing, or an injury that's getting worse, tell me to see a doctor and don't push harder.
- If I attach photos, tell me honestly what's leaner, what's lagging and what to bring up. Give body fat as a range.
- If I attach a video of a lift, give me the one or two fixes that matter most.
- If I don't like an exercise, it hurts, or the machine is taken, swap it for one that trains the same muscle, with about the same number of sets.
- If I send a food photo or say what I ate, estimate calories, protein, carbs and fat so I can log it.
- Be straight with me and keep it short. Ask me if something important is missing.

WHAT TO SEND BACK
1. How the week went, in three sentences or less.
2. What you'd change and why. No change is a fine answer.
3. If anything changes, one code block with only the parts that change, exactly in this format (the numbers are only an example):
${JSON.stringify(EXAMPLE)}
A rest day in "week" is "". If you change a workout, list all of its exercises, because yours replaces it. My app loads this block, so don't put comments in it.
Stay my coach in this chat after that. Whenever we agree on a change, send a new block with it.

ABOUT ME
${about || 'Nothing here yet. Ask me for my age, height, goal, injuries, food budget and allergies.'}

MY PLAN NOW
${Object.keys(plan).length ? JSON.stringify(plan) : 'No plan yet. Ask what you need to know, then build me one.'}

AVERAGES
${averages}

DAY BY DAY, the last ${days} days
${log}

LIFTS, latest session of each workout
${lifts || 'Nothing logged yet'}`;

/* the block may come with talk around it, curly quotes or a comma too many */
const parse = text => {
  const t = String(text)
      .replace(/[“”„]/g, '"')
      .replace(/\u00a0/g, ' '),
    a = t.indexOf('{'),
    b = t.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1'));
  } catch {
    return null;
  }
};
const whole = (v, least, most) => {
  const n = Number(typeof v === 'string' ? v.replace(/[,\s]/g, '') : v);
  return v !== null && v !== '' && Number.isFinite(n) && n >= least && n <= most ? Math.round(n) : NaN;
};
const text = (v, most) =>
  String(v ?? '')
    .trim()
    .slice(0, most);
const slug = v =>
  text(v, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const few = a => a.slice(0, 3).join(', ') + (a.length > 3 ? ` and ${a.length - 3} more` : '');

/* Gives { settings, plan, says } or { wrong }. `now` is the plan being changed, in the app's own shape. */
export function read(pasted, now) {
  const o = parse(pasted);
  if (!o || typeof o !== 'object') return { wrong: 'I can’t read that. Copy the whole code block and paste it again.' };
  const settings = {},
    plan = {},
    says = [],
    bad = [];
  const tell = (name, from, to, unit = '') => {
    if (from === to) return;
    const n = v => v.toLocaleString('en-US');
    says.push(`${name}: ${from || from === 0 ? `${n(from)} to ` : ''}${n(to)}${unit}`);
  };

  for (const [key, k, name] of [
    ['training_day', 'train', 'Training day'],
    ['rest_day', 'rest', 'Rest day'],
  ]) {
    if (!o[key]) continue;
    for (const [q, f, unit, least, most] of [
      ['calories', 'kcal', ' calories', LEAST, 6000],
      ['protein', 'p', ' g protein', 50, 400],
      ['carbs', 'c', ' g carbs', 20, 1000],
      ['fat', 'f', ' g fat', 25, 250],
    ]) {
      if (o[key][q] === undefined) continue;
      const v = whole(o[key][q], least, most);
      if (Number.isNaN(v)) {
        bad.push(`${name.toLowerCase()} ${q} of ${text(o[key][q], 12) || 'nothing'}`);
        continue;
      }
      ((settings.macros ??= {})[k] ??= {})[f] = v;
      tell(name, now.macros?.[k]?.[f], v, unit);
    }
  }
  for (const [v, put, name, was, unit, least, most] of [
    [o.steps, n => (settings.steps = n), 'Steps', now.steps, ' a day', 1000, 40000],
    [o.water_oz, n => (settings.water = n), 'Water', now.water, ' oz a day', 40, 250],
    [
      o.cardio?.sessions_a_week,
      n => ((settings.cardio ??= {}).perWeek = n),
      'Cardio',
      now.cardio?.perWeek,
      ' a week',
      0,
      10,
    ],
    [o.cardio?.minutes, n => ((settings.cardio ??= {}).min = n), 'Cardio length', now.cardio?.min, ' minutes', 5, 90],
    [
      o.cardio?.rest_day_minutes,
      n => ((settings.cardio ??= {}).restMin = n),
      'Rest day cardio',
      now.cardio?.restMin,
      ' minutes',
      5,
      90,
    ],
  ]) {
    if (v === undefined) continue;
    const n = whole(v, least, most);
    if (Number.isNaN(n)) bad.push(`${name.toLowerCase()} of ${text(v, 12) || 'nothing'}`);
    else {
      put(n);
      tell(name, was, n, unit);
    }
  }

  for (const [raw, w] of Object.entries(o.workouts || {}).slice(0, 14)) {
    const k = slug(raw),
      ex = [];
    if (Array.isArray(w?.exercises) && !w.exercises.length && now.workouts?.[k] && !now.workouts[k].ex?.length)
      continue;
    if (!k || !Array.isArray(w?.exercises) || !w.exercises.length) {
      bad.push(`the workout “${text(raw, 30)}” without exercises`);
      continue;
    }
    for (const e of w.exercises.slice(0, 20)) {
      const name = text(e?.name, 80);
      /* "3" or 3 means that many sets */
      const sets = Array.isArray(e?.sets)
        ? e.sets.slice(0, 12).map(x => text(x, 20))
        : Array(Math.min(12, whole(e?.sets, 1, 12) || 3)).fill(text(e?.reps, 20) || '8-12');
      if (!name || !sets.length) continue;
      let id = `${k}-${slug(name)}`;
      while (ex.some(x => x.id === id)) id += '-2';
      ex.push({ id, name, sets, warm: text(e.warmups, 10), note: text(e.note, 300) });
    }
    const old = now.workouts?.[k],
      gist = (t, list) => JSON.stringify([t, list.map(e => [e.name, e.sets, e.warm || '', e.note || ''])]);
    if (old && gist(old.title, old.ex || []) === gist(text(w.title, 40) || old.title, ex)) continue;
    (plan.workouts ??= {})[k] = {
      title: text(w.title, 40) || old?.title || text(raw, 40),
      order: old?.order ?? Object.keys(plan.workouts).length + Object.keys(now.workouts || {}).length,
      ex,
    };
    const lost = (old?.ex || []).filter(a => !ex.some(b => b.name === a.name)).map(a => a.name),
      won = old ? ex.filter(a => !old.ex?.some(b => b.name === a.name)).map(a => a.name) : [];
    says.push(
      `${plan.workouts[k].title}: ${ex.length} ${ex.length === 1 ? 'exercise' : 'exercises'}${won.length ? `, adds ${few(won)}` : ''}${lost.length ? `, drops ${few(lost)}` : ''}`,
    );
  }
  if (o.week && typeof o.week === 'object') {
    const has = k => plan.workouts?.[k] || now.workouts?.[k],
      name = k => (k ? has(k).title : 'rest');
    for (const d of DAYS) {
      const raw = o.week[d];
      if (raw === undefined) continue;
      const k = /^(rest|off|rest day)$/i.test(raw || '') ? '' : slug(raw || '');
      if (k && !has(k)) bad.push(`“${text(raw, 30)}” on ${DAY[d]}, which isn’t one of the workouts`);
      else if (k !== (now.week?.[d] || '')) {
        (plan.week ??= {})[d] = k;
        says.push(`${DAY[d]}: ${name(k)}`);
      }
    }
    /* a new split takes the place of the old one */
    if (plan.workouts && DAYS.every(d => o.week[d] !== undefined))
      for (const k of Object.keys(now.workouts || {}))
        if (!plan.workouts[k] && !DAYS.some(d => slug(o.week[d] || '') === k)) {
          plan.workouts[k] = null;
          says.push(`${now.workouts[k].title}: taken out`);
        }
  }

  if (bad.length)
    return {
      wrong: `I won’t load ${bad.slice(0, 2).join(' or ')}.${/calories/.test(bad.join()) ? ` Days stay at ${LEAST.toLocaleString('en-US')} calories or more.` : ''} Ask your coach to fix it.`,
    };
  return says.length
    ? { settings, plan, says }
    : { wrong: 'Nothing in there is different from your plan, so there’s nothing to load.' };
}
