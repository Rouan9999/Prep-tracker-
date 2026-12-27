// The screens. Views are plain HTML strings, redrawn after every change except while a field is being typed in.
import { doc, email, has, ids, isLoaded, merge, save, signedIn, signIn, signOut, start } from './store.js';

const $ = s => document.querySelector(s),
  app = $('#app'),
  shell = $('#shell');
const esc = v =>
  String(v ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const slug = s =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const NAME = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};
const ymd = d =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const D = s => new Date(s + 'T12:00:00'),
  add = (s, n) => {
    const d = D(s);
    d.setDate(d.getDate() + n);
    return ymd(d);
  };
const today = () => ymd(new Date()),
  dow = s => DOW[D(s).getDay()];
const gap = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const fmt = (s, o = { month: 'short', day: 'numeric' }) => D(s).toLocaleDateString('en-US', o);
const tick = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const chev = r =>
  `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${r ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'}"/></svg>`;

const say = t => {
  const e = $('#sync');
  e.textContent = '';
  if (t) {
    const s = document.createElement('span');
    s.textContent = t;
    e.append(s);
  }
};

/* ---- state ---- */
const TABS = ['today', 'workout', 'progress', 'plan', 'setup'];
let tab = 'today',
  date = today(),
  seen = today(),
  pick = {},
  reopen = {},
  cur = {},
  pos = {},
  draft = {},
  over = false,
  range = 28,
  exName = '',
  stale = false;
const cfg = () => merge({ unit: 'lb', supps: [] }, doc('settings', 'app'));
const goalOn = d => {
  const m = cfg().stepGoals || {},
    k = Object.keys(m)
      .sort()
      .filter(x => x <= d)
      .pop();
  return k ? m[k] : cfg().stepGoal;
};
const plan = () => merge({ week: {}, workouts: {} }, doc('plan', 'current'));
const day = d => doc('days', d),
  log = d => doc('logs', d);
const keyFor = d => pick[d] || log(d).workout || plan().week[dow(d)] || '';
const wk = k => plan().workouts[k];
const logged = l => Object.values(l.ex || {}).some(e => Object.values(e.sets || {}).some(s => has(s?.r)));
const setsOf = e =>
  Object.keys(e?.sets || {})
    .sort((a, b) => a - b)
    .map(k => e.sets[k])
    .filter(s => s && has(s.r));
const show = s => (has(s.w) ? s.w : 'BW') + '×' + s.r;
const lastOf = (name, before) => {
  const n = slug(name);
  for (const d of ids('logs').reverse()) {
    if (d >= before) continue;
    for (const e of Object.values(log(d).ex || {})) if (slug(e.name) === n && setsOf(e).length) return { d, e };
  }
  return null;
};
const weights = () =>
  ids('days')
    .map(d => ({ d, w: day(d).weight }))
    .filter(x => has(x.w));
const avg = (end, n = 7) => {
  const a = weights().filter(x => x.d <= end && gap(x.d, end) < n);
  return a.length ? a.reduce((t, x) => t + x.w, 0) / a.length : null;
};

const weekSteps = d => {
  const mon = add(d, -((D(d).getDay() + 6) % 7)),
    g =
      Math.round(Array.from({ length: 7 }, (_, i) => goalOn(add(mon, i)) || 0).reduce((x, y) => x + y, 0) / 700) * 100,
    sun = add(mon, 6),
    t = today(),
    a = [];
  for (let i = 0; i < 7; i++) {
    const v = day(add(mon, i)).steps;
    if (has(v)) a.push(v);
  }
  if (!a.length) return null;
  const sum = a.reduce((x, y) => x + y, 0),
    from = t < mon || t > sun ? null : has(day(t).steps) ? add(t, 1) : t,
    left = from === null ? 0 : Math.max(0, gap(from, sun) + 1);
  return {
    avg: Math.round(sum / a.length),
    n: a.length,
    left,
    need: g && left ? Math.max(0, Math.ceil((g * (a.length + left) - sum) / left / 100) * 100) : null,
    goal: g,
  };
};
const N = n => Number(n).toLocaleString('en-US');
/* ---- look: white or black, any hue, snow. Saved with settings, cached on this device so it opens in the right colours ---- */
const LOOK = { mode: 'light', hue: 248, mono: false, snow: true },
  LK = 'prep-look-v1';
const PRE = [
  ['Winter', { mode: 'light', hue: 248, mono: false, snow: true }],
  ['Black', { mode: 'dark', hue: 248, mono: false, snow: true }],
  ['Night session', { mode: 'dark', hue: 33, mono: false, snow: false }],
];
const HUES = [
  [248, 'Winter blue'],
  [33, 'Ember'],
  [78, 'Gold'],
  [165, 'Mint'],
  [300, 'Violet'],
  [2, 'Rose'],
  ['mono', 'No color'],
];
let shown = '',
  cached = {};
try {
  cached = JSON.parse(localStorage.getItem(LK) || '{}') || {};
} catch {}
const look = () => ({ ...LOOK, ...(isLoaded() ? doc('settings', 'app').theme : cached) });
const sysDark = matchMedia('(prefers-color-scheme: dark)');
/* the phone's status bar takes the colour of the top of the sky, whatever the hue */
const tint = () => {
  const p = document.createElement('canvas');
  p.width = p.height = 1;
  const g = p.getContext('2d', { willReadFrequently: true }),
    k = getComputedStyle($('#sky')).getPropertyValue('border-top-color');
  g.fillStyle = k;
  g.fillRect(0, 0, 1, 1);
  const [r, q, b] = g.getImageData(0, 0, 1, 1).data;
  $('meta[name=theme-color]').content = `rgb(${r},${q},${b})`;
};
const paint = () => {
  const l = look(),
    s = JSON.stringify(l),
    r = document.documentElement,
    dark = l.mode === 'dark' || (l.mode === 'auto' && sysDark.matches),
    key = s + dark;
  if (key === shown) return;
  shown = key;
  r.classList.toggle('dark', dark);
  r.classList.toggle('mono', !!l.mono);
  r.classList.toggle('still', !l.snow);
  r.style.setProperty('--h', +l.hue || 0);
  tint();
  if (isLoaded())
    try {
      localStorage.setItem(LK, s);
    } catch {}
};
/* snow: soft blurs of light plus a few flakes, spread by index so every open looks the same */
$('#sky').innerHTML =
  Array.from({ length: 26 }, (_, i) => {
    const s = [6, 16, 9, 24, 7, 12, 5, 19][i % 8],
      t = 17 + ((i * 7) % 13);
    return `<i style="left:${(i * 37 + 4) % 98}%;width:${s}px;height:${s}px;animation-duration:${t}s;animation-delay:-${((i * 5.3) % t).toFixed(1)}s;--dx:${i % 2 ? -22 : 26}px;--y:${10 + ((i * 53) % 330)}px;opacity:calc(var(--flake)*${s > 14 ? 0.6 : 1})"></i>`;
  }).join('') +
  [14, 41, 66, 88, 30]
    .map(
      (x, i) =>
        `<svg viewBox="0 0 24 24" width="${18 + ((i * 3) % 8)}" style="left:${x}%;animation-duration:${22 + i * 2}s;animation-delay:-${2 + i * 4.7}s;--y:${30 + i * 70}px"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3M3.200 11l4-1-1-4M20.800 13l-4 1 1 4M3.200 13l4 1-1 4M20.800 11l-4-1 1-4"/></svg>`,
    )
    .join('');
paint();
/* ---- views ---- */
const G = {
  weight:
    '<path d="M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM7.5 11a5 5 0 019 0zM12 11l1.6-2.6"/>',
  food: '<path d="M12 21c-4.6 0-7-3.4-7-7 0-3 2-5 4-7 .4 1.800 1.200 2.600 2 3 0-3 .8-5.500 3-7.500.2 3.500 5 5.500 5 11 0 4-2.600 7.500-7 7.500z"/>',
  steps:
    '<path d="M3 17.500V8.500c1.500 1.200 3 1 4.200-.500l1.300-1.500 3.500 4.500c1 1.200 2.500 1.800 4 2 3 .400 5 1.500 5 4.500zM3 17.500h18M11 9.800l-1.700 1.500M13 11.800l-1.500 1.500"/>',
  cardio:
    '<path d="M12 20.500S3.500 15.500 3.500 9.500A4.500 4.500 0 0112 7.500a4.500 4.500 0 018.500 2c0 6-8.500 11-8.500 11zM6.500 12h3l1.500-3 2 5 1.500-2h3"/>',
  note: '<path d="M4 20l1-4.500L16.500 4a2 2 0 013 3L8 18.500zM14.500 6l3 3"/>',
  workout: '<path d="M3 12h18M6.500 7v10M17.500 7v10M3.500 9.500v5M20.500 9.500v5"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5"/>',
};
const icon = n => `<svg class="g" viewBox="0 0 24 24" aria-hidden="true">${G[n]}</svg>`;
const goalW = () => cfg().goalWeight,
  change = d => {
    const a = avg(d),
      b = avg(add(d, -7));
    return a && b && weights().some(x => x.d <= add(d, -7)) ? a - b : null;
  };
const one = n => (+n).toFixed(1).replace(/\.0$/, '');
const out = () => {
  const c = cfg(),
    n = c.show ? gap(date, c.show) : null;
  if (n === null || n < 0) return 'Prep';
  if (!n) return 'Show day';
  const w = Math.floor(n / 7),
    d = n % 7;
  return (
    [w ? w + (w === 1 ? ' week' : ' weeks') : '', d ? d + (d === 1 ? ' day' : ' days') : '']
      .filter(Boolean)
      .join(', ') + ' out'
  );
};
const picker = () =>
  `<div class="date">${fmt(date, { weekday: 'short', month: 'short', day: 'numeric' })}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg><input type="date" id="when" aria-label="Choose a day" value="${date}" max="${today()}"></div>`;
const backTo = () =>
  date === today() ? '' : '<button data-a="now" class="on" style="width:100%;margin-top:12px">Back to today</button>';
const top_ = (t, sub = '') =>
  `<header class="top"><div><h1>${esc(t)}</h1>${sub || picker()}</div><button class="round" data-a="tab" data-v="setup" aria-label="Settings">${icon('gear')}</button></header>`;
const FOOD = [
  ['kcal', 'Calories', ''],
  ['p', 'Protein', ' g'],
  ['c', 'Carbs', ' g'],
  ['f', 'Fat', ' g'],
];
const mac = () => cfg().macros?.[wk(keyFor(date)) ? 'train' : 'rest'];
const foodState = (v, g, u) => N(Math.abs(Math.round(g - v))) + u + (v > g ? ' over' : ' left');
const mealsOn = (d, t) => {
  const m = doc('plan', 'meals'),
    b = m.breakfasts || {},
    k = Object.keys(b)
      .sort()
      .filter(x => x <= d)
      .pop();
  return [...(k ? [{ name: 'Breakfast', ...b[k] }] : []), ...(m[t] || [])];
};
const dayName = d => (gap(today(), d) === 1 ? 'Tomorrow' : fmt(d, { weekday: 'short' }) + ' ' + D(d).getDate());
const ahead = (n = 3) => {
  const a = [];
  for (let i = 1; i < 8 && a.length < n; i++) {
    const d = add(date, i),
      x = wk(plan().week[dow(d)]);
    if (x) a.push([d, x]);
  }
  return a;
};
const allSupps = d => {
  const s = cfg().supps;
  return s.length > 0 && s.every(x => day(d).supps?.[slug(x)]);
};
const filled = d => {
  const v = day(d),
    l = log(d),
    a = [has(v.weight), has(v.food?.kcal), has(v.steps), allSupps(d)];
  if (plan().week[dow(d)] || l.done) a.push(!!(l.done || l.skipped));
  return a.filter(Boolean).length / a.length;
};
const cta = () => {
  const l = log(date),
    w = wk(keyFor(date)),
    ex = w?.ex || [],
    nx = ahead(1)[0],
    sets = ex.reduce((t, e) => t + (e.sets || []).length, 0);
  const [cls, t, s, go] = l.done
    ? ['on', l.title || w?.title, `Done${l.rating ? `, rated ${l.rating} of 10` : ''}`, 'View']
    : l.skipped
      ? ['', w?.title, 'Skipped', 'Open']
      : w
        ? ['go', w.title, `${ex.length} exercises, ${sets} sets`, logged(l) ? 'Continue' : 'Start']
        : [
            '',
            'Rest day',
            nx
              ? `Next: ${nx[1].title}, ${gap(today(), nx[0]) === 1 ? 'tomorrow' : fmt(nx[0], { weekday: 'long' })}`
              : 'No workout planned',
            'Train',
          ];
  return `<button class="cta ${cls}" data-a="tab" data-v="workout"><span><b>${esc(t)}</b><small>${esc(s)}</small></span><span>${l.done ? tick : ''}${go}</span></button>`;
};
const ring = (p, in_) => {
  const r = 52,
    c = 2 * Math.PI * r;
  return `<div class="ring"><svg viewBox="0 0 118 118" aria-hidden="true"><circle cx="59" cy="59" r="${r}" fill="none" stroke="var(--key)" stroke-width="12"/>${p > 0 ? `<circle cx="59" cy="59" r="${r}" fill="none" stroke="var(--mark)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(Math.min(1, p) * c).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg><div>${in_}</div></div>`;
};
function vToday() {
  const c = cfg(),
    sg = goalOn(date),
    v = day(date),
    l = log(date),
    w = wk(keyFor(date)),
    mt = mac(),
    k = weekSteps(date),
    df = change(date),
    g = goalW();
  const last = weights()
      .filter(x => x.d <= date)
      .pop(),
    a = last && avg(last.d),
    left = a && g ? a - g : null,
    wks = last && c.show ? gap(last.d, c.show) / 7 : 0;
  const mon = add(date, -((D(date).getDay() + 6) % 7)),
    wd = Array.from({ length: 7 }, (_, i) => add(mon, i)),
    mx = Math.max(sg || 8000, ...wd.map(d => day(d).steps || 0)),
    cd = wd.filter(d => day(d).cardio?.done).length,
    cn = c.cardio?.perWeek || 3,
    ek = v.food?.kcal;
  return (
    top_(out()) +
    `<div class="days">${wd
      .map(d => {
        const p = d > today() ? 0 : filled(d);
        return `<button data-a="goto" data-v="${d}" ${d > today() ? 'disabled' : ''} ${d === date ? 'aria-current="date"' : ''} aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${Math.round(p * 100)}% logged"><i style="height:${Math.round(p * 100)}%"></i><span>${fmt(d, { weekday: 'short' })}</span><b>${D(d).getDate()}</b></button>`;
      })
      .join('')}</div>${backTo()}
<div class="card hero"><div class="now"><button class="lbs ${has(v.weight) ? '' : 'no'}" data-a="sheet" data-v="weight" aria-label="${has(v.weight) ? `Weight ${v.weight} pounds. Change it` : 'Log this morning’s weight'}">${esc(has(v.weight) ? one(v.weight) : last ? one(last.w) : '0.0')}<span>lb</span></button><div class="side">${has(v.weight) ? (df === null ? '' : `<b>${Math.abs(df) < 0.05 ? 'Same as last week' : `${one(Math.abs(df))} lb ${df > 0 ? 'up' : 'down'} this week`}</b>`) : '<b class="hot">Tap to weigh in</b>'}${left === null ? '' : left <= 0 ? '<span class="mute">At stage weight</span>' : `<span class="mute">${one(left)} lb to go${wks > 1 ? `<br>${one(left / wks)} lb a week` : ''}</span>`}</div></div><svg id="hero" data-a="tab" data-v="progress" role="img" aria-label="Weight trend with the path to stage weight. Every weigh-in is listed under Progress."></svg></div>
${
  mt
    ? `<div class="card"><div class="row"><div><h2>Food</h2><p class="mute sm">${w ? 'High carb day' : 'Lower carb day'}</p></div><button class="log" data-a="sheet" data-v="food">${has(ek) ? 'Edit' : 'Log'}</button></div><div class="food">${ring((ek || 0) / mt.kcal, `<b>${N(Math.abs(mt.kcal - (ek || 0)))}</b><span>${(ek || 0) > mt.kcal ? 'cal over' : 'cal left'}</span>`)}<div class="mac">${FOOD.slice(
        1,
      )
        .map(([f, n]) => {
          const x = v.food?.[f];
          return `<div><p>${n}<span>${has(x) ? `<b>${N(x)}</b> / ` : ''}${N(mt[f])} g</span></p><div class="bar"><i style="width:${Math.min(100, ((x || 0) / mt[f]) * 100)}%"></i></div></div>`;
        })
        .join('')}</div></div></div>`
    : ''
}
<div class="card"><div class="row"><div><h2>Steps this week</h2><p class="mute sm">${k ? `<b class="num" style="color:var(--ink)">${N(k.avg)}</b> average, goal ${N(k.goal || 0)}` : sg ? `Goal: ${N(sg)} a day on average` : 'Set a goal in settings'}</p></div><button class="log" data-a="sheet" data-v="steps">${has(v.steps) ? 'Edit' : 'Log'}</button></div><div class="wk">${wd
      .map(d => {
        const n = day(d).steps || 0,
          h = Math.round((n / mx) * 66);
        return `<div role="img" class="${d === date ? 'n' : ''}" aria-label="${fmt(d, { weekday: 'long' })}: ${n ? N(n) + ' steps' : 'not logged'}"><span style="height:${Math.max(h, Math.round(((goalOn(d) || mx) / mx) * 66))}px"><i style="height:${n ? Math.max(6, h) : 0}px;background:${n && n >= goalOn(d) ? 'var(--ok)' : d === today() ? 'var(--mark)' : 'var(--off)'}"></i></span>${fmt(d, { weekday: 'narrow' })}</div>`;
      })
      .join(
        '',
      )}</div>${k?.goal && (k.left || k.avg >= k.goal) ? `<p class="mute sm" style="margin-top:8px">${k.left ? (k.need ? `${N(k.need)} ${k.left === 1 ? 'on Sunday' : 'a day through Sunday'} ${k.avg >= k.goal ? 'keeps you at' : 'gets you to'} ${N(k.goal)}` : 'This week’s goal is already covered') : 'Goal hit this week'}</p>` : ''}</div>
<div class="two"><div class="card"><h2>Supplements</h2><div style="margin-top:6px">${
      c.supps
        .map(s => {
          const on = !!v.supps?.[slug(s)];
          return `<button class="chk" aria-pressed="${on}" data-a="supp" data-v="${esc(slug(s))}"><i>${on ? tick : ''}</i>${esc(s)}</button>`;
        })
        .join('') || '<p class="mute sm">Add them in settings.</p>'
    }</div></div>
<div class="card" style="display:flex;flex-direction:column"><h2>Cardio</h2><p class="mute sm">${v.cardio?.done ? [has(v.cardio.min) ? v.cardio.min + ' min' : '', v.cardio.type].filter(Boolean).map(esc).join(', ') || 'Done today' : `${cd} of ${esc(cn)} this week`}</p><div class="dots" role="img" aria-label="${cd} of ${esc(cn)} sessions this week">${Array.from({ length: Math.max(cn, cd) }, (_, i) => `<i class="${i < cd ? 'y' : ''}"></i>`).join('')}</div><button style="margin-top:auto;display:flex;align-items:center;justify-content:center;gap:6px" class="${v.cardio?.done ? 'on' : ''}" data-a="sheet" data-v="cardio">${v.cardio?.done ? tick + 'Done' : 'Log ' + esc(c.cardio?.min || 30) + ' min'}</button></div></div>
<div class="card row"><div><h2>Check-in note</h2><p class="mute sm" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.note) || 'Sleep, hunger, energy'}</p></div><button class="log" data-a="sheet" data-v="note">${v.note ? 'Edit' : 'Add'}</button></div>
<div class="card"><h2 style="margin-bottom:4px">Coming up</h2>${ahead()
      .map(([d, x]) => `<div class="next"><span class="mute">${dayName(d)}</span><b>${esc(x.title)}</b></div>`)
      .join(
        '',
      )}${w && !l.done ? `<button class="plain sm" data-a="skip">${l.skipped ? 'Undo skip' : 'Skip today’s workout'}</button>` : ''}</div>`
  );
}

function vSetup() {
  const c = cfg(),
    l = look(),
    is = p => ['mode', 'hue', 'mono', 'snow'].every(k => p[k] === l[k]);
  const f = (id, k, lab, v, x = '') =>
    `<div class="set"><label for="${id}">${lab}</label><input id="${id}" data-c="${k}" value="${esc(v)}" placeholder="Not set" ${x}></div>`;
  return `<header class="top"><h1 style="font-size:34px">Settings</h1><button data-a="tab" data-v="today" style="background:var(--card);box-shadow:var(--sh)">Done</button></header>
<div class="card"><h2>Look</h2><div class="looks">${PRE.map(([n, p], i) => `<button data-a="preset" data-v="${i}" aria-pressed="${is(p)}"><span class="pv skin ${p.mode === 'dark' ? 'dark' : ''}" style="--h:${p.hue}"><em></em><i></i><i></i><i></i></span><span>${n}</span></button>`).join('')}</div></div>
<div class="card"><h2>Background</h2><div class="sw" style="margin-top:10px">${[
    ['light', 'White'],
    ['dark', 'Black'],
    ['auto', 'Match phone'],
  ]
    .map(([k, n]) => `<button data-a="look" data-k="mode" data-v="${k}" aria-pressed="${l.mode === k}">${n}</button>`)
    .join('')}</div>
<div class="row" style="margin-top:22px"><h2>Hue</h2><p class="mute sm">${l.mono ? 'No color' : HUES.find(h => h[0] === l.hue)?.[1] || 'Your own'}</p></div><div class="hues">${HUES.map(([h, n]) => `<button data-a="look" data-k="hue" data-v="${h}" aria-pressed="${h === 'mono' ? !!l.mono : !l.mono && l.hue === h}" aria-label="${n}" style="--c:${h === 'mono' ? 'linear-gradient(135deg,#fff 50%,#15181b 50%);outline:1px solid var(--line)' : `oklch(.7 .16 ${h})`}"></button>`).join('')}</div><input type="range" id="hue" min="0" max="359" value="${l.hue}" aria-label="Pick any hue">
<div class="row" style="margin-top:14px"><label for="snow"><b>Snow</b><br><span class="mute sm">Falls behind the top of the screen</span></label><button class="tog" id="snow" role="switch" aria-checked="${!!l.snow}" data-a="look" data-k="snow"></button></div></div>
<div class="card"><h2>Targets</h2>${f('sg', 'stepGoal', 'Average steps a day', goalOn(today()), 'inputmode="numeric"')}${f('gw', 'goalWeight', 'Stage weight, lb', c.goalWeight, 'inputmode="decimal"')}${f('sd', 'show', 'Show date', c.show, 'type="date"')}<div class="set"><label for="un">Lift loads in</label><select id="un" data-c="unit"><option ${c.unit === 'lb' ? 'selected' : ''}>lb</option><option ${c.unit === 'kg' ? 'selected' : ''}>kg</option></select></div>${f('su', 'supps', 'Supplements', c.supps.join(', '))}</div>
<div class="card"><div class="row"><div><h2>Account</h2><p class="mute sm" style="overflow-wrap:anywhere">${esc(email())}</p></div><button data-a="signout" style="flex:none">Sign out</button></div></div>`;
}

/* ---- logging sheets: opened from Today or the + button, fields save as they are typed ---- */
let sheet = '',
  cdraft = null;
const stp = (id, f, val, lab, mode = 'decimal', ph = '') =>
  `<div class="stp"><button data-a="nudge" data-v="-1" data-k="${id}" aria-label="Less">−</button><div><input id="${id}" inputmode="${mode}" autocomplete="off" data-f="${f}" value="${esc(val)}" placeholder="${esc(ph)}"><label for="${id}">${lab}</label></div><button data-a="nudge" data-v="1" data-k="${id}" aria-label="More">+</button></div>`;
const SHEETS = {
  add() {
    const v = day(date),
      l = log(date),
      w = wk(keyFor(date)),
      t = (k, n, s, a = 'sheet') =>
        `<button data-a="${a}" data-v="${k}">${icon(k)}<span>${n}<small>${s}</small></span></button>`;
    return [
      'Log',
      `<div class="tiles">${t('weight', 'Weight', has(v.weight) ? one(v.weight) + ' lb' : 'Not yet')}${t('food', 'Food', has(v.food?.kcal) ? N(v.food.kcal) + ' cal' : 'Not yet')}${t('steps', 'Steps', has(v.steps) ? N(v.steps) : 'Not yet')}${t('cardio', 'Cardio', v.cardio?.done ? 'Done' : 'Not yet')}${t('workout', 'Workout', esc(l.done ? 'Done' : w ? w.title : 'Rest day'), 'tab')}${t('note', 'Note', v.note ? 'Added' : 'Not yet')}</div>`,
    ];
  },
  weight() {
    const v = day(date),
      p = weights()
        .filter(x => x.d < date)
        .pop();
    return [
      'Morning weight',
      `<div style="margin-block:22px 26px">${stp('weight', 'weight', v.weight, 'lb', 'decimal', p ? one(p.w) : '0.0')}</div><button class="go big" data-a="close" data-v="save">Save</button><p class="mute sm ctr" style="margin-top:14px">${p ? `Last: ${one(p.w)} lb on ${fmt(p.d)}` : 'After the bathroom, before food'}</p>`,
    ];
  },
  steps() {
    return [
      'Steps',
      `<div class="ctr" style="margin-block:22px 26px"><input class="one" id="steps" inputmode="numeric" autocomplete="off" aria-label="Steps" data-f="steps" value="${esc(day(date).steps)}" placeholder="0"><p class="mute" style="margin-top:4px">of ${N(goalOn(date) || 0)}, from Fitness or Health</p></div><button class="go big" data-a="close" data-v="save">Save</button>`,
    ];
  },
  food() {
    const v = day(date),
      m = mac() || {},
      t = wk(keyFor(date)) ? 'train' : 'rest',
      c = cfg(),
      tip = c.foodNote && date <= c.foodNote.until ? c.foodNote[t] : '',
      ms = mealsOn(date, t);
    return [
      'Food',
      `<p class="mute" style="margin-bottom:14px">${esc(tip) || (t === 'train' ? 'High carb day. Match these totals.' : 'Lower carb day. Match these totals.')}</p>${FOOD.map(([f, n, u]) => `<div class="f"><label for="f-${f}"><b>${n}</b><br><span class="mute sm" id="l-${f}">${has(v.food?.[f]) ? foodState(v.food[f], m[f], u) + ', ' : ''}goal ${N(m[f] || 0)}${u}</span></label><input id="f-${f}" inputmode="numeric" autocomplete="off" data-food="${f}" data-goal="${esc(m[f])}" data-un="${u}" value="${esc(v.food?.[f])}" placeholder="0"></div>`).join('')}<button class="go big" style="margin-top:10px" data-a="close">Save</button>${ms.length ? `<h2 style="margin:28px 0 10px;font-size:20px">Planned meals</h2>${ms.map(x => `<div class="meal"><b>${esc(x.name)}</b><p class="mute">${esc(x.what)}</p><p class="sm" style="margin-top:3px">${esc(x.p)} g protein, ${esc(x.c)} g carbs, ${esc(x.f)} g fat</p></div>`).join('')}` : ''}`,
    ];
  },
  cardio() {
    const v = day(date).cardio || {},
      c = cfg().cardio || {};
    cdraft ??= { min: v.min ?? c.min ?? 30, type: v.type || '' };
    const T = ['Incline walk', 'Bike', 'Stairs', 'Run'];
    if (cdraft.type && !T.includes(cdraft.type)) T.push(cdraft.type);
    return [
      'Cardio',
      `<div style="margin-block:22px 24px">${stp('cmin', 'cmin', cdraft.min, 'minutes', 'numeric')}</div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:24px">${T.map(t => `<button style="flex:1 1 auto;padding-inline:12px;font-size:15px" class="${cdraft.type === t ? 'on' : ''}" aria-pressed="${cdraft.type === t}" data-a="ctype" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div><button class="go big" data-a="cardio">Save cardio</button>${v.done ? '<button class="plain" style="width:100%;margin-top:8px" data-a="nocardio">Remove</button>' : ''}`,
    ];
  },
  note() {
    return [
      'Check-in note',
      `<label for="note" class="mute" style="display:block;margin:8px 0 12px">Sleep, hunger, energy, anything Claude should know</label><textarea id="note" rows="6" data-f="note">${esc(day(date).note)}</textarea><button class="go big" style="margin-top:14px" data-a="close">Save</button>`,
    ];
  },
};
const drawSheet = focus => {
  const [t, h] = SHEETS[sheet]();
  $('#sheet').innerHTML =
    `<div class="sh ${sheet === 'add' ? 'low' : ''}" role="dialog" aria-modal="true" aria-label="${t}"><div class="row"><h2>${t}${date === today() ? '' : ', ' + fmt(date)}</h2><button class="plain" data-a="close">Close</button></div>${h}</div>`;
  $('#sheet').hidden = false;
  for (const e of [app, $('#dock')]) e.inert = true;
  if (focus) {
    const i = $('#sheet input,#sheet textarea') || $('#sheet button');
    i?.focus();
    if (i?.tagName === 'INPUT') i.select();
  }
};
const closeSheet = () => {
  if (!sheet) return;
  const s = sheet;
  sheet = '';
  cdraft = null;
  $('#sheet').hidden = true;
  $('#sheet').innerHTML = '';
  for (const e of [app, $('#dock')]) e.inert = false;
  render(true);
  app.querySelector(`[data-a=sheet][data-v=${s}]`)?.focus({ preventScroll: true });
};
const list = () => {
  const l = log(date),
    w = wk(keyFor(date)),
    done = l.done && !reopen[date];
  const inPlan = new Set((w?.ex || []).map(e => e.id)),
    lx = l.ex || {};
  const extra = Object.keys(lx)
    .filter(i => !inPlan.has(i) && (lx[i].added || setsOf(lx[i]).length))
    .map(i => ({ id: i, name: lx[i].name, sets: lx[i].target || [] }));
  let a = [...(w?.ex || []), ...extra];
  if (done) a = a.filter(e => setsOf(lx[e.id]).length);
  return a.map((e, o) => {
    const x = lx[e.id] || {},
      name = x.name || e.name,
      n = Math.max(
        (e.sets || []).length,
        x.count || 0,
        ...Object.keys(x.sets || {})
          .filter(k => has(x.sets[k]?.r) || has(x.sets[k]?.w))
          .map(k => +k + 1),
      );
    return { ...e, plan: e.name, name, o, n: n || 1, x, last: lastOf(name, date) };
  });
};
const doneN = e => Array.from({ length: e.n }, (_, i) => has(e.x.sets?.[i]?.r)).filter(Boolean).length;
const openSet = e => {
  for (let i = 0; i < e.n; i++) if (!has(e.x.sets?.[i]?.r)) return i;
  return e.n;
};
const at = xs => {
  let i = cur[date];
  if (i === undefined || i > xs.length) {
    i = xs.findIndex(e => doneN(e) < e.n);
    if (i < 0) i = xs.length;
    cur[date] = i;
  }
  return i;
};
const seed = (e, i) => {
  const k = date + e.id + i,
    s = e.x.sets?.[i] || {},
    ls = e.last ? setsOf(e.last.e) : [],
    p = ls[i] || ls[ls.length - 1] || {},
    b = i ? e.x.sets?.[i - 1] || {} : {};
  return (draft[k] ??= {
    w: has(s.w) ? s.w : has(s.r) ? '' : ls.length ? (p.w ?? '') : (b.w ?? ''),
    r: has(s.r) ? s.r : (p.r ?? ''),
  });
};
const wtop = (l, xs, i) =>
  `<div style="padding:14px 4px 0"><div class="row"><button class="plain" data-a="over">${over ? 'Back to sets' : 'All exercises'}</button><button class="plain" style="color:var(--ink)" data-a="tab" data-v="today">Close</button></div><div class="seg" style="margin-top:8px">${xs.map((e, n) => `<i class="${n === i ? 'c' : doneN(e) >= e.n ? 'd' : ''}"></i>`).join('')}</div>`;
const arrow = '<svg class="i go-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
function vWorkout() {
  const p = plan(),
    k = keyFor(date),
    w = wk(k),
    l = log(date),
    u = cfg().unit,
    xs = w || l.ex ? list() : [],
    i = at(xs),
    e = xs[i];
  const others = Object.entries(p.workouts)
      .filter(([n]) => n !== k)
      .sort((a, b) => (a[1].order || 0) - (b[1].order || 0)),
    nk = ahead(1)[0];
  const chooser = t =>
    `<h2 style="margin:26px 0 0">${t}</h2><div class="card list">${others.map(([n, x]) => `<button class="all" data-a="pick" data-v="${esc(n)}"><b>${esc(x.title)} <span class="mute" style="display:block">${(x.ex || []).length} exercises</span></b>${arrow}</button>`).join('') || '<p class="mute">No split loaded. Ask Claude to add it.</p>'}</div>`;
  const rows = xs
    .map(
      (e, n) =>
        `<button class="all" data-a="ex" data-v="${n}"><b>${esc(e.name)} <span class="mute" style="display:block">${setsOf(e.x).map(show).map(esc).join(', ') || (e.sets || []).map(esc).join(', ')}</span></b>${doneN(e) >= e.n ? tick : `<span class="mute">${doneN(e)}/${e.n}</span>`}</button>`,
    )
    .join('');
  if (l.done && !reopen[date])
    return (
      top_(
        l.title || w?.title,
        '<p class="mute" style="margin-top:4px">' +
          fmt(date, { weekday: 'long', month: 'short', day: 'numeric' }) +
          '</p>',
      ) +
      backTo() +
      `<p style="margin:14px 4px 0">Done${l.rating ? `, rated ${l.rating} of 10` : ''}${l.note ? `. ${esc(l.note)}` : ''}</p><div class="card list">${rows.replace(/data-a="ex"/g, 'data-a="none"')}</div><button class="big" style="margin-top:14px;background:var(--card);box-shadow:var(--sh)" data-a="reopen">Edit workout</button>`
    );
  if (!xs.length)
    return (
      top_(
        w ? w.title : 'Rest day',
        '<p class="mute" style="margin-top:4px">' +
          fmt(date, { weekday: 'long', month: 'short', day: 'numeric' }) +
          '</p>',
      ) +
      backTo() +
      `<div style="padding-inline:4px"><p style="margin-top:14px">${nk ? `${esc(nk[1].title)} is next, ${gap(today(), nk[0]) === 1 ? 'tomorrow' : 'on ' + fmt(nk[0], { weekday: 'long' })}.` : ''}</p>${chooser('Train anyway')}</div>`
    );
  if (over)
    return (
      wtop(l, xs, i) +
      `<h1 style="margin:18px 0 0">${w ? esc(w.title) : 'Workout'}</h1>${w?.note ? `<p class="mute" style="margin-top:8px">${esc(w.note)}</p>` : ''}<div class="card list" style="margin-top:14px">${rows}</div><button class="big" style="margin-top:14px;background:var(--card);box-shadow:var(--sh)" data-a="addex">Add an exercise</button><button class="go big" style="margin-top:10px" data-a="ex" data-v="${xs.length}">Finish workout</button>${chooser('Swap today’s workout')}</div>`
    );
  if (!e)
    return (
      wtop(l, xs, i) +
      `<h1 style="margin-top:18px">How was it?</h1><p class="mute" style="margin-top:8px">${xs.reduce((t, e) => t + doneN(e), 0)} of ${xs.reduce((t, e) => t + e.n, 0)} sets logged</p><div class="card lift"><h2>Rate the session, 1 to 10</h2><div class="rate" style="margin:0">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="${l.rating === n ? 'on' : ''}" aria-pressed="${l.rating === n}" data-a="rate" data-v="${n}">${n}</button>`).join('')}</div><textarea id="wnote" rows="2" data-f="wnote" aria-label="Workout note" placeholder="Workout note">${esc(l.note)}</textarea><button class="go big" data-a="finish">Finish workout</button></div><button class="plain" style="margin-top:8px" data-a="ex" data-v="${xs.length - 1}">Back to exercises</button></div>`
    );
  const q = date + e.id,
    si = Math.min(pos[q] ?? openSet(e), e.n),
    full = si >= e.n,
    t = e.sets?.[si],
    d = full ? null : seed(e, si),
    was = has(e.x.sets?.[si]?.r),
    un = e.x.unit || u;
  return (
    wtop(l, xs, i) +
    `<div data-ex="${esc(e.id)}" ><p class="mute" style="margin-top:16px">Exercise ${i + 1} of ${xs.length}</p><h1 style="margin-top:6px">${esc(e.name)}</h1><p class="mute" style="margin-top:10px">${e.last ? `Last time: ${setsOf(e.last.e).map(show).map(esc).join(', ')}` : 'First time logging this'}${e.warm ? `<br>Warm-up sets: ${esc(e.warm)}` : ''}</p>
${
  full
    ? `<div class="card lift"><h2 style="font-size:20px">All ${e.n} sets logged</h2><button class="go big" data-a="ex" data-v="${i + 1}">${i + 1 < xs.length ? 'Next exercise' : 'Finish up'}</button></div>`
    : `<div class="card lift"><div class="row"><h2>Set ${si + 1} of ${e.n}</h2><h2 class="hot">${t ? (/\d$/.test(t) ? 'Aim for ' + esc(t.replace('-', ' to ')) : esc(t)) : 'Extra set'}</h2></div>
${[
  ['w', 'load', un],
  ['r', 'reps', 'reps'],
]
  .map(
    ([f, n, lab]) =>
      `<div class="stp"><button data-a="step" data-v="-1" data-k="${f}" aria-label="Less ${n}">−</button><div><input id="d${f}" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" autocomplete="off" data-d="${f}" data-i="${si}" value="${esc(d[f])}" placeholder="${(f === 'r' && parseInt(t)) || 0}"><label for="d${f}">${esc(lab)}</label></div><button data-a="step" data-v="1" data-k="${f}" aria-label="More ${n}">+</button></div>`,
  )
  .join('')}
<button class="go big" data-a="logset">${was ? 'Save set' : 'Log set'}</button>${was ? '<button class="plain" data-a="clearset">Clear this set</button>' : ''}</div>`
}
<div style="margin-top:12px">${Array.from({ length: e.n }, (_, n) => (has(e.x.sets?.[n]?.r) && n !== si ? `<button class="dn" data-a="set" data-v="${n}" aria-label="Edit set ${n + 1}">${tick}<span>Set ${n + 1}</span><span>${esc(show(e.x.sets[n]).replace('×', ' × '))}</span></button>` : '')).join('')}</div>
<div class="row" style="margin-top:12px"><button style="background:var(--card);box-shadow:var(--sh)" data-a="ex" data-v="${i - 1}" ${i ? '' : 'disabled'}>Previous</button><button style="background:var(--card);box-shadow:var(--sh)" data-a="ex" data-v="${i + 1}">${full ? 'Next' : 'Skip'}</button></div>
<details id="d-${esc(e.id)}" style="margin-top:10px"><summary>${e.note ? 'Form cues and options' : 'Options'}</summary>${e.note ? `<p style="margin-bottom:14px">${esc(e.note)}</p>` : ''}<label for="n-${esc(e.id)}" class="mute sm">Machine taken? Rename for today</label><input class="txt" id="n-${esc(e.id)}" style="background:var(--card);margin-top:6px" data-s="name" autocomplete="off" value="${esc(e.name)}"><button style="margin-top:10px;background:var(--card);box-shadow:var(--sh)" data-a="addset">Add a set</button></details></div></div>`
  );
}
function vProgress() {
  const c = cfg(),
    ws = weights(),
    t = today(),
    now = avg(t),
    last = ws[ws.length - 1],
    mon = add(date, -((D(date).getDay() + 6) % 7)),
    diff = change(t),
    g = goalW();
  const seven = Array.from({ length: 7 }, (_, i) => add(mon, i));
  const cell = (ok, na, lab) =>
    `<td>${na ? '<span class="mute" aria-label="Not planned">–</span>' : `<span class="dot ${ok ? 'y' : ''}" role="img" aria-label="${lab}: ${ok ? 'done' : 'not done'}"></span>`}</td>`;
  const rows = [
    ['Weight', d => [has(day(d).weight)]],
    ['Food', d => [has(day(d).food?.kcal)]],
    ['Supps', d => [c.supps.length > 0 && c.supps.every(s => day(d).supps?.[slug(s)])]],
    ['Workout', d => [!!log(d).done, !plan().week[dow(d)] && !log(d).done]],
    ['Cardio', d => [!!day(d).cardio?.done]],
    ['Steps', d => [has(day(d).steps) && (!goalOn(d) || day(d).steps >= goalOn(d))]],
  ];
  const names = [
    ...new Set(
      ids('logs').flatMap(d =>
        Object.values(log(d).ex || {})
          .filter(e => setsOf(e).length)
          .map(e => e.name),
      ),
    ),
  ].sort();
  if (!names.includes(exName)) exName = names[0] || '';
  const hist = ids('logs')
    .reverse()
    .flatMap(d =>
      Object.values(log(d).ex || {})
        .filter(e => e.name === exName && setsOf(e).length)
        .map(e => [d, e]),
    );
  return (
    top_('Progress', '<p class="mute" style="margin-top:4px">' + out() + '</p>') +
    `<div class="figs"><div class="card"><b>${last ? one(last.w) : '–'}</b><p>${last ? (last.d === t ? 'today' : fmt(last.d)) + ', lb' : 'weight'}</p></div><div class="card"><b>${now ? now.toFixed(1) : '–'}</b><p>7-day average</p></div><div class="card">${diff === null ? `<b>${now && g ? one(Math.max(0, now - g)) : '–'}</b><p>lb to go</p>` : `<b>${(diff > 0.05 ? '+' : diff < -0.05 ? '−' : '') + one(Math.abs(diff))}</b><p>vs last week</p>`}</div></div>
<div class="card hero"><div class="row" style="padding-inline:18px"><h2>Weight</h2><div class="sw">${[
      [28, '4 weeks'],
      [0, 'Full prep'],
    ]
      .map(
        ([n, s]) =>
          `<button style="padding-inline:14px" aria-pressed="${range === n}" data-a="range" data-v="${n}">${s}</button>`,
      )
      .join('')}</div></div><svg id="chart" role="img" aria-label="Weight over time, listed below"></svg></div>
${
  ws.length
    ? `<p id="tip" class="mute sm" style="min-height:38px;margin:10px 4px 0">${tipText}</p><details id="allw" style="padding-inline:4px"><summary>All weigh-ins</summary><table>${[
        ...ws,
      ]
        .reverse()
        .map(
          x => `<tr><td>${fmt(x.d, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${x.w} lb</td></tr>`,
        )
        .join('')}</table></details>`
    : ''
}
<div class="card"><div class="row"><h2>Week of ${fmt(mon)}</h2><div><button class="plain" style="padding-inline:12px" data-a="day" data-v="-7" aria-label="Previous week">${chev(0)}</button><button class="plain" style="padding-inline:12px" data-a="day" data-v="7" aria-label="Next week" ${add(mon, 7) > t ? 'disabled' : ''}>${chev(1)}</button></div></div><table class="grid"><tr><th></th>${seven.map(d => `<th class="${d === t ? '' : 'mute'}">${fmt(d, { weekday: 'narrow' })}</th>`).join('')}</tr>${rows
      .map(
        ([n, f]) =>
          `<tr><th>${n}</th>${seven
            .map(d => {
              const [r, na] = f(d);
              return cell(r, na, n + ' ' + fmt(d));
            })
            .join('')}</tr>`,
      )
      .join('')}</table></div>
<div class="card">${names.length ? `<div class="set"><label for="exsel"><b>Lifts</b></label><select id="exsel" data-f="exsel">${names.map(n => `<option ${n === exName ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div><table>${hist.map(([d, e]) => `<tr><td class="mute">${fmt(d)}</td><td>${setsOf(e).map(show).map(esc).join(', ')} ${setsOf(e).some(x => has(x.w)) ? esc(e.unit || '') : ''}</td></tr>`).join('')}</table>` : '<h2>Lifts</h2><p class="mute sm">Your logged lifts show up here, by exercise.</p>'}</div>`
  );
}
function vPlan() {
  const p = plan(),
    c = cfg(),
    W = Object.entries(p.workouts).sort((a, b) => (a[1].order || 0) - (b[1].order || 0)),
    td = dow(today()),
    m = c.macros;
  return (
    top_('Your week', '<p class="mute" style="margin-top:4px">Tap a day to move a workout</p>') +
    `<div class="card list">${WEEK.map(d => `<div class="set ${d === td ? 't' : ''}"><label for="wk-${d}">${NAME[d]}</label><select id="wk-${d}" data-week="${d}"><option value="">Rest</option>${W.map(([i, x]) => `<option value="${esc(i)}" ${p.week[d] === i ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div>`).join('')}</div>
<div class="card list"><h2 style="padding-top:12px">Workouts</h2>${W.map(([i, x]) => `<details id="p-${esc(i)}" style="border-top:1px solid var(--line);margin-top:4px"><summary style="min-height:52px;color:var(--ink);font-weight:650;font-size:17px">${esc(x.title)}</summary><table style="margin-bottom:12px">${(x.ex || []).map(e => `<tr><td>${esc(e.name)}</td><td class="mute">${(e.sets || []).map(esc).join(', ')}</td></tr>`).join('')}</table></details>`).join('')}</div>
${
  m
    ? `<div class="card"><h2>Daily food</h2>${[
        ['train', 'Training days'],
        ['rest', 'Rest days'],
      ]
        .filter(([k]) => m[k])
        .map(
          ([k, n]) =>
            `<p class="mute sm" style="margin-top:12px">${n}</p><div class="four">${FOOD.map(([q, a, u]) => `<div><b>${N(m[k][q])}${u}</b><p>${a.toLowerCase()}</p></div>`).join('')}</div>`,
        )
        .join('')}</div>`
    : ''
}
<p class="mute sm ctr" style="margin-top:14px">Ask Claude to change exercises or food targets.</p>`
  );
}

/* ---- weight graph: solid average up to the last weigh-in, dashed path from there to stage weight ---- */
const tipText = 'Dots are weigh-ins, the line is your 7-day average, and the dashes are the path to stage weight.';
const grad =
  '<defs><linearGradient id="gl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--mark)" stop-opacity=".34"/><stop offset="1" stop-color="var(--mark)" stop-opacity=".05"/></linearGradient></defs>';
function draw() {
  const hero = $('#hero'),
    svg = hero || $('#chart');
  if (!svg) return;
  const W = svg.clientWidth,
    H = svg.clientHeight;
  if (!W) return;
  const as = hero ? date : today(),
    all = weights().filter(x => x.d <= as),
    c = cfg(),
    g = c.goalWeight,
    B = 30,
    T = hero ? 16 : 26;
  if (!all.length) {
    svg.innerHTML =
      grad +
      `<path d="M0 ${T + 10}L${W} ${H - B - 20}V${H}H0Z" fill="url(#gl)"/><path d="M0 ${T + 10}L${W} ${H - B - 20}" stroke="var(--mark)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" fill="none"/><text x="20" y="${H - 11}" font-size="13" fill="var(--mute)">Your first weigh-in starts the graph</text>`;
    return;
  }
  const last = all[all.length - 1],
    a1 = avg(last.d),
    full = !hero && !range,
    aim = g && c.show && c.show > last.d;
  let from = add(all[0].d, -2),
    to = add(from, 28);
  if (!full && add(as, 7) > to) {
    to = add(as, 7);
    from = add(to, -28);
  }
  if (full) {
    to = aim ? c.show : as;
    if (gap(from, to) < 28) to = add(from, 28);
  }
  const span = gap(from, to),
    x = d => (gap(from, d) / span) * (full && aim ? W - 26 : W),
    path = d => a1 + ((g - a1) * gap(last.d, d)) / gap(last.d, c.show);
  const end = aim ? (c.show < to ? c.show : to) : null,
    pts = all.filter(p => p.d >= from),
    pre = all.filter(p => p.d < from).pop(),
    line = pre ? [pre, ...pts] : pts;
  const vals = [...pts.map(p => p.w), ...line.map(p => avg(p.d)), a1, ...(end ? [path(end)] : [])];
  let lo = Math.min(...vals),
    hi = Math.max(...vals);
  if (hi - lo < 2) {
    const m = (hi + lo) / 2;
    hi = m + 1;
    lo = m - 1;
  }
  const base = H - B,
    y = v => T + ((hi - v) / (hi - lo)) * (base - T - 14),
    P = line.map(p => x(p.d).toFixed(1) + ' ' + y(avg(p.d)).toFixed(1)),
    x1 = x(last.d),
    y1 = y(a1),
    xe = end && x(end),
    ye = end && y(path(end));
  let s = grad;
  s += `<path d="M0 ${P[0].split(' ')[1]}L${P.join('L')}${end ? `L${xe} ${ye}` : ''}V${H}H0Z" fill="url(#gl)"/>`;
  if (!hero) {
    const st = [0.5, 1, 2, 5, 10, 20].find(q => (hi - lo) / q <= 5) || 50;
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st)
      s += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--ink)" opacity=".1"/>${full && Math.abs(v - g) < st / 2 ? '' : `<text x="${W - 20}" y="${y(v) - 5}" text-anchor="end" font-size="13" fill="var(--mute)">${+v.toFixed(1)}</text>`}`;
  }
  if (end)
    s += `<path d="M${x1} ${y1}L${xe} ${ye}" stroke="var(--mark)" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round" fill="none"/>`;
  if (P.length > 1)
    s += `<path d="M${P.join('L')}" fill="none" stroke="var(--mark)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += pts
    .map(
      p =>
        `<circle cx="${x(p.d)}" cy="${y(p.w)}" r="${pts.length > 45 ? 2 : 3}" fill="var(--ink)" opacity="${hero ? 0.4 : 0.6}"/>`,
    )
    .join('');
  s += `<circle cx="${x1}" cy="${y1}" r="8" fill="var(--mark)" stroke="var(--card)" stroke-width="3"/>`;
  if (full && end)
    s += `<circle cx="${xe}" cy="${ye}" r="7" fill="var(--card)" stroke="var(--ok)" stroke-width="3"/><text x="${xe - 14}" y="${ye + 15}" text-anchor="end" font-size="15" font-weight="700" fill="var(--ink)">${esc(one(g))} on show day</text>`;
  const lab = (X, t, k, f) =>
      `<text x="${X}" y="${H - 11}" text-anchor="${k}" font-size="13" fill="var(--${f})">${t}</text>`,
    cx = Math.min(Math.max(x1, 40), W - 40),
    td = last.d === today() ? 'Today' : fmt(last.d);
  s += lab(cx, td, 'middle', 'ink');
  if (cx > 120) s += lab(20, fmt(from), 'start', 'mute');
  if (cx < W - 110) s += lab(W - 20, fmt(to), 'end', 'mute');
  s += `<line id="hair" y1="0" y2="${base}" stroke="var(--ink)" opacity=".5" visibility="hidden"/>`;
  svg.innerHTML = s;
  if (!hero)
    svg.onpointermove = svg.onpointerdown = e => {
      if (!pts.length) return;
      const px = e.clientX - svg.getBoundingClientRect().left,
        p = pts.reduce((a, b) => (Math.abs(x(b.d) - px) < Math.abs(x(a.d) - px) ? b : a));
      $('#tip').textContent =
        `${fmt(p.d, { weekday: 'short', month: 'short', day: 'numeric' })}: ${p.w} lb, 7-day average ${avg(p.d).toFixed(1)}`;
      const h = $('#hair');
      h.setAttribute('x1', x(p.d));
      h.setAttribute('x2', x(p.d));
      h.setAttribute('visibility', 'visible');
    };
}

/* ---- render: never rebuild while a field is being typed in ---- */
const typing = () =>
  app.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
function render(force) {
  if (typing() && !force) {
    stale = true;
    return;
  }
  shell.classList.toggle('out', !signedIn());
  if (!signedIn()) {
    closeSheet();
    if (!$('#login')) app.innerHTML = vLogin();
    return;
  }
  if (!isLoaded()) {
    app.innerHTML =
      '<h1 style="padding:24px 4px 0">Prep</h1><p class="mute" style="padding:8px 4px">Loading your log…</p>';
    return;
  }
  paint();
  stale = false;
  const open = [...app.querySelectorAll('details[open]')].map(d => d.id).filter(Boolean),
    y = app.scrollTop;
  app.innerHTML = { today: vToday, workout: vWorkout, progress: vProgress, plan: vPlan, setup: vSetup }[tab]();
  for (const i of open) {
    const e = document.getElementById(i);
    if (e) e.open = true;
  }
  $('#pin').innerHTML = tab === 'today' ? cta() : '';
  app.className = tab === 'today' ? 'p' : '';
  app.scrollTop = y;
  for (const t of TABS) {
    const b = $('#t-' + t);
    if (b) t === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  }
  draw();
}
const go = t => {
  tab = TABS.includes(t) ? t : 'today';
  closeSheet();
  render(true);
  app.scrollTop = 0;
};
const num = (s, int) => {
  const v = String(s)
    .trim()
    .replace(int ? /[,\s]/g : /,/g, int ? '' : '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? (int ? Math.round(n) : Math.round(n * 100) / 100) : NaN;
};
const setPatch = (id, i, patch) => {
  const e = list().find(x => x.id === id);
  if (!e) return;
  save('logs/' + date, {
    date,
    workout: keyFor(date),
    title: wk(keyFor(date))?.title || 'Workout',
    skipped: false,
    ex: { [id]: { name: e.name, o: e.o, unit: e.x.unit || cfg().unit, target: e.sets || [], sets: { [i]: patch } } },
  });
};

const setLook = p => {
  save('settings/app', { theme: { ...look(), ...p } });
  render(true);
};
sysDark.addEventListener('change', paint);
shell.addEventListener('input', ev => {
  const t = ev.target,
    f = t.dataset.f;
  if (t.id === 'hue') {
    save('settings/app', { theme: { ...look(), hue: +t.value, mono: false } });
    paint();
    return;
  }
  let v;
  const bad = b => {
    b ? t.setAttribute('aria-invalid', 'true') : t.removeAttribute('aria-invalid');
    return b;
  };
  const put = p => save('days/' + date, { date, ...p });
  if (f === 'weight') {
    v = num(t.value);
    if (!bad(v !== null && !(v >= 80 && v <= 500))) put({ weight: v });
  } else if (f === 'steps') {
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > 150000)) put({ steps: v });
  } else if (f === 'cmin') {
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > 600) && cdraft) cdraft.min = v;
  } else if (f === 'note') put({ note: t.value });
  else if (f === 'wnote') save('logs/' + date, { date, workout: keyFor(date), note: t.value });
  else if (t.dataset.food) {
    const q = t.dataset.food;
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > (q === 'kcal' ? 15000 : 2000))) {
      put({ food: { [q]: v } });
      const u = t.dataset.un,
        g = +t.dataset.goal;
      $('#l-' + q).textContent = (has(v) ? foodState(v, g, u) + ', ' : '') + 'goal ' + N(g) + u;
    }
  } else if (t.dataset.s) {
    const id = t.closest('[data-ex]').dataset.ex,
      s = t.dataset.s;
    if (s === 'name') {
      if (t.value.trim()) save('logs/' + date, { date, workout: keyFor(date), ex: { [id]: { name: t.value.trim() } } });
    }
  } else if (t.dataset.d) {
    const e = list()[cur[date]];
    v = num(t.value, t.dataset.d === 'r');
    if (!bad(Number.isNaN(v))) seed(e, +t.dataset.i)[t.dataset.d] = v ?? '';
  }
  stale = true;
});
shell.addEventListener('change', ev => {
  const t = ev.target,
    c = t.dataset.c;
  if (t.id === 'hue') {
    t.blur();
    render(true);
    return;
  }
  if (t.id === 'when') {
    if (t.value && t.value <= today()) date = t.value;
    t.blur();
    render(true);
    return;
  }
  if (t.dataset.week) {
    save('plan/current', { week: { [t.dataset.week]: t.value } });
    render(true);
  } else if (t.dataset.f === 'exsel') {
    exName = t.value;
    render(true);
  } else if (c) {
    let v = t.value;
    if (c === 'stepGoal' || c === 'goalWeight') {
      v = num(v, c === 'stepGoal');
      if (Number.isNaN(v)) {
        t.setAttribute('aria-invalid', 'true');
        return;
      }
      t.removeAttribute('aria-invalid');
    } else if (c === 'supps')
      v = [
        ...new Set(
          v
            .split(',')
            .map(s => s.trim())
            .filter(Boolean),
        ),
      ];
    else if (c === 'show') v = v || null;
    const ks = Object.keys(cfg().stepGoals || {})
      .sort()
      .filter(x => x <= today())
      .pop();
    save('settings/app', c === 'stepGoal' && ks ? { stepGoals: { [ks]: v } } : { [c]: v });
    stale = true;
  }
});
app.addEventListener('focusout', () =>
  setTimeout(() => {
    if (stale && !typing()) render();
  }, 120),
);
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a,
    v = b.dataset.v,
    L = 'logs/' + date,
    base = () => ({ date, workout: keyFor(date), title: wk(keyFor(date))?.title || 'Workout' });
  if (a === 'tab') {
    if (location.hash.slice(1) !== v) location.hash = v;
    else go(v);
    return;
  }
  if (a === 'sheet') {
    cdraft = null;
    sheet = v;
    drawSheet(true);
    return;
  }
  if (a === 'close') {
    const i = v && $('#weight,#steps');
    if (i && !i.value.trim()) {
      i.focus();
      return;
    }
    closeSheet();
    return;
  }
  if (a === 'ctype') {
    cdraft.type = cdraft.type === v ? '' : v;
    drawSheet();
    return;
  }
  if (a === 'nudge') {
    const n = $('#' + b.dataset.k),
      w = b.dataset.k === 'weight',
      cur = num(n.value),
      x = has(cur) && !Number.isNaN(cur) ? cur : num(n.placeholder) || (w ? 150 : 0);
    n.value = w ? +(x + v * 0.1).toFixed(1) : Math.max(0, x + v * 5);
    n.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (a === 'cardio') {
    save('days/' + date, { date, cardio: { done: true, min: cdraft.min, type: cdraft.type } });
    closeSheet();
    return;
  }
  if (a === 'nocardio') {
    save('days/' + date, { date, cardio: { done: false, min: null, type: null } });
    closeSheet();
    return;
  }
  if (a === 'preset') {
    setLook(PRE[v][1]);
    return;
  }
  if (a === 'look') {
    const k = b.dataset.k;
    setLook(
      k === 'mode'
        ? { mode: v }
        : k === 'snow'
          ? { snow: !look().snow }
          : v === 'mono'
            ? { mono: true }
            : { hue: +v, mono: false },
    );
    return;
  }
  if (a === 'signout') {
    b.disabled = true;
    signOut().then(why => {
      b.disabled = false;
      if (why) say(why);
    });
    return;
  }
  if (a === 'goto') date = v;
  else if (a === 'day') {
    const d = add(date, +v);
    date = d > today() ? today() : d;
  } else if (a === 'now') date = today();
  else if (a === 'supp') save('days/' + date, { date, supps: { [v]: !day(date).supps?.[v] } });
  else if (a === 'skip') save(L, { ...base(), skipped: !log(date).skipped });
  else if (a === 'pick') {
    over = false;
    pick[date] = v;
    delete cur[date];
    if (Object.keys(log(date)).length) {
      save(L, { workout: v, title: wk(v).title });
    }
  } else if (a === 'over') over = !over;
  else if (a === 'ex') {
    cur[date] = Math.max(0, +v);
    over = false;
    render(true);
    app.scrollTop = 0;
    return;
  } else if (a === 'set') {
    const e = list()[cur[date]];
    pos[date + e.id] = +v;
  } else if (a === 'step') {
    const e = list()[cur[date]],
      f = b.dataset.k,
      n = $('#d' + f),
      d = seed(e, +n.dataset.i),
      q = f === 'r' ? 1 : (e.x.unit || cfg().unit) === 'kg' ? 2.5 : 5,
      lo = parseInt(e.sets?.[+n.dataset.i]);
    d[f] = f === 'r' && !has(d.r) && lo ? lo : Math.max(0, (+d[f] || 0) + q * v);
    n.value = d[f];
    n.removeAttribute('aria-invalid');
    return;
  } else if (a === 'logset' || a === 'clearset') {
    const e = list()[cur[date]],
      i = +$('#dr').dataset.i,
      w = num($('#dw').value),
      n = num($('#dr').value, 1);
    if (a === 'clearset') {
      setPatch(e.id, i, { w: null, r: null });
      delete draft[date + e.id + i];
    } else {
      if (!n || n > 200) {
        $('#dr').setAttribute('aria-invalid', 'true');
        $('#dr').focus();
        return;
      }
      if (Number.isNaN(w) || w > 2500) {
        $('#dw').setAttribute('aria-invalid', 'true');
        $('#dw').focus();
        return;
      }
      setPatch(e.id, i, { w, r: n });
      delete draft[date + e.id + i];
    }
    delete pos[date + e.id];
  } else if (a === 'addset') {
    const id = b.closest('[data-ex]').dataset.ex,
      e = list().find(x => x.id === id);
    save(L, { ...base(), ex: { [id]: { name: e.name, count: e.n + 1 } } });
    delete pos[date + id];
  } else if (a === 'addex') {
    const id = 'x' + Date.now().toString(36);
    save(L, { ...base(), ex: { [id]: { name: 'New exercise', added: true, count: 3, unit: cfg().unit } } });
    cur[date] = list().findIndex(x => x.id === id);
    over = false;
    render(true);
    const d = document.getElementById('d-' + id);
    if (d) {
      d.open = true;
      const n = document.getElementById('n-' + id);
      n.focus();
      n.select();
    }
    return;
  } else if (a === 'rate') save(L, { ...base(), rating: +v });
  else if (a === 'reopen') {
    reopen[date] = true;
    over = true;
  } else if (a === 'finish') {
    save(L, { ...base(), done: true, skipped: false });
    delete reopen[date];
    delete cur[date];
    over = false;
    location.hash = 'today';
    return;
  } else if (a === 'range') range = +v;
  render(true);
});
$('#sheet').addEventListener('pointerdown', e => {
  if (e.target.id === 'sheet') closeSheet();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
});
addEventListener('hashchange', () => go(location.hash.slice(1)));
document.addEventListener('visibilitychange', () => {
  const t = today();
  if (document.hidden || t === seen) return;
  if (date === seen) date = t;
  seen = t;
  render();
});
const ro = new ResizeObserver(() => {
  draw();
});
ro.observe($('#shell'));

/* ---- signing in ---- */
function vLogin() {
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  return `<div style="padding:24px 4px 0"><h1>Prep</h1><p class="mute" style="margin-top:8px">Sign in once and this phone stays signed in.</p></div>
${ios ? `<div class="card"><h2>Add it to your home screen first</h2><p class="mute" style="margin-top:6px">In Safari, tap Share, then Add to Home Screen. Open Prep from there and sign in.</p></div>` : ''}
<form id="login" class="card" style="display:grid;gap:14px"><div><label for="email" class="mute sm">Email</label><input class="txt" id="email" type="email" autocomplete="username" autocapitalize="none" required style="margin-top:6px"></div><div><label for="password" class="mute sm">Password</label><input class="txt" id="password" type="password" autocomplete="current-password" required style="margin-top:6px"></div><p id="why" role="alert" style="font-weight:600"></p><button class="go big">Sign in</button></form>`;
}
app.addEventListener('submit', async ev => {
  ev.preventDefault();
  const b = ev.target.querySelector('button');
  b.disabled = true;
  $('#why').textContent = '';
  const why = await signIn($('#email').value, $('#password').value);
  if (why && $('#why')) {
    b.disabled = false;
    $('#why').textContent = why;
  }
});

/* on a phone, keep an open sheet above the keyboard */
const view = window.visualViewport;
const fit = () => {
  const up = innerWidth < 600 && innerHeight - view.height > 80;
  $('#sheet').style.cssText = up ? `top:${view.offsetTop}px;height:${view.height}px;bottom:auto` : '';
};
view?.addEventListener('resize', fit);
view?.addEventListener('scroll', fit);

tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
start({ onChange: () => render(!signedIn() || !!$('#login')), onStatus: say });
render(true);

/* open instantly and offline; when a new version arrives, switch to it once nothing is being typed */
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  let next = false;
  const swap = () => {
    if (next && !sheet && !typing()) location.reload();
  };
  navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) {
      next = true;
      swap();
    }
  });
  document.addEventListener('visibilitychange', () =>
    document.hidden
      ? swap()
      : navigator.serviceWorker
          .getRegistration()
          .then(r => r?.update())
          .catch(() => {}),
  );
}
