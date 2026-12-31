// The screens. Views are plain HTML strings, redrawn after every change except while a field is being typed in.
import { crownAt, face, MOOD_NAMES, moodFor } from './faces.js';
import { asPlan, brief, read } from './coach.js';
import { API_URL } from './config.js';
import { drawFigures, facing, lit, litGroups, volume } from './body.js';
import {
  added,
  guess,
  keepMeal,
  KINDS,
  loose,
  MACROS,
  meals,
  newId,
  saved,
  savedFor,
  setMeals,
  showsPhoto,
} from './food.js';
import { drawing } from './foodart.js';
import { amount, eats, foodOf, foods, GROUPS, MOST, portion, search, sides } from './foods.js';
import { fuel } from './fuel.js';
import { canHelp, findMoves, helped, inPlace, keyOf, KITS, nice, PLACES, shelfOf, standIns } from './moves.js';
import { closeLens, openCamera, openViewer } from './lens.js';
import { addPhoto, dropPhoto, forgetPhotos, pic, sendPhotos } from './photos.js';
import { addShot, dropShot, forgetShots, sendShots, shot as daily } from './shots.js';
import {
  doc,
  email,
  has,
  ids,
  isLoaded,
  loadScores,
  merge,
  photoCall,
  save,
  scores,
  signedIn,
  signIn,
  signOut,
  start,
} from './store.js';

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
const TABS = ['today', 'workout', 'progress', 'plan', 'setup', 'why', 'board', 'shots'];
let tab = 'today',
  date = today(),
  seen = today(),
  pick = {},
  reopen = {},
  cur = {},
  pos = {},
  draft = {},
  over = null,
  range = 28,
  exName = '',
  food = '',
  arg = '',
  stale = false;
const cfg = () => merge({ unit: 'lb', supps: [] }, doc('settings', 'app'));
/* ounces a day */
const waterGoal = () => cfg().waterGoal || 100;
const drunk = d => day(d).water || 0;
const goalOn = d => {
  const m = cfg().stepGoals || {},
    k = Object.keys(m)
      .sort()
      .filter(x => x <= d)
      .pop();
  return k ? m[k] : cfg().stepGoal;
};
const plan = () => {
  const p = merge({ week: {}, workouts: {} }, doc('plan', 'current'));
  /* one that was taken out is left behind as null */
  for (const k in p.workouts) if (!p.workouts[k]) delete p.workouts[k];
  return p;
};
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
/* with help, the weight is what the machine takes off: −40 */
const load = s => (s.help ? (s.w ? '−' + s.w : 'Assisted') : s.w || 'BW');
const show = s => load(s) + '×' + s.r;
const signed = s => (s.help ? -(s.w || 0) : +s.w || 0);
const lastOf = (name, before) => {
  const n = keyOf(name);
  for (const d of ids('logs').reverse()) {
    if (d >= before) continue;
    for (const e of Object.values(log(d).ex || {})) if (keyOf(e.name) === n && setsOf(e).length) return { d, e };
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
/* ---- look: ready-made themes. Saved with settings, cached on this device so it opens in the right colours ---- */
const THEMES = [
    ['winter', 'Winter'],
    ['sunrise', 'Sunrise'],
    ['black', 'Black'],
    ['night', 'Night session'],
    ['aurora', 'Aurora'],
    ['gold', 'Pro card'],
  ],
  LK = 'prep-look-v1';
let shown = '',
  cached = {};
try {
  cached = JSON.parse(localStorage.getItem(LK) || '{}') || {};
} catch {}
/* mode and hue are what older versions saved */
const look = () => {
  const t = (isLoaded() ? doc('settings', 'app').theme : cached) || {};
  return {
    name: THEMES.some(x => x[0] === t.name)
      ? t.name
      : t.mode === 'dark'
        ? t.hue === 33 && !t.mono
          ? 'night'
          : 'black'
        : 'winter',
    snow: t.snow ?? true,
  };
};
/* the phone's status bar takes the colour of the top of the sky, whatever the hue */
const tint = () => {
  const p = document.createElement('canvas');
  p.width = p.height = 1;
  const g = p.getContext('2d', { willReadFrequently: true }),
    k = getComputedStyle(document.body).backgroundColor;
  g.fillStyle = k;
  g.fillRect(0, 0, 1, 1);
  const [r, q, b] = g.getImageData(0, 0, 1, 1).data;
  $('meta[name=theme-color]').content = `rgb(${r},${q},${b})`;
};
const paint = () => {
  const l = look(),
    r = document.documentElement,
    key = JSON.stringify(l);
  if (key === shown) return;
  shown = key;
  r.dataset.theme = l.name;
  r.classList.toggle('still', !l.snow);
  tint();
  if (isLoaded())
    try {
      localStorage.setItem(LK, key);
    } catch {}
};
/* snow: soft blurs of light plus a few flakes, spread by index so every open looks the same */
$('#sky').innerHTML =
  Array.from({ length: 18 }, (_, i) => {
    const s = [6, 16, 9, 24, 7, 12, 5, 19][i % 8],
      t = 17 + ((i * 7) % 13);
    return `<i style="left:${(i * 37 + 4) % 98}%;width:${s}px;height:${s}px;animation-duration:${t}s;animation-delay:-${((i * 5.3) % t).toFixed(1)}s;--dx:${i % 2 ? -22 : 26}px;--y:${10 + ((i * 53) % 330)}px;opacity:calc(var(--flake)*${s > 14 ? 0.6 : 1})"></i>`;
  }).join('') +
  [14, 41, 66, 88]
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
  food: '<path d="M5 3v5a3 3 0 006 0V3M8 3v18M16.500 3c-2 2-2.500 5-2.500 8.500h3.500zM17.500 3v18"/>',
  water: '<path d="M12 3s6.500 6.800 6.500 11.500a6.500 6.500 0 01-13 0C5.500 9.800 12 3 12 3zM9 14.500a3 3 0 003 3"/>',
  steps:
    '<path d="M3 17.500V8.500c1.500 1.200 3 1 4.200-.500l1.300-1.500 3.500 4.500c1 1.200 2.500 1.800 4 2 3 .400 5 1.500 5 4.500zM3 17.500h18M11 9.800l-1.700 1.500M13 11.800l-1.500 1.500"/>',
  cardio:
    '<path d="M12 20.500S3.500 15.500 3.500 9.500A4.500 4.500 0 0112 7.500a4.500 4.500 0 018.500 2c0 6-8.500 11-8.500 11zM6.500 12h3l1.500-3 2 5 1.500-2h3"/>',
  note: '<path d="M4 20l1-4.500L16.500 4a2 2 0 013 3L8 18.500zM14.500 6l3 3"/>',
  workout: '<path d="M3 12h18M6.500 7v10M17.500 7v10M3.500 9.500v5M20.500 9.500v5"/>',
  why: '<path d="M12 21.500c-4.300 0-7.500-3-7.500-7.300 0-3.500 2.200-5.400 3.900-7.700.5 1.700 1.100 2.500 2.100 3C10.300 6.300 11.300 3.800 13.600 2.500c.2 3.800 5.900 5.700 5.900 11.700 0 4.300-3.200 7.300-7.500 7.300z"/>',
  breakfast: '<path d="M3 18.500h18M6.500 18.500a5.500 5.500 0 0111 0M12 5.500v3M4.500 9.500l2 2M19.500 9.500l-2 2"/>',
  lunch:
    '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M18.500 5.500l-1.400 1.400M6.900 17.100l-1.400 1.400"/>',
  dinner: '<path d="M19.500 14.500A8 8 0 019.500 4.500a8 8 0 1010 10z"/>',
  snack:
    '<path d="M12 7.500c-1.500-1.200-6.500-1.700-6.500 4 0 5 3 9 5 9 .7 0 1-.4 1.500-.4s.8.4 1.500.4c2 0 5-4 5-9 0-5.700-5-5.200-6.500-4zM12 7.500c0-2 .7-3.500 2.500-4.500"/>',
  total: '<path d="M5 6h14M5 12h14M5 18h8"/>',
  camera:
    '<path d="M4 8h3.500L9 5.500h6L16.500 8H20a1 1 0 011 1v9.500a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13.500" r="3.500"/>',
  board:
    '<path d="M7.500 4h9v5.500a4.500 4.500 0 01-9 0zM7.500 5.500H4.200c0 3 1 4.700 3.700 5M16.500 5.500h3.300c0 3-1 4.700-3.700 5M12 14v4M8.500 20.500h7"/>',
  find: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5"/>',
};
const icon = n => `<svg class="g" viewBox="0 0 24 24" aria-hidden="true">${G[n]}</svg>`;
const goalW = () => cfg().goalWeight,
  change = d => {
    const a = avg(d),
      b = avg(add(d, -7));
    return a && b && weights().some(x => x.d <= add(d, -7)) ? a - b : null;
  };
const cap = t => t && t[0].toUpperCase() + t.slice(1);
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
  date === today() ? '' : '<button data-a="now" style="display:block;margin:14px auto 0">Back to today</button>';
const top_ = (t, sub = '') =>
  `<header class="top"><div><h1>${esc(t)}</h1>${sub ? `<p class="sub">${sub}</p>` : picker()}</div><button class="round" data-a="tab" data-v="setup" aria-label="Settings">${icon('gear')}</button></header>`;
const FOOD = [
  ['kcal', 'Calories', ''],
  ['p', 'Protein', ' g'],
  ['c', 'Carbs', ' g'],
  ['f', 'Fat', ' g'],
];
/* while `home` is running, its numbers stand in for the plan's, and carbs make up whatever calories are left */
const athome = d => cfg().home && d <= cfg().home.until;
const target = (t, d) => {
  const c = cfg(),
    /* with only one kind of day filled in, it counts for both */
    m = [c.macros?.[t], c.macros?.[t === 'train' ? 'rest' : 'train']].find(x => x?.kcal > 0),
    h = (athome(d) && c.home[t]) || {};
  if (!m) return null;
  const r = { p: 0, c: 0, f: 0, ...m, ...h };
  if (has(h.kcal) && !has(h.c)) r.c = Math.max(0, Math.round((r.kcal - r.p * 4 - r.f * 9) / 20) * 5);
  return r;
};
const kind = d => (wk(keyFor(d)) ? 'train' : 'rest');
const mac = () => target(kind(date), date);
const foodState = (v, g, u) => N(Math.abs(Math.round(g - v))) + u + (v > g ? ' over' : ' left');
const against = (v, g, u) => (g ? (has(v) ? foodState(v, g, u) + ', ' : '') + 'goal ' + N(g) + u : '');
const mealsOn = (d, t) => {
  const m = doc('plan', 'meals'),
    b = m.breakfasts || {},
    k = Object.keys(b)
      .sort()
      .filter(x => x <= d)
      .pop();
  return [...(k ? [{ name: 'Breakfast', ...b[k] }] : []), ...(m[t] || [])];
};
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
    a = [has(v.weight), has(v.food?.kcal), drunk(d) >= waterGoal(), has(v.steps), allSupps(d)];
  if (plan().week[dow(d)] || l.done) a.push(!!(l.done || l.skipped));
  return a.filter(Boolean).length / a.length;
};
const cta = () => {
  const l = log(date),
    ended = l.done || l.skipped;
  /* once a finished workout has been looked at or cleared, it lives on the Workout page only */
  if (ended && l.seen) return '';
  const w = wk(keyFor(date)),
    ex = w?.ex || [],
    nx = ahead(1)[0],
    sets = ex.reduce((t, e) => t + (e.sets || []).length, 0);
  const [cls, t, s, go] = l.done
    ? ['on', l.title || w?.title, `Done${l.rating ? `, rated ${l.rating} of 10` : ''}`, 'View']
    : l.skipped
      ? ['rest', w?.title, 'Skipped', 'Open']
      : w
        ? [
            'go',
            w.title,
            ex.length ? `${ex.length} exercises, ${sets} sets` : 'Add exercises as you go',
            logged(l) ? 'Continue' : 'Start',
          ]
        : [
            'rest',
            'Rest day',
            nx
              ? `${nx[1].title} ${gap(today(), nx[0]) === 1 ? 'tomorrow' : 'on ' + fmt(nx[0], { weekday: 'long' })}`
              : '',
            'Train',
          ];
  const inside = `<span><b>${esc(t)}</b><small>${esc(s)}</small></span><span>${l.done ? tick : ''}${go}</span>`;
  return ended
    ? `<div class="cta ${cls} ended"><button class="bare" data-a="seen" data-v="workout">${inside}</button><button class="bare" data-a="seen" aria-label="Clear this from Today"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>`
    : `<button class="cta ${cls}" data-a="${cls === 'go' ? 'begin' : 'tab'}" data-v="workout">${inside}</button>`;
};
/* under the workout's overview: the way in */
const startBar = () => {
  const l = log(date),
    xs = over && !(l.done && !reopen[date]) && (wk(keyFor(date)) || l.ex) ? list() : [];
  if (!xs.length) return '';
  const e = xs.find(e => doneN(e) < e.n);
  return `<button class="go cta" data-a="begin"><span><b>${logged(l) ? (e ? 'Keep going' : 'Finish up') : 'Start workout'}</b><small>${esc(e ? nice(e.name) : 'Every set is logged')}</small></span><span><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></span></button>`;
};
const plus = (v, label) =>
  `<button class="plus" data-a="sheet" data-v="${v}" aria-label="${label}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
const plate = (p, inside, label) => {
  const r = 93,
    c = 2 * Math.PI * r,
    arc = (Math.min(1, p) * c).toFixed(1);
  return `<button class="plate" data-a="sheet" data-v="${has(day(date).food?.kcal) ? 'food' : 'eat'}" aria-label="${label}"><svg viewBox="0 0 236 236" aria-hidden="true"><defs><linearGradient id="rim" x1="1" y1="0" x2="0" y2="1"><stop stop-color="var(--mark1)"/><stop offset=".55" stop-color="var(--mark)"/><stop offset="1" stop-color="var(--mark2)"/></linearGradient></defs>${p > 0 ? `<g fill="none" stroke-linecap="round" stroke-dasharray="${arc} ${c.toFixed(1)}"><circle cx="116" cy="118" r="${r}" stroke="oklch(var(--l) / .3)" stroke-width="16"/><circle cx="118" cy="118" r="${r}" stroke="url(#rim)" stroke-width="16"/><circle cx="118" cy="118" r="${r + 3.5}" stroke="#fff" stroke-opacity=".5" stroke-width="2.500"/></g>` : ''}</svg><span>${inside}</span></button>`;
};
/* supplements get a color each, stepping around the wheel from the theme's own */
const PILL = [
  ['0.62 0.17', 0, '0.97 0.012'],
  ['0.8 0.145', 'gold', '0.88 0.1'],
  ['0.68 0.14', 48, '0.97 0.012'],
];
const pill = i => {
  const [a, h, b] = PILL[i % PILL.length],
    hue = h === 'gold' ? 78 : `calc(var(--mh) + ${h})`;
  return `--p:oklch(${a} ${hue});--q:oklch(${b} ${hue})`;
};
/* water: a bottle that fills as you drink. `sips` is what undo takes back, `from` where the level was before a tap */
const CUP = 8,
  BOTTLE = 16;
let sips = {},
  from = null;
const levelAt = oz => (oz ? 244 - 152 * Math.min(1.06, oz / waterGoal()) : 256).toFixed(1);
const level = () => {
  const l = $('#level');
  return l && new DOMMatrix(getComputedStyle(l).transform).m42;
};
const toGo = left =>
  left <= 0
    ? 'Goal hit'
    : left <= CUP
      ? `${left} oz to go`
      : `About ${Math.ceil(left / CUP - 0.5)} cups${left < waterGoal() ? ' to go' : ''}`;
const GLASS =
  'M56 50C56 64 48 70 38 75 25 82 20 90 20 104V224Q20 244 40 244H112Q132 244 132 224V104C132 90 127 82 114 75 104 70 96 64 96 50Z';
const bottle = oz => {
  const g = waterGoal(),
    y = levelAt(oz);
  return `<button class="bare bottle" data-a="sheet" data-v="water" aria-label="${N(oz)} of ${N(g)} ounces of water. Type the total"><svg viewBox="-34 -8 212 280" aria-hidden="true"><defs>
<linearGradient id="gl"><stop stop-color="var(--g1)"/><stop offset=".3" stop-color="var(--g2)"/><stop offset=".68" stop-color="var(--g3)"/><stop offset="1" stop-color="var(--g4)"/></linearGradient>
<linearGradient id="wt"><stop stop-color="var(--wt2)"/><stop offset=".3" stop-color="var(--wt1)"/><stop offset=".62" stop-color="var(--wt)"/><stop offset="1" stop-color="var(--wt2)"/></linearGradient>
<linearGradient id="wb" gradientUnits="userSpaceOnUse" x1="20" x2="132"><stop stop-color="var(--wt2)"/><stop offset=".13" stop-color="var(--wt)"/><stop offset=".3" stop-color="var(--wt1)"/><stop offset=".6" stop-color="var(--wt)"/><stop offset="1" stop-color="var(--wt2)"/></linearGradient>
<linearGradient id="ws" x2="1" y2=".4"><stop stop-color="var(--wt1)"/><stop offset="1" stop-color="var(--wt)"/></linearGradient>
<linearGradient id="deep" x2="0" y2="1"><stop stop-color="var(--wt2)" stop-opacity="0"/><stop offset="1" stop-color="var(--wt2)" stop-opacity=".55"/></linearGradient>
<linearGradient id="cap"><stop stop-color="var(--go2)"/><stop offset=".3" stop-color="var(--go1)"/><stop offset=".62" stop-color="var(--go)"/><stop offset="1" stop-color="var(--go2)"/></linearGradient>
<linearGradient id="shine" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
<filter id="soft" x="-40%" y="-150%" width="180%" height="400%"><feGaussianBlur stdDeviation="6"/></filter><clipPath id="in"><path d="${GLASS}"/></clipPath></defs>
<g filter="url(#soft)"><ellipse cx="94" cy="250" rx="70" ry="9" class="cast"/>${oz ? `<ellipse cx="112" cy="254" rx="44" ry="6" fill="var(--wt)" opacity="${(0.55 * Math.min(1, oz / g)).toFixed(2)}"/>` : ''}</g>
<path d="M57 18V12Q57 0 69 0H83Q95 0 95 12V18" fill="none" stroke="url(#cap)" stroke-width="8"/>
<path d="M52 44V52C52 62 44 66 34 71 20 78 14 87 14 102V226Q14 250 38 250H114Q138 250 138 226V102C138 87 132 78 118 71 108 66 100 62 100 52V44Z" fill="url(#gl)" class="glass"/>
<g clip-path="url(#in)"><g id="level" data-y="${y}" style="transform:translateY(${from ?? y}px)"><g class="slosh"><path d="M-10 0H162V190H-10Z" fill="url(#wb)"/><path d="M-10 0H162V190H-10Z" fill="url(#deep)"/><ellipse cx="76" rx="58" ry="10" fill="url(#ws)"/></g>${[
    [48, 60, 4],
    [66, 84, 2.5],
    [84, 52, 3.5],
    [101, 78, 5],
    [112, 60, 2.5],
  ]
    .map(
      ([x, d, r], i) =>
        `<circle class="fizz" cx="${x}" cy="${d}" r="${r}" fill="#fff" style="--d:${-d}px;animation-delay:${i * 90}ms"/>`,
    )
    .join('')}</g></g>
<g class="marks">${[1, 0.75, 0.5, 0.25]
    .map(q => {
      const Y = levelAt(q * g);
      return `<path d="M22 ${Y}h${q === 1 ? 20 : 12}"/><text x="4" y="${+Y + 4.5}" text-anchor="end">${Math.round(g * q)}</text>`;
    })
    .join('')}</g>
<g class="gloss"><path d="M40 241C62 246 92 246 113 240" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".45"/><rect x="29" y="100" width="9" height="116" rx="4.500" fill="url(#shine)"/><rect x="44" y="104" width="3" height="66" rx="1.500" fill="url(#shine)" opacity=".7"/><path d="M129 108V220" stroke="#fff" stroke-width="2.500" stroke-linecap="round" opacity=".5"/><path d="M60 54C59 66 50 73 41 78" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/></g>
<rect x="46" y="16" width="60" height="30" rx="7" fill="url(#cap)"/>${[54, 61, 68, 76, 84, 91, 98].map(x => `<path d="M${x} 23V41" class="rib"/>`).join('')}<rect x="50" y="17.500" width="52" height="2" rx="1" fill="#fff" opacity=".35"/></svg></button>`;
};
const TUMBLER =
    '<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M7 7L11 37Q11.500 41 16 41H24Q28.500 41 29 37L33 7Z" fill="url(#gl)"/><path d="M8.700 17L11.300 36.500Q11.800 39.500 16 39.500H24Q28.200 39.500 28.700 36.500L31.300 17Z" fill="url(#wt)"/><ellipse cx="20" cy="17" rx="11.300" ry="2.600" fill="url(#ws)"/><ellipse cx="20" cy="7" rx="13" ry="3" class="lip"/><path d="M12.500 13L15 34" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/></svg>',
  FLASK =
    '<svg viewBox="0 0 40 44" aria-hidden="true"><rect x="14.500" y="1" width="11" height="6" rx="1.800" fill="url(#cap)"/><path d="M15.500 8V10C15.500 13 10.500 13.500 10.500 19V37Q10.500 42 15 42H25Q29.500 42 29.500 37V19C29.500 13.500 24.500 13 24.500 10V8Z" fill="url(#gl)"/><path d="M12 19V37Q12 40.500 15.500 40.500H24.500Q28 40.500 28 37V19Z" fill="url(#wt)"/><ellipse cx="20" cy="19" rx="8" ry="2" fill="url(#ws)"/><path d="M14.800 23V36" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/></svg>';
const vWater = () => {
  const oz = drunk(date),
    g = waterGoal(),
    last = (sips[date] || []).at(-1);
  return `<section class="water"><div><h2>Water</h2><p class="mute">${oz ? `<b class="num" style="color:var(--ink)">${N(oz)}</b> of ${N(g)} oz` : `Goal: ${N(g)} oz a day`}</p><p class="${oz >= g ? 'hit' : 'mute'}">${toGo(g - oz)}</p>
${last ? `<button class="plain" data-a="undrink"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4.500 9H14a5 5 0 010 10h-3"/></svg>Undo ${last} oz</button>` : ''}
<div class="sips">${[
    [CUP, 'cup', TUMBLER],
    [BOTTLE, 'bottle', FLASK],
  ]
    .map(
      ([n, k, art]) =>
        `<button class="bare" data-a="drink" data-v="${n}" aria-label="Add a ${k} of water, ${n} ounces"><i>${art}</i>+${n} oz</button>`,
    )
    .join('')}</div></div>${bottle(oz)}</section>`;
};
/* the days cardio is planned for. They count while there is one for every session */
const cardioDays = () => {
  const c = cfg().cardio || {};
  return c.days?.length && c.days.length === (c.perWeek ?? 3) ? c.days : [];
};
const cardioDue = d => {
  const on = cardioDays(),
    mon = add(d, -((D(d).getDay() + 6) % 7)),
    i = WEEK.indexOf(dow(d)),
    before = WEEK.slice(0, i).filter((_, n) => day(add(mon, n)).cardio?.done).length;
  return (
    on.includes(dow(d)) && !day(d).cardio?.done && before < WEEK.slice(0, i + 1).filter(k => on.includes(k)).length
  );
};
const why = () => doc('plan', 'why');
const lines = () => {
  const n = cfg().show ? gap(today(), cfg().show) : 0;
  return (why().lines || []).filter(x => n > 0 || !x.includes('{days}')).map(x => x.replace('{days}', n));
};
/* a small plate: the meal's photo, the food that was weighed, or a sign for the time of day */
const dish = m =>
  `<span class="dish">${m.img ? `<img data-img="${esc(m.img)}" ${pic(m.img) ? `src="${pic(m.img)}"` : ''} alt="">` : foodOf(m) ? drawing(foodOf(m).art) : icon(KINDS[m.t] ? m.t : 'total')}</span>`;
const mealName = m => m.name || KINDS[m.t] || 'Meal';
const served = () => {
  /* one plate for each meal of the day, however many foods are in it */
  const all = meals(date),
    a = all.filter((m, i) => i === all.findIndex(x => x.t === m.t)).map(m => all.find(x => x.t === m.t && x.img) || m);
  return a.length
    ? `<button class="bare served" data-a="sheet" data-v="food" aria-label="See what you ate">${a.map(m => `<span>${dish(m)}${esc(KINDS[m.t] || 'Meal')}</span>`).join('')}</button>`
    : '';
};
/* what is dragging the food score down, and what to eat next to fix it */
const fuelSays = (r, m, past) => {
  const v = r.eaten,
    far = k => N(Math.abs(Math.round(m[k] - v[k]))),
    k = N(Math.abs(Math.round(m.kcal - day(date).food.kcal))),
    ahead = x => v[x] > r.pace[x],
    [worst, cost] = Object.entries(r.lost).sort((a, b) => b[1] - a[1])[0] || ['', 0];
  if (r.over < 1) return past ? `Ended ${k} calories over` : `${k} calories over. Leave it there for today.`;
  if (past && r.full < 0.9 && cost < 15) return `Good ratio, but ${k} calories short`;
  if (cost < 6)
    return past
      ? 'Right on your macros'
      : r.full < 1
        ? 'Right on ratio. Keep it like that.'
        : 'You hit your macros. That’s the job.';
  if (worst === 'f' && ahead('f')) {
    if (v.f > m.f)
      return past ? `Fat ended ${far('f')} g over` : `Fat is ${far('f')} g over for the day. Lean only from here.`;
    if (past) return 'Too much of it came from fat';
    return `Fat ran ahead, ${far('f')} g left. Go lean${r.lost.p >= 6 ? ` and get your protein in` : ' from here'}.`;
  }
  if (worst === 'p') return past ? `Protein ended ${far('p')} g short` : `Protein is behind, ${far('p')} g to go`;
  if (worst === 'c')
    return ahead('c')
      ? past
        ? 'Heavy on carbs'
        : 'Carbs ran ahead. Make the next one protein.'
      : past
        ? `Carbs ended ${far('c')} g short`
        : `Light on carbs, ${far('c')} g left to eat`;
  return past ? 'Low on fat' : `Barely any fat yet. You’ve got ${far('f')} g to use.`;
};
/* the food score: shows from the first meal, and once the day is over the calories you missed count too */
const fuelLine = tag => {
  const m = mac(),
    r = m && fuel(day(date).food, m),
    past = date < today();
  if (!r) return '';
  const none = r.score === null,
    n = none ? 0 : Math.round((past ? r.earned : r.score) * 100),
    c = 2 * Math.PI * 27;
  return `<${tag} class="${tag === 'button' ? 'bare ' : ''}fuel" ${tag === 'button' ? 'data-a="sheet" data-v="food"' : ''}><span class="dial"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/>${n ? `<circle class="on" cx="32" cy="32" r="27" stroke-dasharray="${((n / 100) * c).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg><b>${none ? '–' : n}</b></span><span><b>Food score</b><small>${none ? 'Add protein, carbs and fat to get one' : fuelSays(r, m, past)}</small></span></${tag}>`;
};
function vToday() {
  const c = cfg(),
    sg = goalOn(date),
    v = day(date),
    w = wk(keyFor(date)),
    mt = mac(),
    k = weekSteps(date),
    df = change(date),
    g = goalW();
  const last = weights()
      .filter(x => x.d <= date)
      .pop(),
    left = last && g ? last.w - g : null,
    wks = last && c.show ? gap(last.d, c.show) / 7 : 0;
  const mon = add(date, -((D(date).getDay() + 6) % 7)),
    wd = Array.from({ length: 7 }, (_, i) => add(mon, i)),
    mx = Math.max(sg || 8000, ...wd.map(d => Math.max(day(d).steps || 0, goalOn(d) || 0))),
    cd = wd.filter(d => day(d).cardio?.done).length,
    cn = c.cardio?.perWeek ?? 3,
    ek = v.food?.kcal || 0,
    ls = lines();
  const under = !has(v.weight)
    ? 'Tap to weigh in'
    : left === null
      ? ''
      : left <= 0
        ? 'At stage weight'
        : df !== null && Math.abs(df) >= 0.05
          ? `${one(Math.abs(df))} lb ${df > 0 ? 'up' : 'down'} this week<br>${one(left)} to go`
          : `${one(left)} lb to go${wks > 1 ? `<br>${one(left / wks)} lb a week` : ''}`;
  return `<header class="home"><div>${picker()}<button class="round" data-a="tab" data-v="why" aria-label="Don’t fold: your goals">${icon('why')}</button>${vsButton()}<button class="round" data-a="tab" data-v="setup" aria-label="Settings">${icon('gear')}</button></div><h1>${esc(out())}</h1></header>
<div class="days">${wd
    .map(d => {
      const p = d > today() ? 0 : filled(d);
      return `<button data-a="goto" data-v="${d}" ${d > today() ? 'disabled' : ''} ${d === date ? 'aria-current="date"' : ''} aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${Math.round(p * 100)}% logged"><span>${fmt(d, { weekday: 'short' })}</span><b>${D(d).getDate()}</b><i style="--p:${Math.round(p * 100)}%"></i></button>`;
    })
    .join('')}</div>${backTo()}
<div class="scene"><div class="peaks"></div><svg id="hero" data-a="tab" data-v="progress" role="img" aria-label="Your weight as a slope down to stage weight on show day. Every weigh-in is listed under Progress."></svg><button class="bare ${has(v.weight) ? '' : 'no'}" data-a="sheet" data-v="weight" aria-label="${has(v.weight) ? `Weight ${v.weight} pounds. Change it` : 'Log this morning’s weight'}"><b>${esc(has(v.weight) ? one(v.weight) : last ? one(last.w) : '0.0')}<span>lb</span></b><small>${under}</small></button></div>
<div class="ground">
${vShot()}
${
  mt
    ? `<section><div class="line"><div><h2>Food</h2><p class="mute">${w ? 'High carb day' : 'Lower carb day'}</p></div>${plus('eat', 'Log food')}</div>
<div class="table"><svg class="fork" viewBox="0 0 34 176" aria-hidden="true"><path d="M7 4a2.500 2.500 0 015 0v38h2.500V4a2.500 2.500 0 015 0v38H22V4a2.500 2.500 0 015 0v46c0 9-4 13-6.500 15.500L23 166a6 6 0 01-12 0l2.500-100.500C11 63 7 59 7 50z"/></svg>${plate(ek / mt.kcal, `<b>${N(Math.abs(Math.round(mt.kcal - ek)))}</b>${ek > mt.kcal ? 'cal over' : 'cal left'}`, `Food: ${N(ek)} of ${N(mt.kcal)} calories. Log food`)}<svg class="knife" viewBox="0 0 34 176" aria-hidden="true"><path d="M13 6c0-3 3-4 5-2 8 9 9 30 8 58-.200 6-2 10-4 12l1.500 92a6 6 0 01-12 0z"/></svg></div>
<div class="mac">${FOOD.slice(1)
        .map(([f, n]) => {
          const x = v.food?.[f] || 0;
          return `<div><p>${n}</p><p><b>${N(x)}</b>${mt[f] ? ` / ${N(mt[f])}` : ''} g</p><div class="tube">${x && mt[f] ? `<i style="width:${Math.min(100, (x / mt[f]) * 100)}%"></i>` : ''}</div></div>`;
        })
        .join('')}</div>${fuelLine('button')}${served()}</section>`
    : `<section><h2>Food</h2><p class="mute" style="margin:2px 0 16px">Set what you’re aiming for and log against it</p><button data-a="tab" data-v="setup">Set food targets</button></section>`
}
${vWater()}
<section><div class="line"><div><h2>Steps</h2><p class="mute">${k ? `<b class="num" style="color:var(--ink)">${N(k.avg)}</b> a day, goal ${N(k.goal || 0)}` : sg ? `Goal: ${N(sg)} a day on average` : 'Set a goal in settings'}</p></div>${plus('steps', 'Log steps')}</div>
<div class="wk">${wd
    .map(d => {
      const n = day(d).steps || 0,
        gd = goalOn(d) || mx,
        h = Math.max(14, Math.round((n / mx) * 126)),
        H = Math.max(h, Math.round((gd / mx) * 126)),
        col = n && n >= gd ? 'ok' : 'mark';
      return `<button class="bare ${d === date ? 'n' : ''}" data-a="sheet" data-v="steps" data-k="${d}" ${d > today() ? 'disabled' : ''} aria-label="${fmt(d, { weekday: 'long' })}: ${n ? N(n) + ' steps' : 'not logged'}. Change it"><span style="height:${H}px">${n ? `<i style="height:${h}px;--c:var(--${col});--c1:var(--${col}1);--c2:var(--${col}2)"></i>` : ''}</span>${fmt(d, { weekday: 'narrow' })}</button>`;
    })
    .join(
      '',
    )}</div>${k?.goal && (k.left || k.avg >= k.goal) ? `<p class="mute" style="margin-top:14px">${k.left ? (k.need ? `${N(k.need)} ${k.left === 1 ? 'on Sunday' : 'a day through Sunday'} ${k.avg >= k.goal ? 'keeps you at' : 'gets you to'} ${N(k.goal)}` : 'This week’s goal is already covered') : 'Goal hit this week'}</p>` : ''}</section>
<section><button class="bare line" data-a="sheet" data-v="cardio"><span><b style="font-size:23px;font-weight:800;letter-spacing:-.02em">Cardio</b><br><span class="mute">${v.cardio?.done ? cap(esc(cardioSays(date))) || 'Done' : `${cardioDue(date) && date === today() ? 'Due today, ' : ''}${cd} of ${esc(cn)} this week`}</span></span><span class="balls ${Math.max(cn, cd) > 4 ? 'many' : ''}" role="img" aria-label="${cd} of ${esc(cn)} sessions this week">${Array.from({ length: Math.max(cn, cd) }, (_, i) => `<i class="${i < cd ? 'y' : ''}"></i>`).join('')}</span></button></section>
<section><h2>Supplements</h2>${
    c.supps.length
      ? `<div class="pills">${c.supps
          .map((s, i) => {
            const on = !!v.supps?.[slug(s)];
            return `<button class="bare" aria-pressed="${on}" data-a="supp" data-v="${esc(slug(s))}"><i style="${pill(i)}">${on ? tick : ''}</i>${esc(s)}</button>`;
          })
          .join('')}</div>`
      : '<p class="mute">Add them in settings.</p>'
  }</section>
${vFeel()}
${vsLine()}
${ls.length ? `<section><button class="say" data-a="tab" data-v="why">${esc(ls[D(today()).getDate() % ls.length])}<small>Don’t fold</small></button></section>` : ''}
</div>`;
}
/* a photo of yourself every day, from the first one on, so the whole prep can be played back at the end */
const shotDays = () => ids('days').filter(d => day(d).shot);
const print = d =>
  `<img data-small="${esc(day(d).shot)}" ${daily('small', day(d).shot) ? `src="${daily('small', day(d).shot)}"` : ''} alt="">`;
const vShot = () => {
  const all = shotDays(),
    mine = day(date).shot,
    n = all.indexOf(date) + 1,
    pile = all.filter(d => d <= date).slice(-3);
  return `<section class="line shots"><button class="bare" data-a="${all.length ? 'tab' : 'snap'}" data-v="${all.length ? 'shots' : date}"><b>Daily photo</b><br><span class="mute">${mine ? `Photo ${n} of your prep` : all.length ? 'Same spot, same light' : 'One a day. It’s a video by the end.'}</span></button>${pile.length ? `<button class="bare pile" data-a="tab" data-v="shots" aria-label="See your daily photos">${pile.map(d => `<i>${print(d)}</i>`).join('')}</button>` : ''}${mine ? '' : `<button class="plus" data-a="snap" data-v="${date}" aria-label="Take a photo">${icon('camera')}</button>`}</section>`;
};
function vShots() {
  const all = shotDays(),
    t = today(),
    first = all[0] || t,
    days = Array.from({ length: gap(first, t) + 1 }, (_, i) => add(t, -i));
  return `${top_('Daily photos', all.length ? `${all.length} of ${days.length} ${days.length === 1 ? 'day' : 'days'} so far` : 'One a day, all prep long')}
<div class="ground"><section>${
    all.length
      ? `<div class="wall">${days
          .map(d => {
            const w = day(d).weight,
              name = fmt(d, { month: 'short', day: 'numeric' });
            return day(d).shot
              ? `<button class="bare" data-a="look" data-v="${d}" aria-label="Photo from ${name}"><i>${print(d)}</i><b>${name}</b><small>${has(w) ? one(w) + ' lb' : ''}</small></button>`
              : `<button class="bare gone" data-a="snap" data-v="${d}" aria-label="Add a photo for ${name}"><i>${icon('camera')}</i><b>${name}</b><small>${d === t ? 'Not yet' : 'Missed'}</small></button>`;
          })
          .join('')}</div>`
      : `<div class="wall blank">${'<div><i></i></div>'.repeat(6)}</div><p class="mute ctr" style="margin-top:28px">Prop your phone in the same place every morning. The camera lays your last photo over the screen so you can line up with it, and by show day you’ve got the whole change on video.</p>`
  }<p class="mute ctr sm" style="margin-top:34px">Only you can see these.</p></section></div>`;
}
const takeShot = d => {
  const others = shotDays().filter(x => x !== d),
    before = others.filter(x => x < d).pop() || others[0],
    lines = before ? [{ name: 'last photo', id: day(before).shot }] : [];
  if (others[0] && others[0] !== before) lines.push({ name: 'day 1', id: day(others[0]).shot });
  openCamera({
    title: d === today() ? 'Daily photo' : fmt(d, { month: 'long', day: 'numeric' }),
    tip: lines.length ? 'Line yourself up with your last photo' : 'Prop your phone up and fit your whole body in',
    lines,
    async done(frame) {
      const old = day(d).shot,
        id = await addShot(frame, d);
      save('days/' + d, { date: d, shot: id });
      if (old) dropShot(old);
      render(true);
    },
  });
};
const FEEL = [
  ['Rough', 'M8.200 16.300c1.400-2.300 6.200-2.300 7.600 0'],
  ['Low', 'M8.700 15.800c1.300-1.100 5.300-1.100 6.600 0'],
  ['OK', 'M8.700 15.200h6.600'],
  ['Good', 'M8.300 14.300c1.500 1.900 5.900 1.900 7.400 0'],
  ['Great', 'M7.800 13.600c.800 4.200 7.600 4.200 8.400 0z'],
];
const vFeel = () => {
  const v = day(date),
    f = FEEL[v.feel - 1];
  return `<section><h2>How do you feel?</h2><p class="mute">${f ? f[0] : 'Tap one'}</p><div class="feel" role="group" aria-label="How do you feel?">${FEEL.map(([n, m], i) => `<button class="bare" aria-pressed="${v.feel === i + 1}" aria-label="${n}" data-a="feel" data-v="${i + 1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9.300v1.200M15 9.300v1.200"/><path d="${m}"/></svg></button>`).join('')}</div><button class="bare line jot" data-a="sheet" data-v="note"><span class="mute">${esc(v.note) || 'Add a note: sleep, hunger, energy'}</span>${icon('note')}</button></section>`;
};
/* for the moment before going off plan. The words are the owner's, kept with their data (plan/why) */
let hit = 0;
function vWhy() {
  const ls = lines(),
    t = ls[hit % ls.length] || 'Write down why you started. Read it when you want to quit.',
    n = cfg().show ? gap(today(), cfg().show) : 0,
    gs = why().goals || [];
  return `<div class="why"><header class="home"><div><h1>${n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} out` : 'Don’t fold'}</h1><button class="round" data-a="tab" data-v="today" aria-label="Close"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></header>
<button class="shout" data-a="hit" style="font-size:clamp(26px,${t.length < 48 ? 12.4 : t.length < 84 ? 10.4 : 9}cqw,${t.length < 48 ? 52 : 44}px)">${esc(t)}</button>
<div class="scene"><div class="peaks"></div><svg class="flag" viewBox="0 0 40 52" aria-hidden="true">${flag(1, 51, 50)}</svg></div>
<div class="ground">${gs.length ? `<section><h2 class="mute" style="font-size:16px;font-weight:650;letter-spacing:0">What this is for</h2><ol>${gs.map(x => `<li>${esc(x)}</li>`).join('')}</ol></section>` : ''}<section style="margin-top:44px"><button data-a="sheet" data-v="why">Change the words</button></section></div></div>`;
}
/* a flag standing at x, y */
const flag = (x, y, h) =>
  `<path d="M${x} ${y}V${y - h}" stroke="var(--ink)" stroke-width="2.500" stroke-linecap="round"/><path d="M${x + 1} ${y - h + 1}c7-4 12 4 19 1 4-1.500 6-1.500 9-1l-5 8.500 5 8.500c-3-.500-5-.500-9 1-7 3-12-5-19-1z" fill="url(#cloth)"/><defs><linearGradient id="cloth"><stop stop-color="var(--ok2)"/><stop offset=".3" stop-color="var(--ok1)"/><stop offset=".62" stop-color="var(--ok)"/><stop offset="1" stop-color="var(--ok2)"/></linearGradient></defs>`;

/* ---- the battle: two people, each scored out of 100 a day against their own targets. The points come from the
   database (prep_board), which never hands over anybody's entries ---- */
let when = today(), // the day or week on show
  span = 'day';
/* what earns points, and the muscles each one lights up on the body */
const PARTS = [
  ['food', 'Food', 'chest,abs'],
  ['workout', 'Workout', 'side delts,biceps,triceps'],
  ['steps', 'Steps', 'quads'],
  ['cardio', 'Cardio', 'calves'],
  ['water', 'Water', 'forearms,lats'],
  ['supps', 'Supps', 'traps'],
  ['weight', 'Weigh-in', 'adductors'],
];
const LOCKED = 80; // a day at or above this counts as locked in
const people = () => scores()?.people || [];
/* the battle starts once both are in, so nobody begins with a lead */
const since = () =>
  people()
    .filter(p => p.in && p.since)
    .map(p => p.since)
    .sort()
    .pop();
const counts = d => !!since() && d >= since() && d <= today();
/* one day in whole points out of 100, split by part so that the parts always add up to the score */
const points = (p, d) => {
  const day = p?.days?.[d];
  if (!day) return { total: 0, parts: {} };
  const on = PARTS.map(x => x[0]).filter(k => day[k]),
    all = on.reduce((t, k) => t + day[k][1], 0),
    raw = on.map(k => (day[k][0] / all) * 100),
    total = Math.round(raw.reduce((x, y) => x + y, 0)),
    whole = raw.map(Math.floor);
  let spare = total - whole.reduce((x, y) => x + y, 0);
  for (const i of raw.map((_, i) => i).sort((a, b) => raw[b] - whole[b] - (raw[a] - whole[a])))
    if (spare-- > 0) whole[i]++;
  return { total, parts: Object.fromEntries(on.map((k, i) => [k, [whole[i], (day[k][1] / all) * 100]])) };
};
const weekOf = d => {
  const mon = add(d, -((D(d).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => add(mon, i));
};
const sumUp = (p, ds) => {
  const r = { total: 0, parts: {} };
  for (const x of ds.filter(counts).map(d => points(p, d))) {
    r.total += x.total;
    for (const k in x.parts) r.parts[k] = [0, 1].map(i => (r.parts[k]?.[i] || 0) + x.parts[k][i]);
  }
  return r;
};
/* who came out ahead over some days: 0 you, 1 your rival, -1 level */
const leader = ds => {
  const [a, b] = people().map(p => sumUp(p, ds).total);
  return a === b ? -1 : a > b ? 0 : 1;
};
const versus = () => people().length > 1 && people()[1].in;
const rival = () => esc(people()[1]?.name || '');
/* "You won Tuesday by 7". `over` once nothing more can change */
const verdict = (ds, over, what) => {
  const [a, b] = people().map(p => sumUp(p, ds).total),
    n = Math.abs(a - b);
  if (!a && !b) return over ? `Nobody scored ${what}` : 'Nobody’s on the board yet';
  if (!n) return over ? `Dead even ${what}` : 'Dead even';
  return over
    ? `${a > b ? 'You' : rival()} won ${what} by ${N(n)}`
    : a > b
      ? `You’re up by ${N(n)}`
      : `${rival()} is up by ${N(n)}`;
};
/* Everybody's cartoon head, making the face the score deserves: by how far ahead they are, in points a day.
   Without a drawn look nothing shows. */
const mood = (i, ds) => {
  const [a, b] = people().map(p => sumUp(p, ds).total);
  if (!versus()) return moodFor(0, !i && a > 0);
  return moodFor((i ? b - a : a - b) / (ds.filter(counts).length || 1), a + b > 0);
};
let poked = 0;
const head = (i, ds, id, cls) => {
  const look = people()[i]?.face;
  return look?.hair ? face(look, mood(i, ds), id + i, cls) : '';
};
/* Today's way in: the button at the top and a line near the end */
const vsButton = () => {
  if (people().length < 2) return '<i id="vs" hidden></i>';
  const w = versus() && counts(today()) ? leader([today()]) : -1;
  return `<button class="round" id="vs" data-a="tab" data-v="board" aria-label="You against ${rival()}${w < 0 ? '' : w ? `. ${rival()} leads today` : '. You lead today'}">${head(0, [today()], 'fv', 'peek') || icon('board')}${w < 0 ? '' : `<i class="bead ${w ? 'rv' : ''}"></i>`}</button>`;
};
const vsLine = () => {
  if (people().length < 2) return '<section id="duel" hidden></section>';
  const t = today(),
    pts = people().map(p => points(p, t).total),
    y = add(t, -1),
    quiet = versus() && !pts[0] && !pts[1],
    news = !versus()
      ? `Waiting on ${rival()} to sign in`
      : quiet && D(t).getDay() === 1 && counts(y)
        ? verdict(weekOf(y), true, 'last week')
        : quiet && counts(y)
          ? verdict([y], true, 'yesterday')
          : verdict([t], false);
  return `<section id="duel"><button class="bare line" data-a="tab" data-v="board"><span><b style="font-size:23px;font-weight:800;letter-spacing:-.02em">Locked in</b><br><span class="mute">${news}</span></span><span class="tally">${pts
    .slice(0, versus() ? 2 : 1)
    .map((n, i) => `<span>${head(i, [t], 'fl', 'peek') || `<i class="bead ${i ? 'rv' : ''}"></i>`}${n}</span>`)
    .join('')}</span></button></section>`;
};
const CROWN =
  '<svg class="crown" viewBox="0 0 60 44" aria-hidden="true"><defs><linearGradient id="gold" x2="0" y2="1"><stop stop-color="oklch(.95 .1 98)"/><stop offset=".5" stop-color="oklch(.83 .15 86)"/><stop offset="1" stop-color="oklch(.62 .13 70)"/></linearGradient></defs><path d="M7 35L3.500 13Q3.300 11 5.200 12.300L17 20 28.300 4.400Q30 2.400 31.700 4.400L43 20 54.800 12.300Q56.700 11 56.500 13L53 35Q30 42 7 35Z" fill="url(#gold)" stroke="oklch(.55 .12 65)" stroke-width=".8" stroke-linejoin="round"/><path d="M8 31.500Q30 38 52 31.500" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><circle cx="4.500" cy="11" r="3" fill="url(#gold)"/><circle cx="30" cy="4" r="3.500" fill="url(#gold)"/><circle cx="55.500" cy="11" r="3" fill="url(#gold)"/><path d="M12 28L10.500 19" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/></svg>';
/* the body fills in with whatever has been earned */
const earned = r => {
  const m = {},
    all = Object.values(r.parts),
    max = all.reduce((t, x) => t + x[1], 0),
    mean = max ? all.reduce((t, x) => t + x[0], 0) / max : 0;
  /* a part that wasn't asked for, like a rest day's workout, goes along with the rest */
  for (const [k, , ms] of PARTS) {
    const x = r.parts[k],
      s = Math.round((x ? x[0] / x[1] : mean) * 20) / 20;
    for (const q of ms.split(',')) m[q] = Math.min(1, s);
  }
  return m;
};
function vBoard() {
  const ps = people();
  if (ps.length < 2)
    return top_('Locked in', 'You against a friend') + '<p style="padding:18px 4px">Nobody’s here to race yet.</p>';
  const t = today(),
    both = versus(),
    name = rival(),
    wk7 = weekOf(when),
    day = span === 'day',
    ds = day ? [when] : wk7,
    over = day ? when < t : wk7[6] < t,
    rs = ps.map(p => (counts(when) || !day ? sumUp(p, ds) : points(p, when))),
    lead = both && rs[0].total !== rs[1].total ? (rs[0].total > rs[1].total ? 0 : 1) : -1,
    what = day
      ? when === add(t, -1)
        ? 'yesterday'
        : fmt(when, { weekday: 'long' })
      : over
        ? `the week of ${fmt(wk7[0])}`
        : 'this week';
  /* today's biggest chances left */
  const open = PARTS.map(([k, n]) => [
    n.toLowerCase(),
    rs[0].parts[k] ? Math.round(rs[0].parts[k][1] - rs[0].parts[k][0]) : 0,
  ])
    .filter(x => x[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);
  const hint = !both
    ? `The battle starts the day ${name} signs in. Until then your score is practice.`
    : day && when === t
      ? rs[0].total >= 100
        ? 'You left nothing on the table today'
        : open.length
          ? `Still on the table: ${open.map(([n, v]) => `${v} for ${n}`).join(', ')}`
          : 'Log anything and your body starts to light up'
      : day
        ? fmt(when, { weekday: 'long', month: 'long', day: 'numeric' })
        : `${fmt(wk7[0])} to ${fmt(wk7[6])}`;
  const who = i =>
    `<div class="${i ? 'rv' : ''}">${lead === i && !ps[i].face?.hair ? CROWN : ''}${body(both || !i ? earned(rs[i]) : {}, 'whole', '', i ? `rv ${both ? '' : 'ghost'}` : '')}${ps[i].face?.hair ? `<button class="bare bobble ${i && !both ? 'ghost' : ''}" data-a="poke" data-v="${i}" aria-label="${i ? `${name}’s` : 'Your'} face, tap for another">${head(i, ds, 'fb')}${lead === i ? `<span style="top:${crownAt(ps[i].face, mood(i, ds))}%">${CROWN}</span>` : ''}</button>` : ''}<b>${both || !i ? N(rs[i].total) : '–'}</b><p><i class="bead"></i>${i ? name : 'You'}</p></div>`;
  const tug = ([k, n]) => {
    const [a, b] = rs.map(r => r.parts[k]),
      off = k === 'workout' && day ? 'Rest' : '–',
      none = r => (Object.keys(r.parts).length ? off : '0'),
      side = (x, r, i) =>
        `<b class="${x ? (x[0] ? '' : 'nil') : 'off nil'}">${both || !i ? (x ? N(x[0]) : none(r)) : '–'}</b><div class="tube ${i ? 'rv' : ''}">${x?.[0] ? `<i style="width:${Math.min(100, (x[0] / x[1]) * 100).toFixed(0)}%"></i>` : ''}</div>`;
    return `<div class="tug">${side(a, rs[0], 0)}<span>${n}</span>${side(b, rs[1], 1)}</div>`;
  };
  const glass = (p, d, i) => {
    const s = counts(d) ? points(p, d).total : 0;
    return `<span class="${i ? 'rv' : ''}">${s ? `<i style="height:${Math.max(8, s)}%"></i>` : ''}</span>`;
  };
  const past = [];
  if (both) for (let d = since(); d < t; d = add(d, 1)) past.push(d);
  const wins = past.map(d => leader([d])),
    weeks = [...new Set(past.map(d => weekOf(d)[0]))].filter(m => add(m, 6) < t).map(m => leader(weekOf(m))),
    runs = p => {
      let best = 0,
        n = 0;
      for (const d of [...past, t]) best = Math.max(best, (n = points(p, d).total >= LOCKED ? n + 1 : d === t ? n : 0));
      return best;
    },
    top = p => Math.max(0, ...[...past, t].map(d => points(p, d).total)),
    all = [
      ['Days won', ...[0, 1].map(i => wins.filter(w => w === i).length)],
      ['Weeks won', ...[0, 1].map(i => weeks.filter(w => w === i).length)],
      ['Total points', ...ps.map(p => sumUp(p, [...past, t]).total)],
      [`Longest run of ${LOCKED}+ days`, ...ps.map(runs)],
      ['Best day', ...ps.map(top)],
    ];
  const w = scores().worth || {},
    worth = k => (k === 'food' ? (w.food ?? (w.kcal || 0) + (w.protein || 0) + (w.carbs || 0)) : w[k] || 0),
    RULE = {
      food: 'Your food score, earned as you eat. Protein, carbs and fat should keep up with your calories. Low protein and too much fat cost the most, extra protein is free, and going over on calories loses points.',
      workout: 'Finish it for all of them. Part of it earns part. Planned rest days don’t cost you.',
      steps: 'Your goal is a weekly average, so one slow day is fine while your week is on goal.',
      cardio:
        'Due on your cardio days, which you pick in settings. Doing it early counts. With no days picked, you only lose these once there aren’t enough days left to finish the week’s sessions.',
      water: 'How close you got to your goal.',
      supps: 'All of them, every day.',
      weight: 'Just for stepping on the scale. The number never matters here.',
    };
  return `${top_('Locked in', both ? `You vs ${name}, day ${gap(since(), t) + 1}` : `You vs ${name}`)}
<div class="stage duel ${ps.some(p => p.face?.hair) ? 'heads' : ''}"><div class="peaks"></div>${who(0)}${who(1)}</div>
<div class="ground"><p class="big-say ctr">${both ? verdict(ds, over, what) : `Waiting on ${name}`}</p><p class="mute ctr" style="margin-top:8px">${hint}</p>
<div class="sw" style="margin-top:26px">${[
    ['day', when === t ? 'Today' : fmt(when, { weekday: 'long' })],
    ['week', wk7.includes(t) ? 'This week' : 'That week'],
  ]
    .map(([k, n]) => `<button aria-pressed="${span === k}" data-a="span" data-v="${k}">${n}</button>`)
    .join('')}</div>
<section style="margin-top:34px">${PARTS.filter(([k]) => worth(k))
    .map(tug)
    .join('')}</section>
<section><div class="row"><h2>${wk7.includes(t) ? 'Day by day' : `Week of ${fmt(wk7[0])}`}</h2><div class="turn"><button class="round" data-a="week" data-v="-1" aria-label="Earlier week" ${since() && wk7[0] > since() ? '' : 'disabled'}>${chev(0)}</button><button class="round" data-a="week" data-v="1" aria-label="Later week" ${wk7[6] < t ? '' : 'disabled'}>${chev(1)}</button></div></div>
<div class="race">${wk7
    .map(d => {
      const x = both && counts(d) && d < t ? leader([d]) : -1,
        s = ps.map(p => points(p, d).total);
      return `<button class="bare" data-a="when" data-v="${d}" ${counts(d) ? '' : 'disabled'} ${d === when && day ? 'aria-current="date"' : ''} aria-label="${fmt(d, { weekday: 'long' })}: you ${s[0]}${both ? `, ${name} ${s[1]}` : ''}"><em class="${x === 1 ? 'rv' : ''}">${x < 0 ? '' : CROWN}</em><div>${glass(ps[0], d, 0)}${both ? glass(ps[1], d, 1) : ''}</div>${fmt(d, { weekday: 'narrow' })}</button>`;
    })
    .join('')}</div></section>
${both ? `<section><h2>All time</h2><div class="tote">${all.map(([n, a, b]) => `<div><b class="${a < b ? 'nil' : ''}">${N(a)}</b><span>${n}</span><b class="${b < a ? 'nil' : ''}">${N(b)}</b></div>`).join('')}</div></section>` : ''}
<section><details id="d-rules"><summary>How points work</summary><p class="mute">Every day is out of 100, against your own targets. Anything you weren’t asked to do that day is left out, so different plans race fairly.</p><div class="eat">${PARTS.filter(
    ([k]) => worth(k),
  )
    .map(([k, n]) => `<div><b>${n}, ${N(worth(k))}</b><p>${RULE[k]}</p></div>`)
    .join('')}</div></details></section>
<p class="mute ctr" style="margin-top:40px">${name} sees your points, never your weight, meals, photos or notes. Same the other way.</p></div>`;
}

function vSetup() {
  const c = cfg(),
    l = look();
  const f = (id, k, lab, v, x = '') =>
    `<div class="set"><label for="${id}">${lab}</label><input id="${id}" data-c="${k}" value="${esc(v)}" placeholder="Not set" ${x}></div>`;
  const box = (t, k, n) =>
    `<td><input data-c="macros.${t}.${k}" inputmode="numeric" autocomplete="off" aria-label="${n}, ${t === 'train' ? 'training' : 'rest'} day" value="${esc(c.macros?.[t]?.[k])}" placeholder="–"></td>`;
  return `<header class="top"><h1 style="font-size:34px">Settings</h1><button data-a="tab" data-v="today">Done</button></header>
<div class="card"><h2>Theme</h2><div class="looks">${THEMES.map(([k, n]) => `<button class="bare" data-a="theme" data-v="${k}" aria-pressed="${k === l.name}"><span class="pv" data-theme="${k}"><span class="peaks"></span><em></em></span>${n}</button>`).join('')}</div>
<div class="row" style="margin-top:22px"><label for="snow"><b>Snow</b></label><button class="tog" id="snow" role="switch" aria-checked="${!!l.snow}" data-a="snow"></button></div></div>
<div class="card"><h2>Food targets</h2><table class="aims"><tr><th></th><th>Training day</th><th>Rest day</th></tr>${FOOD.map(([k, n, u]) => `<tr><th>${n}${u ? ', g' : ''}</th>${box('train', k, n)}${box('rest', k, n)}</tr>`).join('')}</table>${athome(today()) ? `<p class="mute sm" style="margin-top:12px">Through ${fmt(c.home.until)} the app uses your at-home numbers instead: ${N(target('train', today()).kcal)} and ${N(target('rest', today()).kcal)} calories.</p>` : ''}</div>
<div class="card"><h2>Targets</h2>${f('sg', 'stepGoal', 'Average steps a day', goalOn(today()), 'inputmode="numeric"')}${f('wg', 'waterGoal', 'Water a day, oz', waterGoal(), 'inputmode="numeric"')}${f('cw', 'cardio.perWeek', 'Cardio sessions a week', c.cardio?.perWeek ?? 3, 'inputmode="numeric"')}<div class="dows" role="group" aria-label="Cardio days">${WEEK.map(k => `<button aria-pressed="${cardioDays().includes(k)}" aria-label="Cardio on ${NAME[k]}" data-a="cday" data-v="${k}">${NAME[k][0]}</button>`).join('')}</div>${f('gw', 'goalWeight', 'Stage weight, lb', c.goalWeight, 'inputmode="decimal"')}${f('sd', 'show', 'Show date', c.show, 'type="date"')}<div class="set"><label for="un">Lift loads in</label><select id="un" data-c="unit"><option ${c.unit === 'lb' ? 'selected' : ''}>lb</option><option ${c.unit === 'kg' ? 'selected' : ''}>kg</option></select></div>${f('su', 'supps', 'Supplements', c.supps.join(', '))}</div>
<div class="card"><div class="row"><div><h2>Account</h2><p class="mute sm" style="overflow-wrap:anywhere">${esc(email())}</p></div><button data-a="signout" style="flex:none">Sign out</button></div></div>`;
}

/* ---- cardio: what a treadmill session burns ---- */
const TREADMILL = ['Incline walk', 'Run'];
const CARDIO = [...TREADMILL, 'Bike', 'Stairs'];
/* the weight a day is worked out with: that morning's, or the closest weigh-in before it */
const weighed = d => {
  const all = weights();
  return (all.filter(x => x.d <= d).pop() || all[0])?.w;
};
/* All the energy used, in calories. Walking is the LCDA graded walking equation (Looney 2019), which takes meters a
   second and percent grade and gives watts per kg. Running is the ACSM equation, meters a minute to oxygen per kg. */
const burn = (c, lb) => {
  if (!TREADMILL.includes(c?.type) || !(c.min > 0 && c.mph > 0 && lb > 0)) return null;
  const kg = lb * 0.45359237,
    g = c.incline || 0;
  if (c.type === 'Run' || c.mph >= 5) {
    const v = c.mph * 26.8224;
    return ((0.2 * v + (0.9 * v * g) / 100 + 3.5) * kg * c.min) / 200;
  }
  const v = c.mph * 0.44704,
    w = 1.44 + 1.94 * v ** 0.43 + 0.24 * v ** 4 + 0.34 * v * g * (1 - 1.05 ** (1 - 1.1 ** (g + 32)));
  return (w * kg * c.min * 60) / 4184;
};
const about = n => N(Math.round(n / 5) * 5);
const burned = d => (day(d).cardio?.done ? burn(day(d).cardio, weighed(d)) : null);
const cardioSays = d => {
  const c = day(d).cardio || {},
    n = burned(d);
  return [
    [has(c.min) ? `${c.min} min` : '', (c.type || '').toLowerCase()].filter(Boolean).join(' '),
    n ? `about ${about(n)} cal` : '',
  ]
    .filter(Boolean)
    .join(', ');
};
/* the deck tilts with the incline and the belt runs at the speed. The calories stand on it */
const tilt = c => -Math.min(14, Math.atan((c.incline || 0) / 100) * 69).toFixed(2);
const pace = c => (c.mph > 0 ? (2.6 / c.mph).toFixed(2) : 0);
const treadmill = c => {
  const n = burn(c, weighed(date));
  return `<div class="mill"><svg viewBox="0 -44 340 190" aria-hidden="true"><defs>
<linearGradient id="deck" x2="0" y2="1"><stop stop-color="var(--go1)"/><stop offset=".35" stop-color="var(--go)"/><stop offset="1" stop-color="var(--go2)"/></linearGradient>
<linearGradient id="post"><stop stop-color="var(--go1)"/><stop offset=".5" stop-color="var(--go)"/><stop offset="1" stop-color="var(--go2)"/></linearGradient>
<linearGradient id="belt" x2="0" y2="1"><stop stop-color="var(--mark1)"/><stop offset="1" stop-color="var(--mark2)"/></linearGradient>
<filter id="floor" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6"/></filter></defs>
<ellipse cx="172" cy="137" rx="142" ry="7" class="cast" filter="url(#floor)"/>
<rect x="262" y="96" width="10" height="42" rx="5" fill="url(#post)"/>
<g id="tilt" style="transform:rotate(${tilt(c)}deg)"><path d="M284 112L300 10" stroke="var(--go2)" stroke-width="11" stroke-linecap="round"/><path d="M282 112L298 10" stroke="url(#post)" stroke-width="7" stroke-linecap="round"/><path d="M296 22H250Q242 22 240 30" fill="none" stroke="url(#deck)" stroke-width="7" stroke-linecap="round"/><rect x="286" y="-10" width="17" height="32" rx="6" fill="url(#deck)" transform="rotate(9 294 6)"/>
<rect x="32" y="108" width="268" height="22" rx="11" fill="url(#deck)"/><path d="M246 118Q250 94 274 94H288Q304 94 304 112V118Q304 130 292 130H246Z" fill="url(#deck)"/><rect x="38" y="103" width="214" height="9" rx="4.500" fill="url(#belt)"/><path id="belt-run" d="M44 107.500H248" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="10 16" stroke-linecap="round" style="animation-duration:${pace(c)}s"/><path d="M46 124H236" stroke="#fff" stroke-opacity=".35" stroke-width="1.500" stroke-linecap="round"/>
<text id="cal" x="142" y="92" text-anchor="middle">${n ? about(n) : '–'}</text></g></svg><p id="cal-say" class="mute ctr">${calSay(n)}</p></div>`;
};
const calSay = n =>
  !weighed(date)
    ? 'Log your weight and this turns into calories'
    : n
      ? `calories at ${one(weighed(date))} lb, hands off the rails`
      : 'Put in your time, incline and speed';
/* what the sheet opens with: this day's session, or the last one like it */
const cardioDone = () => {
  const { min, type, mph, incline } = cdraft;
  return TREADMILL.includes(type) ? { min, type, mph, incline } : { min, type };
};
const lastCardio = type => {
  const d = ids('days')
    .filter(d => d <= date && day(d).cardio?.done && (!type || day(d).cardio.type === type))
    .pop();
  return d ? day(d).cardio : {};
};
const startCardio = (v, type) => {
  const c = cfg().cardio || {},
    l = lastCardio(type);
  return {
    /* rest days can have a longer session */
    min: v.min ?? (c.restMin && kind(date) === 'rest' ? c.restMin : (!c.restMin && l.min) || c.min || 30),
    type,
    incline: v.incline ?? l.incline ?? c.incline ?? 3,
    mph: v.mph ?? l.mph ?? (type === 'Run' ? 6 : (c.mph ?? 3)),
  };
};

/* ---- logging sheets: opened from Today or the + button, fields save as they are typed ---- */
let sheet = '',
  cdraft = null,
  hike = null;
/* steps are often only known the next day, so their sheet holds two days: { day: the one shown, pair, put: typed yet } */
const hikeOn = d => {
  const last = d >= add(today(), -1) ? today() : d;
  return { day: d, pair: [add(last, -1), last], put: false };
};
const dayName = d => (d === today() ? 'Today' : d === add(today(), -1) ? 'Yesterday' : fmt(d, { weekday: 'long' }));
const stepsOn = d => (has(day(d).steps) ? N(day(d).steps) : 'Not logged');
const stp = (id, f, val, lab, mode = 'decimal', ph = '') =>
  `<div class="stp"><button data-a="nudge" data-v="-1" data-k="${id}" aria-label="Less">−</button><div><input id="${id}" inputmode="${mode}" autocomplete="off" data-f="${f}" value="${esc(val)}" placeholder="${esc(ph)}"><label for="${id}">${lab}</label></div><button data-a="nudge" data-v="1" data-k="${id}" aria-label="More">+</button></div>`;
const SHEETS = {
  add() {
    const v = day(date),
      l = log(date),
      w = wk(keyFor(date)),
      t = (k, n, s, a = 'sheet') =>
        `<button data-a="${a}" data-v="${k}">${icon(k === 'eat' ? 'food' : k)}<span>${n}<small>${s}</small></span></button>`;
    return [
      'Log',
      `<div class="tiles">${t('weight', 'Weight', has(v.weight) ? one(v.weight) + ' lb' : 'Not yet')}${t('eat', 'Food', has(v.food?.kcal) ? N(v.food.kcal) + ' cal' : 'Not yet')}${t('water', 'Water', v.water ? N(v.water) + ' oz' : 'Not yet')}${t('steps', 'Steps', has(v.steps) ? N(v.steps) : 'Not yet')}${t('cardio', 'Cardio', v.cardio?.done ? 'Done' : 'Not yet')}${t('workout', 'Workout', esc(l.done ? 'Done' : w ? w.title : 'Rest day'), 'tab')}${t('camera', 'Daily photo', v.shot ? 'Taken' : 'Not yet', 'snap')}${t('why', 'Don’t fold', 'Why you started', 'tab')}</div>`,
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
  water() {
    return [
      'Water',
      `<div style="margin-block:22px 26px">${stp('water', 'water', day(date).water, `of ${N(waterGoal())} oz`, 'numeric', '0')}</div><button class="go big" data-a="close" data-v="save">Save</button><p class="mute sm ctr" style="margin-top:14px">A cup is ${CUP} oz, a regular bottle is about ${BOTTLE}</p>`,
    ];
  },
  steps() {
    hike ??= hikeOn(date);
    return [
      'Steps',
      `<div class="sw step-days" role="group" aria-label="Day" style="margin-top:16px">${hike.pair
        .map(
          d =>
            `<button aria-pressed="${d === hike.day}" data-a="stepday" data-v="${d}">${dayName(d)}<small>${stepsOn(d)}</small></button>`,
        )
        .join(
          '',
        )}</div><div class="ctr" style="margin-block:22px 26px"><input class="one" id="steps" inputmode="numeric" autocomplete="off" aria-label="Steps" data-f="steps" value="${esc(day(hike.day).steps)}" placeholder="0"><p class="mute" style="margin-top:4px">of <span id="step-goal">${N(goalOn(hike.day) || 0)}</span>, from Fitness or Health</p></div><button class="go big" data-a="close" data-v="save">Save</button>`,
    ];
  },
  cardio() {
    const v = day(date).cardio || {};
    cdraft ??= startCardio(v, v.type ?? lastCardio().type ?? cfg().cardio?.type ?? 'Incline walk');
    const c = cdraft,
      T = !c.type || CARDIO.includes(c.type) ? CARDIO : [...CARDIO, c.type],
      dial = (id, val, lab, mode) =>
        `<div><input id="${id}" inputmode="${mode}" autocomplete="off" data-f="${id}" value="${esc(val)}" placeholder="0"><label for="${id}">${lab}</label><span><button data-a="nudge" data-v="-1" data-k="${id}" aria-label="Less ${lab}">−</button><button data-a="nudge" data-v="1" data-k="${id}" aria-label="More ${lab}">+</button></span></div>`;
    return [
      'Cardio',
      `<div class="kinds">${T.map(t => `<button class="${c.type === t ? 'on' : ''}" aria-pressed="${c.type === t}" data-a="ctype" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>${
        TREADMILL.includes(c.type)
          ? `${treadmill(c)}<div class="dials">${dial('cmin', c.min, 'minutes', 'numeric')}${dial('cinc', c.incline, '% incline', 'decimal')}${dial('cmph', c.mph, 'mph', 'decimal')}</div>`
          : `<div style="margin-block:22px 24px">${stp('cmin', 'cmin', c.min, 'minutes', 'numeric')}</div>`
      }<button class="go big" data-a="cardio">Save cardio</button>${v.done ? '<button class="plain" style="width:100%;margin-top:8px" data-a="nocardio">Remove</button>' : ''}`,
    ];
  },
  note() {
    return [
      'Check-in note',
      `<label for="note" class="mute" style="display:block;margin:8px 0 12px">Sleep, hunger, energy, anything your coach should know</label><textarea id="note" rows="6" data-f="note">${esc(day(date).note)}</textarea><button class="go big" style="margin-top:14px" data-a="close">Save</button>`,
    ];
  },
};
/* ---- food: the day's meals, and one sheet to log a saved meal, a new one, or the whole day ---- */
let pane = '', // which way of logging is open
  shelf = '', // the part of the food library that is open
  wanted = '', // what is typed in its search
  before = null, // the last food weighed: {date, t, at}
  meal = null, // the meal being typed: {as: 'new' | 'meal' | 'loose' | 'saved', id, t, name, kcal, p, c, f, img, keep}
  sorting = false, // saved meals open to change instead of being logged
  fresh = ''; // the meal that just landed in the list
const grams = m =>
  FOOD.slice(1)
    .filter(([k]) => m[k])
    .map(([k, n]) => `${N(m[k])} g ${n.toLowerCase()}`)
    .join(', ');
/* a typed total that is less than the meals already logged */
const under = rest => MACROS.some(k => rest[k] < 0);
/* calories from the macros, for when only those are known */
const worked = m => (m.p || 0) * 4 + (m.c || 0) * 4 + (m.f || 0) * 9 || null;
SHEETS.food = () => {
  const m = mac() || {},
    t = kind(date),
    c = cfg(),
    e = day(date).food || {},
    tip = c.foodNote && date <= c.foodNote.until ? c.foodNote[t] : '',
    rest = loose(date),
    row = (id, x, name, small) =>
      `<button class="bare ate ${id === fresh ? 'fresh' : ''}" data-a="meal" data-v="${id}">${dish(x)}<span><b>${esc(name)}</b><small>${small}</small></span><em>${has(x.kcal) ? N(x.kcal) : '–'}<small>cal</small></em></button>`,
    left = (m.kcal || 0) - (e.kcal || 0),
    pace = fuel(e, m)?.pace || {},
    mark = k => (has(pace[k]) ? `<u style="left:${Math.min(100, (pace[k] / m[k]) * 100).toFixed(1)}%"></u>` : '');
  return [
    'Food',
    `<div class="tally-up"><p><b>${N(Math.abs(Math.round(m.kcal ? left : e.kcal || 0)))}</b> ${m.kcal ? `cal ${left < 0 ? 'over' : 'left'} of ${N(m.kcal)}` : 'cal'}</p>${tip ? `<p class="mute sm">${esc(tip)}</p>` : ''}<div class="mac">${FOOD.slice(
      1,
    )
      .map(
        ([k, n, u]) =>
          `<div><p>${n}</p><p><b>${N(e[k] || 0)}</b>${m[k] ? ` / ${N(m[k])}` : ''}${u}</p><div class="tube">${e[k] && m[k] ? `<i style="width:${Math.min(100, (e[k] / m[k]) * 100)}%"></i>` : ''}${mark(k)}</div></div>`,
      )
      .join(
        '',
      )}</div>${Object.keys(pace).length ? '<p class="mute sm pace">The marks show where each should be by now, for the calories you’ve eaten</p>' : ''}${fuelLine('div')}</div>
<button class="go big" data-a="sheet" data-v="eat">Log food</button>
<div class="plates">${meals(date)
      .map(x =>
        row(
          esc(x.id),
          x,
          mealName(x),
          [x.name ? KINDS[x.t] : '', foodOf(x) ? amount(x.w) : '', grams(x)].filter(Boolean).join('<br>'),
        ),
      )
      .join(
        '',
      )}${rest ? row('loose', rest, under(rest) ? 'Off by your day total' : 'Logged as a total', grams(rest)) : ''}</div>
${meals(date).length || rest ? '<p class="mute sm ctr" style="margin-top:18px">Tap one to change it or take it out</p>' : '<p class="mute ctr" style="margin-top:26px">Nothing logged yet</p>'}`,
  ];
};
/* the form for one meal, new or not */
const shot = m =>
  `<label class="shot ${m.img ? 'has' : ''}"><span class="dish">${m.img ? `<img data-img="${esc(m.img)}" ${pic(m.img) ? `src="${pic(m.img)}"` : ''} alt="Your meal">` : `<span>${icon('camera')}Add a photo</span>`}</span><input type="file" accept="image/*" data-f="shot" aria-label="${m.img ? 'Change the photo' : 'Add a photo'}"></label>${m.img ? '<button class="plain unshoot" data-a="unshoot">Remove photo</button>' : ''}`;
const kinds = m =>
  `<div class="kinds">${Object.entries(KINDS)
    .map(
      ([k, n]) =>
        `<button class="${m.t === k ? 'on' : ''}" aria-pressed="${m.t === k}" data-a="mkind" data-v="${k}">${n}</button>`,
    )
    .join('')}</div>`;
const keeper = m =>
  m.as === 'saved' || saved().some(x => x.id === m.from)
    ? ''
    : `<div class="row keep"><span><b>Save this meal</b><br><span class="mute sm">Log it again in one tap</span></span><button class="tog" role="switch" aria-label="Save this meal" aria-checked="${!!m.keep}" data-a="keep"></button></div>`;
const mealForm = () => {
  if (foodOf(meal)) return weighForm();
  const m = meal,
    n = worked(m);
  return `${shot(m)}${kinds(m)}
<input class="txt named" data-m="name" aria-label="Name" value="${esc(m.name)}" placeholder="${m.as === 'saved' ? 'Name' : 'Name it, if you want'}" autocomplete="off" maxlength="60" enterkeyhint="next">
<div class="nums"><div><input id="m-kcal" data-m="kcal" inputmode="numeric" autocomplete="off" value="${esc(m.kcal)}" placeholder="${n || 0}"><label for="m-kcal">calories</label></div>${FOOD.slice(
    1,
  )
    .map(
      ([k, n]) =>
        `<div><input id="m-${k}" data-m="${k}" inputmode="numeric" autocomplete="off" value="${esc(m[k])}" placeholder="0"><label for="m-${k}">${n.toLowerCase()}, g</label></div>`,
    )
    .join('')}</div>${
    m.was
      ? `<div class="sw half" role="group" aria-label="How much of it">${[
          [0.5, '½'],
          [1, 'As logged'],
          [1.5, '1½'],
          [2, 'Double'],
        ]
          .map(([q, n]) => `<button aria-pressed="${m.by === q}" data-a="amount" data-v="${q}">${n}</button>`)
          .join('')}</div>`
      : ''
  }${keeper(m)}`;
};
/* ---- the food library: pick a food, put it on the scale ---- */
const SCALE = 'prep-scale';
/* how this phone's owner weighs things: ounces or grams, and which foods with the peel on */
const habits = () => {
  try {
    return JSON.parse(localStorage.getItem(SCALE)) || {};
  } catch {
    return {};
  }
};
const learn = w => {
  const h = habits();
  try {
    localStorage.setItem(SCALE, JSON.stringify({ u: w.u, whole: { ...h.whole, [w.id]: w.whole } }));
  } catch {
    // It asks again next time.
  }
};
const lately = () => {
  const seen = new Set();
  for (let i = 0; i < 30 && seen.size < 12; i++)
    for (const m of meals(add(today(), -i)).sort((a, b) => (b.at || 0) - (a.at || 0))) if (foodOf(m)) seen.add(m.w.id);
  return [...seen].slice(0, 12).map(id => foodOf({ w: { id } }));
};
const weighing = x => ({
  as: 'new',
  /* the banana after the oats belongs to the same breakfast */
  t:
    before?.date === date && Date.now() - before.at < 20 * 6e4
      ? before.t
      : guess(date, date === today() && new Date(), true),
  name: x.name,
  w: { id: x.id, n: null, u: habits().u || 'oz', whole: !!x.waste && !!(habits().whole?.[x.id] ?? x.whole) },
});
const onShelf = () => {
  const list = wanted.trim() ? search(wanted) : shelf === 'lately' ? lately() : foods.filter(x => x.group === shelf),
    oz = (habits().u || 'oz') === 'oz';
  return list.length
    ? `<div class="menu shelf">${list.map(x => `<button class="bare" data-a="take" data-v="${x.id}"><span class="dish">${drawing(x.art)}</span><b>${esc(x.name)}</b><small>${oz ? `${Math.round(x.kcal * 0.283495)} cal/oz` : `${x.kcal} cal/100 g`}</small></button>`).join('')}</div>`
    : `<div class="none"><span class="dish">${icon('food')}</span><p><b>Not in the library</b></p><p class="mute">Type its calories and macros in yourself</p><button data-a="named">Add “${esc(cap(wanted.trim()))}”</button></div>`;
};
const library = () =>
  `<label class="find">${icon('find')}<input class="txt" id="find" type="search" data-f="find" aria-label="Search foods" placeholder="Search ${foods.length} foods" value="${esc(wanted)}" autocomplete="off" autocorrect="off" enterkeyhint="search" maxlength="40"></label>
<div class="shelves" role="group" aria-label="Kind of food" ${wanted.trim() ? 'hidden' : ''}>${[
    ...(lately().length ? [['lately', 'Lately']] : []),
    ...Object.entries(GROUPS),
  ]
    .map(
      ([k, n]) =>
        `<button class="${shelf === k ? 'on' : ''}" aria-pressed="${shelf === k}" data-a="shelf" data-v="${k}">${n}</button>`,
    )
    .join('')}</div><div id="found">${onShelf()}</div>`;
/* what the number on the scale comes to */
const net = w => {
  const x = foodOf({ w }),
    g = w.n && eats(w);
  return !g || !x.waste || !w.whole
    ? ''
    : `${w.u === 'oz' ? `${one(g / 28.3495)} oz` : `${Math.round(g)} g`} of that is food, the rest is ${esc(x.part)}`;
};
const weighForm = () => {
  const m = meal,
    x = foodOf(m),
    s = sides(x);
  return `<div class="scale"><span class="dish">${drawing(x.art)}</span><div class="pan"></div><div class="base"><label for="w-n">How much does it weigh?</label><div class="read"><input id="w-n" data-f="weigh" inputmode="decimal" autocomplete="off" value="${esc(m.w.n)}" placeholder="0" maxlength="7"><div class="sw" role="group" aria-label="Unit">${[
    'oz',
    'g',
  ]
    .map(u => `<button aria-pressed="${m.w.u === u}" data-a="unit" data-v="${u}">${u}</button>`)
    .join(
      '',
    )}</div></div></div></div>${s ? `<div class="sw sides" role="group" aria-label="How you weighed it">${s.map((n, i) => `<button aria-pressed="${m.w.whole === !i}" data-a="side" data-v="${i ? 0 : 1}">${n}</button>`).join('')}</div>` : ''}<p class="mute sm ctr" id="w-net">${net(m.w)}</p>
<div class="yield" aria-live="polite">${FOOD.map(([k, n, u]) => `<p><b id="w-${k}">${N(m[k] || 0)}${k === 'kcal' ? '' : u}</b>${n.toLowerCase()}</p>`).join('')}</div>${kinds(m)}${keeper(m)}`;
};
const onScale = () => {
  Object.assign(meal, portion(meal.w));
  holdDraft();
};
SHEETS.eat = () => {
  const mine = savedFor(guess(date, date === today() && new Date())),
    plans = mealsOn(date, kind(date)),
    m = mac() || {},
    v = day(date).food || {},
    sums = added(date),
    many = meals(date).length;
  const body =
    pane === 'new' || (pane === 'foods' && foodOf(meal))
      ? `${pane === 'foods' ? `<div class="row got"><button class="plain" data-a="shelves">${chev(0)}Foods</button><h3>${esc(meal.name)}</h3></div>` : ''}${mealForm()}<button class="go big" data-a="eaten">Log ${(KINDS[meal.t] || 'meal').toLowerCase()}</button>`
      : pane === 'foods'
        ? library()
        : pane === 'total'
          ? `<p class="mute" style="margin:18px 0 14px">${many ? `Everything you ate, the ${many === 1 ? 'meal' : `${many} meals`} you logged included${sums.kcal ? ` (${N(sums.kcal)} cal)` : ''}. Nothing gets counted twice.` : 'Everything you ate today, all at once'}</p>${FOOD.map(([f, n, u]) => `<div class="f"><label for="f-${f}"><b>${n}</b><br><span class="mute sm" id="l-${f}">${against(v[f], m[f], u)}</span></label><input id="f-${f}" inputmode="numeric" autocomplete="off" data-food="${f}" data-goal="${esc(m[f])}" data-un="${u}" value="${esc(v[f])}" placeholder="0"></div>`).join('')}<button class="go big" style="margin-top:10px" data-a="close">Save</button>`
          : `${
              mine.length
                ? `${sorting ? '<p class="mute ctr" style="margin-top:20px">Tap the one you want to change</p>' : ''}<div class="menu ${sorting ? 'open' : ''}">${mine.map(x => `<button class="bare" data-a="${sorting ? 'fix' : 'again'}" data-v="${esc(x.id)}">${dish(x)}<b>${esc(mealName(x))}</b><small>${has(x.kcal) ? N(x.kcal) + ' cal' : ''}${has(x.p) ? `<br>${N(x.p)} g protein` : ''}</small></button>`).join('')}</div><button class="plain" style="width:100%;margin-top:10px" data-a="sorting">${sorting ? 'Done' : 'Change saved meals'}</button>`
                : `<div class="none"><span class="dish">${icon('food')}</span><p><b>No saved meals yet</b></p><p class="mute">Log a new meal and turn on Save this meal. After that it’s one tap.</p><button data-a="pane" data-v="new">New meal</button></div>`
            }${plans.length ? `<h2 style="margin:30px 0 6px;font-size:20px">From your plan</h2>${plans.map((x, i) => `<div class="meal row"><span><b>${esc(x.name)}</b><br><span class="mute">${esc(x.what)}</span><br><span class="sm">${N(worked(x) || 0)} cal, ${esc(x.p)} g protein</span></span><button class="plus" data-a="planned" data-v="${i}" aria-label="Log ${esc(x.name)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>`).join('')}` : ''}`;
  return [
    'Log food',
    `<div class="sw" style="margin-top:14px">${[
      ['saved', 'Saved'],
      ['foods', 'Foods'],
      ['new', 'New meal'],
      ['total', 'Day total'],
    ]
      .map(([k, n]) => `<button aria-pressed="${pane === k}" data-a="pane" data-v="${k}">${n}</button>`)
      .join('')}</div>${body}`,
  ];
};
SHEETS.meal = () => [
  meal.as === 'saved'
    ? 'Saved meal'
    : meal.as === 'loose'
      ? 'Logged as a total'
      : foodOf(meal)
        ? esc(meal.name)
        : 'Change meal',
  `${meal.as === 'loose' ? '<p class="mute" style="margin-top:8px">Save it as a meal, or take it out if you’re logging those meals one by one</p>' : ''}${mealForm()}<button class="go big" data-a="eaten">Save</button><button class="plain" style="width:100%;margin-top:8px" data-a="uneat">${meal.as === 'saved' ? 'Delete saved meal' : 'Take it out'}</button>`,
];
/* A half-typed meal survives the phone closing the app, such as while looking up its calories somewhere else */
const DRAFT = 'prep-meal';
const blank = () => ({ as: 'new', t: guess(date, date === today() && new Date()) });
const started = m => !!m && (has(m.name) || has(m.img) || MACROS.some(k => has(m[k])));
const holdDraft = () => {
  if (meal?.as !== 'new') return;
  try {
    localStorage.setItem(DRAFT, JSON.stringify({ date, meal, at: Date.now() }));
  } catch {
    // It is still on screen.
  }
};
const heldDraft = () => {
  try {
    const x = JSON.parse(localStorage.getItem(DRAFT));
    return x?.date === date && Date.now() - x.at < 3 * 36e5 && started(x.meal) ? x.meal : null;
  } catch {
    return null;
  }
};
const tidy = img => img && img !== meal?.img && !showsPhoto(img) && dropPhoto(img);
const letGo = () => {
  const img = meal?.img;
  meal = null;
  localStorage.removeItem(DRAFT);
  tidy(img);
};
/* what gets stored: numbers and words only, with the empty ones cleared */
const plain = m => ({
  t: m.t || null,
  name: (m.name || '').trim() || null,
  kcal: has(m.kcal) ? m.kcal : worked(m),
  p: m.p ?? null,
  c: m.c ?? null,
  f: m.f ?? null,
  img: m.img || null,
  ...(foodOf(m) ? { w: m.w } : {}),
});
const logMeal = m => {
  fresh = newId();
  setMeals(date, { [fresh]: { ...m, at: Date.now() } });
};
const toFood = () => {
  sheet = 'food';
  drawSheet();
  fresh = '';
};
SHEETS.why = () => [
  'Your words',
  [
    ['goals', 'What this is for', 7],
    ['lines', 'Lines to hit you with', 14],
  ]
    .map(
      ([k, n, r]) =>
        `<label for="w-${k}" style="display:block;margin:18px 0 8px"><b>${n}</b><br><span class="mute sm">One per line${k === 'lines' ? '. {days} becomes the days left' : ''}</span></label><textarea id="w-${k}" rows="${r}" data-f="${k}">${esc((why()[k] || []).join('\n'))}</textarea>`,
    )
    .join('') + '<button class="go big" style="margin-top:14px" data-a="close">Save</button>',
];
/* a workout laid out: the muscles it hits, then every exercise with its sets */
SHEETS.workout = () => {
  const x = wk(arg);
  return [
    esc(x.title),
    `${body(lit(trains(x)), 'both', `Trains ${muscles(trains(x))}`, 'lay')}<p class="big-say ctr">${muscles(trains(x))}</p>${bare(x) ? '<p class="mute ctr" style="margin-top:6px">Its exercises get saved here the first time you do it</p>' : ''}${x.note ? `<p class="mute ctr" style="margin-top:6px">${esc(x.note)}</p>` : ''}<div class="moves">${planned(
      x,
    )
      .map(e => move(e, `data-a="part" data-v="${esc(e.id)}"`))
      .join(
        '',
      )}</div>${x.ex?.length ? '<p class="mute sm ctr" style="margin-top:14px">Tap an exercise to change it</p>' : ''}<button class="big" style="margin-top:20px" data-a="addto">Add exercise</button>`,
  ];
};
/* one exercise of the plan: its sets and reps, and swapping, moving or removing it */
let part = '', // its id
  sure = false;
const partOf = () => wk(arg)?.ex?.find(e => e.id === part);
const setParts = (k, f) => save('plan/current', { workouts: { [k]: { ex: f(wk(k).ex || []) } } });
SHEETS.part = () => {
  const e = partOf(),
    w = wk(arg),
    i = w.ex.indexOf(e),
    n = e.sets.length;
  return [
    esc(nice(e.name)),
    `<div class="row got"><button class="plain" data-a="whole">${chev(0)}${esc(w.title)}</button></div>${body(lit([e]), 'both', `Trains ${muscles([e]).toLowerCase()}`, 'lay')}<p class="big-say ctr">${muscles([e])}</p>${e.note ? `<p class="mute ctr" style="margin-top:6px">${esc(e.note)}</p>` : ''}
<h3 class="ctr" style="margin-top:26px">Reps for each set</h3><div class="rep-in" data-n="${n}">${e.sets.map((r, j) => `<input data-f="aim" data-i="${j}" aria-label="Reps for set ${j + 1}" autocomplete="off" autocapitalize="off" autocorrect="off" maxlength="12" value="${esc(/fail/i.test(r) ? 'max' : r)}">`).join('')}</div>
<div class="count"><button data-a="fewer" aria-label="One set less" ${n > 1 ? '' : 'disabled'}>−</button><b>${n} ${n === 1 ? 'set' : 'sets'}</b><button data-a="more" aria-label="One set more" ${n < 10 ? '' : 'disabled'}>+</button></div>
<button class="go big" style="margin-top:26px" data-a="swapin">${swapIcon}Swap exercise</button>
<div class="duo" style="margin-top:12px"><button data-a="shift" data-v="-1" ${i ? '' : 'disabled'}>Move up</button><button data-a="shift" data-v="1" ${i < w.ex.length - 1 ? '' : 'disabled'}>Move down</button></div>
<button class="plain" style="width:100%;margin-top:10px" data-a="dropit">${sure ? 'Tap again to take it out' : `Take it out of ${esc(w.title)}`}</button>`,
  ];
};
/* ---- the exercise library: swap one that's taken, for today or for good, or add one ---- */
const swapIcon =
  '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.500h15M15.500 5l3.500 3.500-3.500 3.500M20 15.500H5M8.500 12L5 15.500 8.500 19"/></svg>';
const KIT_ICON = {
  machine: '<path d="M5 21V3h14v18M12 3v8M8.500 11h7v8h-7zM8.500 15h7"/>',
  cable: '<path d="M4 3h16"/><circle cx="9" cy="7.500" r="3"/><path d="M12 7.500V16M8.500 20l3.500-4 3.500 4z"/>',
  dumbbell: '<path d="M6.500 7v10M3.500 9.500v5M17.500 7v10M20.500 9.500v5M6.500 12h11"/>',
  barbell: '<path d="M1.500 12h21M5 6v12M8 8.500v7M19 6v12M16 8.500v7"/>',
  smith: '<path d="M5 3v18M19 3v18M2.500 11h19M8.500 7.500v7M15.500 7.500v7"/>',
  body: '<circle cx="12" cy="4.700" r="2.200"/><path d="M5 10l7-.500 7 .500M12 9.500V15M8.500 21l3.500-6 3.500 6"/>',
};
/* what it's open for: { mode: 'swap' | 'add', k: the workout, id and name: the exercise that goes, plan: changing the
   plan itself }, and what it shows: { place, kit, hunt, pick } */
let lib = null;
const openLib = o => {
  const names = [
    ...split().flatMap(([, w]) => (w.ex || []).map(e => e.name)),
    ...ids('logs')
      .reverse()
      .flatMap(d => Object.values(log(d).ex || {}).filter(e => setsOf(e).length))
      .map(e => e.name),
  ];
  const w = wk(o.k),
    now = o.plan ? w?.ex || [] : list();
  lib = {
    ...o,
    all: shelfOf(names),
    taken: new Set(now.map(e => keyOf(e.name))),
    place: o.name
      ? 'like'
      : Object.keys(PLACES).find(p => trains(w || {})?.some(e => inPlace({ base: e.name }, p))) || 'chest',
    kit: '',
    hunt: '',
    pick: null,
    /* sets already logged go along if they are all done: then they were most likely done on the new one */
    carry: o.mode === 'swap' && !o.plan && now.some(e => e.id === o.id && doneN(e) >= e.n),
  };
  sheet = 'lib';
  drawSheet(true);
};
const does = x => muscles([{ name: x.base, sets: [''] }], 3);
const onRack = () => {
  const q = lib.hunt.trim(),
    all = (
      q
        ? findMoves(q, lib.all)
        : lib.place === 'like'
          ? standIns(lib.name, lib.all).filter(x => !lib.taken.has(x.id))
          : lib.all.filter(x => inPlace(x, lib.place))
    ).filter(x => !lib.kit || x.kit === lib.kit),
    some = all.slice(0, lib.place === 'like' && !q ? 14 : 45);
  return `${
    some.length
      ? `<div class="swap picks">${some
          .map(x => {
            const one = [{ name: x.base, sets: [''] }],
              l = lastOf(x.name, add(today(), 1)),
              on = lib.taken.has(x.id);
            return `<button class="bare" data-a="choose" data-v="${esc(x.id)}" ${on ? 'disabled' : ''}>${body(lit(one), facing(one), '', 'mini')}<span><b>${esc(nice(x.name))}</b><small>${does(x)}${on ? `<br>Already in ${lib.plan ? 'this workout' : 'today’s workout'}` : l ? `<br>Last ${esc(setsOf(l.e).map(show).join(', '))}` : ''}</small></span></button>`;
          })
          .join('')}</div>`
      : `<div class="none"><p><b>${q ? 'Not in the library' : 'Nothing like that here'}</b></p><p class="mute">${q ? 'Add it under that name and log it like any other' : 'Try another muscle, or everything instead of one kind of equipment'}</p></div>`
  }${q && !all.some(x => keyOf(x.name) === keyOf(q)) ? `<button class="big" style="margin-top:16px" data-a="choose">Use “${esc(cap(q))}”</button>` : ''}`;
};
SHEETS.lib = () => {
  const { mode, k, name, plan: inPlan, pick } = lib,
    w = wk(k),
    of = esc(w?.title || 'this workout'),
    title = mode === 'swap' ? `Swap ${esc(nice(name))}` : 'Add an exercise';
  if (pick) {
    const one = [{ name: pick.base, sets: [''] }],
      l = lastOf(pick.name, add(today(), 1)),
      say = mode === 'swap' ? 'Swap' : 'Add',
      old = mode === 'swap' && !inPlan && list().find(e => e.id === lib.id),
      done = old ? setsOf(old.x) : [];
    return [
      title,
      `<div class="row got"><button class="plain" data-a="rack">${chev(0)}Exercises</button></div>${body(lit(one), 'both', `Trains ${does(pick).toLowerCase()}`, 'lay')}<p class="big-say ctr">${esc(nice(pick.name))}</p><p class="mute ctr" style="margin-top:6px">${does(pick)}${canHelp(pick.name) ? '. Assisted or not, you pick set by set' : ''}</p>${l ? `<p class="ctr" style="margin-top:6px">Last ${esc(setsOf(l.e).map(show).join(', '))} on ${fmt(l.d)}</p>` : ''}
${
  done.length
    ? `<p class="ctr" style="margin-top:24px">You already logged ${esc(done.map(show).join(' and '))}. Which one ${done.length > 1 ? 'were those' : 'was that'} on?</p><div class="sw" role="group" aria-label="The logged sets" style="margin-top:12px">${[
        ['1', 'The new one'],
        ['', 'The old one'],
      ]
        .map(([c, t]) => `<button aria-pressed="${!!lib.carry === !!c}" data-a="carry" data-v="${c}">${t}</button>`)
        .join('')}</div>`
    : ''
}
${
  inPlan
    ? `<button class="go big" style="margin-top:24px" data-a="put" data-v="always">${say} it ${mode === 'swap' ? 'into' : 'to'} ${of}</button>`
    : `<button class="go big" style="margin-top:24px" data-a="put" data-v="today">${say} it just for today</button>${w && !bare(w) ? `<button class="big" style="margin-top:12px" data-a="put" data-v="always">${say} it for every ${of} day</button>` : ''}`
}`,
    ];
  }
  return [
    title,
    `<label class="find">${icon('find')}<input class="txt" id="hunt" type="search" data-f="hunt" aria-label="Search exercises" placeholder="Search ${lib.all.length} exercises" value="${esc(lib.hunt)}" autocomplete="off" autocorrect="off" enterkeyhint="search" maxlength="50"></label>
<div class="shelves" id="places" role="group" aria-label="Muscle" ${lib.hunt.trim() ? 'hidden' : ''}>${[
      ...(mode === 'swap' ? [['like', 'Best swaps']] : []),
      ...Object.entries(PLACES),
    ]
      .map(
        ([p, n]) =>
          `<button class="${lib.place === p ? 'on' : ''}" aria-pressed="${lib.place === p}" data-a="place" data-v="${p}">${n}</button>`,
      )
      .join('')}</div>
<div class="shelves kits" role="group" aria-label="Equipment">${Object.entries(KITS)
      .map(
        ([p, n]) =>
          `<button class="${lib.kit === p ? 'on' : ''}" aria-pressed="${lib.kit === p}" data-a="kit" data-v="${p}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${KIT_ICON[p]}</svg>${n}</button>`,
      )
      .join('')}</div><div id="rack">${onRack()}</div>`,
  ];
};
/* puts what was picked into today's workout, the plan, or both */
const put = always => {
  const { mode, k, id, plan: inPlan, pick } = lib,
    name = pick.name,
    w = wk(k),
    L = 'logs/' + date,
    base = { date, workout: keyFor(date), title: wk(keyFor(date))?.title || 'Workout', skipped: false },
    unit = cfg().unit,
    fill = n => Array(n).fill('8-12'),
    newKey = () => {
      let x = `${k}-${slug(nice(name))}`;
      while (w.ex?.some(e => e.id === x)) x += '-2';
      return x;
    };
  if (inPlan) {
    if (mode === 'swap') setParts(k, ex => ex.map(e => (e.id === id ? { ...e, name, note: '' } : e)));
    else
      setParts(k, ex => [
        ...ex,
        {
          id: newKey(),
          name,
          sets: ex[0]?.sets?.length ? fill(ex[0].sets.length) : fill(cfg().sets || 3),
          warm: '',
          note: '',
        },
      ]);
    return;
  }
  if (mode === 'add') {
    const n = cfg().sets || 3,
      x = always ? newKey() : 'x' + Date.now().toString(36);
    if (always) setParts(k, ex => [...ex, { id: x, name, sets: fill(n), warm: '', note: '' }]);
    else save(L, { ...base, ex: { [x]: { name, added: true, count: n, target: fill(n), unit } } });
    cur[date] = list().findIndex(e => e.id === x);
    return;
  }
  const e = list().find(x => x.id === id),
    did = doneN(e),
    sets = e.sets?.length ? e.sets : fill(e.n);
  if (always)
    setParts(k, ex =>
      ex.some(p => p.id === id)
        ? ex.map(p => (p.id === id ? { ...p, name, note: '' } : p))
        : [...ex, { id, name, sets, warm: '', note: '' }],
    );
  let to = id;
  if (did && !lib.carry) {
    /* done on the old one: those stay with it, and the new one gets all of its own */
    to = 'x' + Date.now().toString(36);
    save(L, {
      ...base,
      ex: {
        [id]: { cut: true },
        [to]: { name, added: true, after: id, count: e.n, target: sets, unit },
      },
    });
  } else save(L, { ...base, ex: { [id]: { name } } });
  for (const x in draft) if (x.startsWith(date + id)) delete draft[x];
  delete pos[date + id];
  cur[date] = list().findIndex(x => x.id === to);
};
SHEETS.day = () => {
  const on = plan().week[arg] || '';
  return [
    NAME[arg],
    `<div class="swap">${split()
      .map(([k, x]) => [k, x.title, muscles(trains(x)), body(lit(trains(x)), facing(trains(x)), '', 'mini')])
      .concat([['', 'Rest', 'Eat, sleep, grow', body({}, 'front', '', 'mini')]])
      .map(
        ([k, t, m, f]) =>
          `<button class="bare" data-a="move" data-v="${esc(k)}" aria-pressed="${k === on}">${f}<span><b>${esc(t)}</b><small>${m}</small></span>${k === on ? tick : ''}</button>`,
      )
      .join('')}</div>`,
  ];
};
SHEETS.meals = () => {
  const ms = mealsOn(athome(today()) ? add(cfg().home.until, 1) : today(), food),
    sum = f => ms.reduce((t, x) => t + (+x[f] || 0), 0);
  return [
    food === 'train' ? 'A training day' : 'A rest day',
    `<p class="mute">${athome(today()) ? 'For when you’re back to cooking for yourself. ' : ''}Adds up to about ${N(Math.round((sum('p') * 4 + sum('c') * 4 + sum('f') * 9) / 50) * 50)} calories and ${N(sum('p'))} g protein.</p><div class="eat">${ms.map(x => `<div><b>${esc(x.name)}</b><p>${esc(x.what)}</p><small>${esc(x.p)} g protein, ${esc(x.c)} g carbs, ${esc(x.f)} g fat</small></div>`).join('')}</div>`,
  ];
};
/* ---- the weekly check-in with an outside coach: settings/app.coach is its name ---- */
const DAYS_BACK = 14;
const nowPlan = () => {
  const c = cfg();
  return {
    macros: c.macros,
    steps: goalOn(today()),
    cardio: { perWeek: c.cardio?.perWeek ?? 3, min: c.cardio?.min, restMin: c.cardio?.restMin },
    water: waterGoal(),
    ...plan(),
  };
};
const setsSaid = e =>
  setsOf(e)
    .map(s =>
      has(s.w) || s.help
        ? `${has(s.w) ? s.w + (e.unit || cfg().unit) : ''}${s.help ? ' assist' : ''} x ${s.r}`.trim()
        : `${s.r} reps`,
    )
    .join(', ');
const checkIn = () => {
  const t = today(),
    c = cfg(),
    span = Array.from({ length: DAYS_BACK }, (_, i) => add(t, i - DAYS_BACK + 1)),
    mean = (ds, f) => {
      const a = ds.map(f).filter(x => has(x) && x > 0);
      return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    },
    say = d => {
      const v = day(d),
        l = log(d),
        w = wk(plan().week[dow(d)]),
        m = v.food || {};
      return `${fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })}: ${
        [
          has(v.weight) && `${one(v.weight)} lb`,
          has(m.kcal) &&
            `${N(m.kcal)} cal (${FOOD.slice(1)
              .map(([k, n]) => `${m[k] ?? '?'} ${n.toLowerCase()}`)
              .join(', ')})`,
          meals(d).some(x => x.name) &&
            `ate: ${meals(d)
              .filter(x => x.name)
              .map(x => x.name + (foodOf(x) ? ` (${amount(x.w)})` : ''))
              .join(', ')}`,
          has(v.steps) && `${N(v.steps)} steps`,
          v.cardio?.done &&
            `cardio: ${[cardioSays(d), v.cardio.mph ? `${v.cardio.incline || 0}% at ${v.cardio.mph} mph` : ''].filter(Boolean).join(', ') || 'done'}`,
          drunk(d) && `${N(drunk(d))} oz water`,
          l.done
            ? `${l.title || 'workout'} done${l.rating ? `, felt ${l.rating}/10` : ''}`
            : w && d < t && `${w.title} ${logged(l) ? 'partly done' : 'missed'}`,
          v.feel && `felt ${v.feel} of 5`,
          v.note && `note: ${v.note}`,
          l.note && `workout note: ${l.note}`,
        ]
          .filter(Boolean)
          .join(' | ') || 'nothing logged'
      }`;
    },
    week = (name, ds) => {
      const x = [
        [mean(ds, d => day(d).weight), v => `${v.toFixed(1)} lb`],
        [mean(ds, d => day(d).food?.kcal), v => `${N(Math.round(v))} cal`],
        [mean(ds, d => day(d).food?.p), v => `${Math.round(v)} g protein`],
        [mean(ds, d => day(d).steps), v => `${N(Math.round(v))} steps`],
      ].filter(([v]) => v);
      return `${name}: ${x.length ? `${x.map(([v, f]) => f(v)).join(', ')}, ${ds.filter(d => day(d).cardio?.done).length} cardio, ${ds.filter(d => log(d).done).length} workouts` : 'nothing logged'}`;
    },
    seen = {};
  for (const d of ids('logs').reverse()) if (log(d).done || logged(log(d))) seen[log(d).title || 'Workout'] ??= d;
  return brief({
    about: c.about,
    show:
      c.show && c.show >= t
        ? `My show is on ${fmt(c.show, { month: 'long', day: 'numeric', year: 'numeric' })}, ${gap(t, c.show)} days from today, ${fmt(t, { month: 'long', day: 'numeric' })}.`
        : '',
    days: DAYS_BACK,
    averages: `${week('Last 7 days', span.slice(7))}\n${week('The 7 before', span.slice(0, 7))}`,
    log: span.map(say).join('\n'),
    lifts: Object.entries(seen)
      .slice(0, 8)
      .map(
        ([n, d]) =>
          `${n}, ${fmt(d)}: ${Object.values(log(d).ex || {})
            .sort((a, b) => (a.o ?? 99) - (b.o ?? 99))
            .filter(e => setsOf(e).length)
            .map(e => `${nice(e.name)} ${setsSaid(e)}`)
            .join('; ')}`,
      )
      .join('\n'),
    plan: asPlan(nowPlan()),
  });
};
let answer = null; // what the pasted reply would change
/* the link that lets a coach read these entries and adjust the plan: it reaches this account and nothing else */
let link = null; // {on, made_at, used_at, key}, with the key only right after it was made
const askLink = async p_do => {
  const { data, error } = await photoCall('prep_coach_link', { p_do });
  link = error ? { wrong: true } : data;
  const box = $('#link');
  if (box) box.innerHTML = vLink();
};
const linkUrl = () => `${API_URL.replace(/\/prep$/, '/coach')}/${link.key}/mcp`;
const vLink = () => {
  const who = esc(cfg().coach);
  if (!link) return '<p class="mute">Checking…</p>';
  if (link.wrong)
    return `<p class="mute">Can’t reach it right now. Check your signal.</p><button class="big" data-a="link" data-v="look">Try again</button>`;
  if (link.key)
    return `<p class="mute">Here’s your private link. Whoever has it can read your logs and change your plan, so only paste it into ${who}. It’s shown this once.</p><textarea id="url" rows="4" readonly aria-label="Your private link">${linkUrl()}</textarea><button class="go big" data-a="copylink">Copy the link</button>`;
  if (link.on)
    return `<p class="mute">${link.used_at ? `Connected. ${who} last looked ${new Date(link.used_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}` : `Your link is on, but ${who} hasn’t used it yet`}</p><div class="duo" style="margin-top:14px"><button class="big" data-a="link" data-v="new">New link</button><button class="big" data-a="link" data-v="off">Turn off</button></div>`;
  return `<p class="mute">${who} can read your logs by itself and change your plan when you say yes. It only reaches your account.</p><button class="go big" data-a="link" data-v="new">Make my link</button>`;
};
SHEETS.coach = () => {
  const who = esc(cfg().coach);
  return [
    'Check in',
    `<h3>Connect ${who}</h3><div id="link">${vLink()}</div>
<h3 style="margin-top:38px">Or send it yourself</h3><ol class="ways"><li><h3>Copy your last two weeks</h3><p class="mute">Your weight, food, steps, cardio, lifts and plan, ready to paste</p><button class="go big" data-a="copy">Copy my logs</button><textarea id="out" rows="4" readonly hidden aria-label="Your week"></textarea></li>
<li><h3>Send it to ${who}</h3><p class="mute">Paste it in a chat. Add front, side and back photos, videos of your lifts, or anything you want changed.</p><a class="big" href="https://chatgpt.com/" target="_blank" rel="noopener">Open ${who}</a></li>
<li><h3>Load what it changes</h3><p class="mute">Copy the code block from its answer and paste it here</p><textarea id="reply" rows="3" data-f="reply" placeholder="Paste it here" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><div id="says">${says()}</div></li></ol>
<label for="about" style="display:block;margin:34px 0 10px"><b>What ${who} should know about you</b><br><span class="mute sm">Age, height, division, injuries, budget, foods you hate. It goes with every check-in.</span></label><textarea id="about" rows="5" data-f="about">${esc(cfg().about)}</textarea>`,
  ];
};
const says = () =>
  !answer
    ? ''
    : answer.wrong
      ? `<p class="wrong" role="alert">${esc(answer.wrong)}</p>`
      : `<ul>${answer.says.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button class="go big" data-a="load">Load these changes</button>`;
const stepPatch = v => {
  const k = Object.keys(cfg().stepGoals || {})
    .sort()
    .filter(x => x <= today())
    .pop();
  return k ? { stepGoals: { [k]: v } } : { stepGoal: v };
};
const loadAnswer = () => {
  const { steps, water, ...rest } = answer.settings,
    s = { ...rest, ...(steps ? stepPatch(steps) : {}), ...(water ? { waterGoal: water } : {}) };
  if (Object.keys(s).length) save('settings/app', s);
  if (Object.keys(answer.plan).length) save('plan/current', answer.plan);
};
const drawSheet = focus => {
  const open = !focus && $('#sheet .sh'),
    key = sheet + pane + (meal?.w?.id || '') + (sheet === 'lib' && lib.pick ? lib.pick.id : ''),
    y = open && open.dataset.k === key ? open.scrollTop : 0,
    [t, h] = SHEETS[sheet]();
  $('#sheet').innerHTML =
    `<div class="sh ${sheet === 'add' || sheet === 'day' ? 'low' : ''} ${open ? 'still' : ''}" data-k="${key}" role="dialog" aria-modal="true" aria-label="${t}"><div class="row"><h2>${t}${date === today() || ['workout', 'day', 'meals', 'why', 'coach', 'lib', 'part', 'steps'].includes(sheet) ? '' : ', ' + fmt(date)}</h2><button class="plain" data-a="close">Close</button></div>${h}</div>`;
  $('#sheet').hidden = false;
  $('#sheet .sh').scrollTop = y;
  drawFigures($('#sheet'));
  for (const e of [app, $('#dock')]) e.inert = true;
  if (focus) {
    const i =
      (!['eat', 'food', 'meal', 'lib', 'part'].includes(sheet) && $('#sheet input,#sheet textarea')) ||
      $('#sheet button');
    i?.focus();
    if (i?.tagName === 'INPUT') i.select();
  }
  fit();
};
const closeSheet = () => {
  if (!sheet) return;
  const s = sheet;
  sheet = '';
  lib = null;
  part = '';
  if (meal) letGo();
  cdraft = null;
  hike = null;
  answer = null;
  $('#sheet').hidden = true;
  $('#sheet').innerHTML = '';
  fit();
  for (const e of [app, $('#dock')]) e.inert = false;
  render(true);
  app
    .querySelector(`[data-a=sheet][data-v=${s}]${arg ? `[data-k="${CSS.escape(arg)}"]` : ''}`)
    ?.focus({ preventScroll: true });
};
const list = () => {
  const l = log(date),
    w = wk(keyFor(date)),
    done = l.done && !reopen[date];
  const inPlan = new Set((w?.ex || []).map(e => e.id)),
    lx = l.ex || {};
  let a = [...(w?.ex || [])];
  /* what was added today: next to the exercise it took over from, or at the end */
  for (const i in lx) {
    const x = lx[i];
    if (inPlan.has(i) || !(setsOf(x).length || (x.added && x.name !== 'New exercise'))) continue;
    const n = x.after ? a.findIndex(e => e.id === x.after) + 1 : 0;
    a.splice(n || a.length, 0, { id: i, name: x.name, sets: x.target || [] });
  }
  if (done) a = a.filter(e => setsOf(lx[e.id]).length);
  return a.map((e, o) => {
    const x = lx[e.id] || {},
      name = x.name || e.name,
      same = keyOf(name) === keyOf(e.name),
      used = Object.keys(x.sets || {})
        .filter(k => has(x.sets[k]?.r) || has(x.sets[k]?.w))
        .map(k => +k + 1),
      /* cut: swapped halfway through, so only the sets already done stay */
      n = x.cut ? Math.max(0, ...used) : Math.max((e.sets || []).length, x.count || 0, ...used);
    return { ...e, plan: e.name, name, note: same ? e.note : '', o, n: n || 1, x, last: lastOf(name, date) };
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
/* what the last session, or the set before, says about this one */
const before_ = (e, i, help) => {
  const like = x => !!x?.help === help,
    ls = e.last ? setsOf(e.last.e) : [],
    p = like(ls[i]) && ls[i] ? ls[i] : ls.filter(like).pop(),
    b = e.x.sets?.[i - 1];
  return { w: (p || (has(b?.r) && like(b) ? b : {})).w ?? '', r: (ls[i] || ls[ls.length - 1])?.r ?? '' };
};
const withHelp = (e, i) => {
  if (!canHelp(e.name)) return false;
  const ls = e.last ? setsOf(e.last.e) : [],
    p = ls[i] || ls[ls.length - 1],
    b = e.x.sets?.[i - 1],
    q = ls[i - 1];
  if (has(b?.r) && !(p && q && !!q.help === !!b.help)) return !!b.help;
  return p ? !!p.help : helped(e.name);
};
const seed = (e, i) => {
  const k = date + e.id + i,
    s = e.x.sets?.[i] || {};
  if (draft[k]) return draft[k];
  const done = has(s.r),
    help = done ? !!s.help : withHelp(e, i),
    p = before_(e, i, help);
  return (draft[k] = { w: has(s.w) ? s.w : done ? '' : p.w, r: done ? s.r : p.r, help });
};
const wtop = (xs, i) =>
  `<header class="wtop"><div class="row"><button class="plain" data-a="over">All exercises</button><button class="plain" data-a="tab" data-v="today">Close</button></div><div class="seg">${xs.map((e, n) => `<i class="${n === i ? 'c' : doneN(e) >= e.n ? 'd' : ''}"></i>`).join('')}</div></header>`;
/* a lit body. The figure is drawn after the screen is */
const body = (m, view, label, cls = '') =>
  `<canvas class="fig ${cls}" data-m="${esc(JSON.stringify(m))}" data-v="${view}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}></canvas>`;
const split = () => Object.entries(plan().workouts).sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
const planned = w =>
  (w?.ex || []).map(e => ({ ...e, n: (e.sets || []).length || 1, x: {}, last: lastOf(e.name, date) }));
/* a workout can start as only a title. Until its exercises are in, it shows what a day by that name usually trains */
const USUAL = [
  [/push/i, 'bench press,shoulder press,lateral raise,tricep pushdown'],
  [/pull|back/i, 'lat pulldown,row,rear delt fly,curl'],
  [/upper/i, 'bench press,row,lat pulldown,shoulder press,curl,tricep pushdown'],
  [/leg|lower|quad|ham|glute/i, 'squat,leg extension,leg curl,calf raise'],
  [/chest/i, 'bench press'],
  [/shoulder|delt/i, 'shoulder press,lateral raise'],
  [/arm/i, 'curl,tricep pushdown'],
];
const bare = w => !!w && !w.ex?.length;
const trains = w =>
  bare(w) ? (USUAL.find(([r]) => r.test(w.title))?.[1] || '').split(',').map(name => ({ name, sets: [''] })) : w.ex;
/* "Chest, triceps, shoulders", the most sets first */
const muscles = (ex, most = 4) => {
  const v = volume(ex || [], e => (e.sets || []).length || 1),
    a = Object.keys(v)
      .sort((a, b) => v[b] - v[a])
      .slice(0, most)
      .join(', ');
  return a ? a[0].toUpperCase() + a.slice(1) : 'Your own mix';
};
const tally = xs => {
  const n = xs.reduce((t, e) => t + e.n, 0);
  return `${xs.length} exercises, ${n} sets`;
};
/* one exercise: its name, and a weight plate for every set, blank until it is logged */
const aim = t => (!t ? '' : /fail/i.test(t) ? 'max' : t);
const move = (e, go = '') => {
  const s = setsOf(e.x),
    p = e.last && setsOf(e.last.e),
    sub = s.length
      ? s.map(show).join(', ')
      : p
        ? 'Last ' + p.map(show).join(', ')
        : e.warm
          ? `${e.warm} warm-up ${e.warm === '1' ? 'set' : 'sets'}`
          : helped(e.name)
            ? 'Assisted'
            : '';
  return `<${go ? 'button' : 'div'} class="move" ${go}><span><b>${esc(nice(e.name))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="discs">${Array.from(
    { length: e.n },
    (_, i) => {
      const r = e.x.sets?.[i]?.r;
      return has(r) ? `<i class="y">${r}</i>` : `<i>${esc(aim(e.sets?.[i]))}</i>`;
    },
  ).join('')}</span></${go ? 'button' : 'div'}>`;
};
const rail = (t, a, skip) =>
  `<section><h2>${t}</h2><div class="rail">${split()
    .filter(([k]) => k !== skip)
    .map(
      ([k, x]) =>
        `<button class="bare" ${a(esc(k))}>${body(lit(trains(x)), facing(trains(x)), '', 'bust')}<b>${esc(x.title)}</b><small>${bare(x) ? 'Exercises to come' : tally(planned(x))}</small></button>`,
    )
    .join('')}</div></section>`;
const stage = ex =>
  `<div class="stage"><div class="peaks"></div>${body(lit(ex), 'both', `Front and back of the body. This trains ${muscles(ex).toLowerCase()}`)}</div>`;
const swap = k => `data-a="pick" data-v="${k}"`;
function vWorkout() {
  const k = keyFor(date),
    w = wk(k),
    l = log(date),
    u = cfg().unit,
    xs = w || l.ex ? list() : [],
    i = at(xs),
    e = xs[i],
    nk = ahead(1)[0],
    sub = fmt(date, { weekday: 'long', month: 'short', day: 'numeric' });
  if (!split().length && !xs.length)
    return (
      top_('Workout', sub) +
      '<p style="padding:18px 4px">No workouts here yet. They show up once your plan is loaded.</p>'
    );
  if (l.done && !reopen[date])
    return `${top_(l.title || w?.title || 'Workout', sub)}${backTo()}${stage(xs)}<div class="ground"><section><p class="big-say">Done${l.rating ? `, rated ${l.rating} of 10` : ''}</p><p class="mute">${esc(l.note) || muscles(xs)}</p></section><div class="moves">${xs.map(e => move(e)).join('')}</div><button class="big" style="margin-top:26px" data-a="reopen">Edit workout</button></div>`;
  if (!xs.length && w)
    return `${top_(w.title, sub)}${backTo()}${stage(trains(w))}<div class="ground"><section><p class="big-say">${muscles(trains(w))}</p><p class="mute">Add each exercise as you get to it. When you finish, they’re saved as your ${esc(w.title)} day.</p></section><button class="go big" style="margin-top:26px" data-a="addex">Add your first exercise</button>${rail('Train something else today', swap, k)}</div>`;
  if (!xs.length) {
    const n = nk?.[1],
      when = nk && (gap(today(), nk[0]) === 1 ? 'tomorrow' : fmt(nk[0], { weekday: 'long' }));
    return `${top_('Rest day', sub)}${backTo()}${n ? stage(trains(n)) : ''}<div class="ground">${
      n
        ? `<section><p class="big-say">${esc(n.title)} ${when}</p><p class="mute">${muscles(trains(n))}</p></section><div class="moves">${planned(
            n,
          )
            .map(e => move(e))
            .join('')}</div>`
        : ''
    }${rail('Train today instead', swap)}</div>`;
  }
  /* opens on the overview, or straight on the next set once you have started */
  over ??= !logged(l) || l.done;
  if (over)
    return `${top_(w?.title || l.title || 'Workout', sub)}${backTo()}${stage(xs)}<div class="ground"><section><p class="big-say">${muscles(xs)}</p><p class="mute">${tally(xs)}${w?.note ? `<br>${esc(w.note)}` : ''}</p></section><div class="moves">${xs.map((e, n) => move(e, `data-a="ex" data-v="${n}"`)).join('')}</div><div class="duo" style="margin-top:26px"><button data-a="addex">Add exercise</button><button data-a="ex" data-v="${xs.length}">Finish</button></div>${w ? `<button class="plain" style="width:100%;margin-top:10px" data-a="skip">${l.skipped ? 'Undo skip' : 'Skip today’s workout'}</button>` : ''}${rail('Swap today’s workout', swap, k)}</div>`;
  if (!e)
    return (
      wtop(xs, i) +
      `<div style="padding-inline:4px"><h1 style="margin-top:22px">How was it?</h1><p class="sub">${xs.reduce((t, e) => t + doneN(e), 0)} of ${xs.reduce((t, e) => t + e.n, 0)} sets logged</p></div><div class="card lift"><h2>Rate the session, 1 to 10</h2><div class="rate" style="margin:0">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="${l.rating === n ? 'on' : ''}" aria-pressed="${l.rating === n}" data-a="rate" data-v="${n}">${n}</button>`).join('')}</div><textarea id="wnote" rows="2" data-f="wnote" aria-label="Workout note" placeholder="Workout note">${esc(l.note)}</textarea><button class="go big" data-a="finish">Finish workout</button></div><button class="plain" style="margin-top:8px;width:100%" data-a="ex" data-v="${xs.length - 1}">Back to exercises</button>`
    );
  const q = date + e.id,
    si = Math.min(pos[q] ?? openSet(e), e.n),
    full = si >= e.n,
    t = e.sets?.[si],
    d = full ? null : seed(e, si),
    was = has(e.x.sets?.[si]?.r),
    un = e.x.unit || u,
    prev = e.last && setsOf(e.last.e),
    beat = prev && (prev[si] || prev[prev.length - 1]);
  return `${wtop(xs, i)}<div data-ex="${esc(e.id)}"><div class="now-ex"><div><p class="sub">Exercise ${i + 1} of ${xs.length}</p><h1>${esc(nice(e.name))}</h1>${e.warm ? `<p class="sub">${esc(e.warm)} warm-up ${e.warm === '1' ? 'set' : 'sets'} first</p>` : ''}${keyOf(e.name) === keyOf(e.plan) ? '' : `<p class="sub">In for ${esc(nice(e.plan))} today${doneN(e) ? '' : '. <button class="undo" data-a="unswap">Undo</button>'}</p>`}</div>${body(lit([e]), facing([e]), `Trains ${muscles([e]).toLowerCase()}`, 'close')}</div>
<div class="discs large" role="group" aria-label="Sets">${Array.from({ length: e.n }, (_, n) => {
    const s = e.x.sets?.[n],
      d = has(s?.r);
    return `<button class="bare" data-a="set" data-v="${n}" ${n === si ? 'aria-current="step"' : ''} aria-label="Set ${n + 1}${d ? ', ' + esc(show(s)) : ''}"><i class="${d ? 'y' : ''}">${d ? s.r : esc(aim(e.sets?.[n])) || n + 1}</i><small>${d ? esc(load(s)) + (has(s.w) && s.w ? ' ' + esc(un) : '') : 'Set ' + (n + 1)}</small></button>`;
  }).join('')}</div>
${
  full
    ? `<div class="card lift"><h2 class="ctr" style="font-size:22px">${e.n > 1 ? `All ${e.n} sets logged` : 'Set logged'}</h2><button class="go big" data-a="ex" data-v="${i + 1}">${i + 1 < xs.length ? 'Next exercise' : 'Finish up'}</button></div>`
    : `<div class="card lift"><div class="row"><h2>Set ${si + 1}${t ? `: ${/\d$/.test(t) ? esc(t.replace('-', ' to ')) + ' reps' : esc(t).toLowerCase()}` : ''}</h2>${beat ? `<p class="beat">Beat ${esc(show(beat).replace('×', ' × '))}</p>` : ''}</div>
${canHelp(e.name) ? `<div class="row help"><span><b>Assisted</b><br><span class="mute sm">${d.help ? 'Type how much the machine takes off' : 'Turn on for the machine or a band'}</span></span><button class="tog" role="switch" aria-label="Assisted" aria-checked="${d.help}" data-a="help"></button></div>` : ''}
${[
  ['w', 'load', un + (canHelp(e.name) ? (d.help ? ' of help' : ' added') : '')],
  ['r', 'reps', 'reps'],
]
  .map(
    ([f, n, lab]) =>
      `<div class="stp"><button data-a="step" data-v="-1" data-k="${f}" aria-label="Less ${n}">−</button><div><input id="d${f}" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" autocomplete="off" data-d="${f}" data-i="${si}" value="${esc(d[f])}" placeholder="${(f === 'r' && parseInt(t)) || 0}"><label for="d${f}">${esc(lab)}</label></div><button data-a="step" data-v="1" data-k="${f}" aria-label="More ${n}">+</button></div>`,
  )
  .join('')}
<button class="go big" data-a="logset">${was ? 'Save set' : 'Log set'}</button>${was ? '<button class="plain" data-a="clearset">Clear this set</button>' : ''}</div>`
}
<div class="trio"><button data-a="ex" data-v="${i - 1}" ${i ? '' : 'disabled'}>Previous</button><button data-a="swap">${swapIcon}Swap</button><button data-a="ex" data-v="${i + 1}">${full ? 'Next' : 'Skip'}</button></div>
<details id="d-${esc(e.id)}" style="margin-top:10px"><summary>${e.note ? 'Form cues and options' : 'Options'}</summary>${e.note ? `<p style="margin-bottom:14px">${esc(e.note)}</p>` : ''}<div class="duo"><button data-a="addset">Add a set</button>${e.x.added && !doneN(e) && !w?.ex?.some(p => p.id === e.id) ? '<button data-a="dropex">Take it out</button>' : ''}</div></details></div>`;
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
    `<td>${na ? '<span class="mute" aria-label="Not planned">–</span>' : `<i class="dot ${ok ? 'y' : ''}" role="img" aria-label="${lab}: ${ok ? 'done' : 'not done'}"></i>`}</td>`;
  const rows = [
    ['Weight', d => [has(day(d).weight)]],
    ['Food', d => [has(day(d).food?.kcal)]],
    ['Water', d => [drunk(d) >= waterGoal()]],
    ['Supps', d => [c.supps.length > 0 && c.supps.every(s => day(d).supps?.[slug(s)])]],
    ['Workout', d => [!!log(d).done, !plan().week[dow(d)] && !log(d).done]],
    ['Cardio', d => [!!day(d).cardio?.done]],
    ['Steps', d => [has(day(d).steps) && (!goalOn(d) || day(d).steps >= goalOn(d))]],
  ];
  const names = [
    ...ids('logs')
      .flatMap(d =>
        Object.values(log(d).ex || {})
          .filter(e => setsOf(e).length)
          .map(e => nice(e.name)),
      )
      /* one line for an exercise, under its latest name, whatever it was called before */
      .reduceRight((m, n) => (m.has(keyOf(n)) ? m : m.set(keyOf(n), n)), new Map())
      .values(),
  ].sort();
  /* opens on the heaviest lift */
  if (!names.includes(exName)) {
    const most = {};
    for (const d of ids('logs'))
      for (const e of Object.values(log(d).ex || {}))
        for (const x of setsOf(e)) most[keyOf(e.name)] = Math.max(most[keyOf(e.name)] || 0, signed(x));
    exName = names.sort((a, b) => most[keyOf(b)] - most[keyOf(a)])[0] || '';
    names.sort();
  }
  const hist = ids('logs')
    .reverse()
    .flatMap(d =>
      Object.values(log(d).ex || {})
        .filter(e => keyOf(e.name) === keyOf(exName) && setsOf(e).length)
        .map(e => [d, e]),
    );
  /* sets done against sets planned, per muscle, for the week on show */
  const goal = volume(
      Object.values(plan().week).flatMap(k => wk(k)?.ex || []),
      e => (e.sets || []).length,
    ),
    done = volume(
      seven.flatMap(d => Object.values(log(d).ex || {})),
      e => setsOf(e).length,
    ),
    groups = [...new Set([...Object.keys(goal), ...Object.keys(done)])]
      .filter(g => goal[g] || done[g])
      .sort((a, b) => (goal[b] || 0) - (goal[a] || 0));
  const share = g => Math.min(1, (done[g] || 0) / (goal[g] || done[g] || 1));
  /* the best set of each of the last sessions, as steps up the hill */
  const best = hist
      .slice(0, 7)
      .reverse()
      .map(([d, e]) => [d, setsOf(e).reduce((a, s) => ((signed(s) - signed(a) || s.r - a.r) > 0 ? s : a))]),
    heavy = best.some(b => signed(b[1])),
    val = s => (heavy ? signed(s) : +s.r),
    top = Math.max(...best.map(b => val(b[1]))),
    low = Math.min(...best.map(b => val(b[1])));
  return `${top_('Progress', out())}
<div class="figs"><div><b>${last ? one(last.w) : '–'}<span>lb</span></b><p>${last ? (last.d === t ? 'Today' : fmt(last.d)) : 'No weigh-in yet'}</p></div><div><b>${now ? now.toFixed(1) : '–'}</b><p>7-day average</p></div><div>${diff === null ? `<b>${last && g ? one(Math.max(0, last.w - g)) : '–'}</b><p>lb to go</p>` : `<b>${(diff > 0.05 ? '+' : diff < -0.05 ? '−' : '') + one(Math.abs(diff))}</b><p>vs last week</p>`}</div></div>
<svg id="chart" role="img" aria-label="Weight over time, listed below"></svg>
<div class="ground"><div class="sw">${[
    [28, '4 weeks'],
    [0, 'Full prep'],
  ]
    .map(([n, s]) => `<button aria-pressed="${range === n}" data-a="range" data-v="${n}">${s}</button>`)
    .join('')}</div>
${
  ws.length
    ? `<p id="tip" class="mute sm ctr" style="min-height:38px;margin-top:16px">${tipText}</p><details id="allw"><summary>All weigh-ins</summary><table>${[
        ...ws,
      ]
        .reverse()
        .map(
          x => `<tr><td>${fmt(x.d, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${x.w} lb</td></tr>`,
        )
        .join('')}</table></details>`
    : ''
}
<section><div class="line"><h2>Week of ${fmt(mon)}</h2><div class="turn"><button data-a="day" data-v="-7" aria-label="Previous week">${chev(0)}</button><button data-a="day" data-v="7" aria-label="Next week" ${add(mon, 7) > t ? 'disabled' : ''}>${chev(1)}</button></div></div><table class="grid"><tr><th></th>${seven.map(d => `<th class="${d === t ? '' : 'mute'}">${fmt(d, { weekday: 'narrow' })}</th>`).join('')}</tr>${rows
    .map(
      ([n, f]) =>
        `<tr><th>${n}</th>${seven
          .map(d => {
            const [r, na] = f(d);
            return cell(r, na, n + ' ' + fmt(d));
          })
          .join('')}</tr>`,
    )
    .join('')}</table></section>
${
  groups.length
    ? `<section><h2>Muscles trained</h2><p class="mute">Each one fills in as you log its sets this week</p>${body(litGroups(Object.fromEntries(groups.map(g => [g, share(g) ? 0.25 + 0.75 * share(g) : 0]))), 'both', 'Body showing the muscles trained this week, listed below', 'heat')}<div class="vol">${groups.map(g => `<div><p><b>${g[0].toUpperCase() + g.slice(1)}</b><span>${done[g] || 0} of ${goal[g] || 0} sets</span></p><div class="tube">${done[g] ? `<i style="width:${Math.max(8, share(g) * 100)}%"></i>` : ''}</div></div>`).join('')}</div></section>`
    : ''
}
<section><h2>Lifts</h2>${
    names.length
      ? `<div class="choose"><select id="exsel" aria-label="Exercise" data-f="exsel">${names.map(n => `<option ${n === exName ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div><div class="climb">${best.map(([d, s]) => `<div><b>${heavy ? load(s) : val(s)}</b><i style="height:${Math.round(34 + (top > low ? (val(s) - low) / (top - low) : 0.5) * 92)}px"></i><small>${fmt(d, { month: 'numeric', day: 'numeric' })}</small></div>`).join('')}</div><p class="mute sm ctr">Best set each session, ${heavy ? esc(hist[0][1].unit || cfg().unit) : 'reps'}${best.some(b => b[1].help) ? '. Minus is help from the machine' : ''}</p><details id="alls" style="margin-top:8px"><summary>All sessions</summary><table>${hist.map(([d, e]) => `<tr><td class="mute">${fmt(d)}</td><td>${setsOf(e).map(show).map(esc).join(', ')} ${setsOf(e).some(x => x.w) ? esc(e.unit || '') : ''}</td></tr>`).join('')}</table></details>`
      : '<p class="mute">Log a workout and your best sets climb from here</p><div class="climb none">' +
        [30, 44, 58, 74, 92, 112].map(h => `<div><i style="height:${h}px"></i></div>`).join('') +
        '</div>'
  }</section></div>`;
}
/* where the calories come from, as three arcs around the plate */
const EAT = [
  ['p', 'protein', 4, 'Chicken, turkey, Greek yogurt, whey'],
  ['c', 'carbs', 4, 'Rice, oats, potatoes, fruit'],
  ['f', 'fat', 9, 'Olive oil, nuts, egg yolks'],
];
const dinner = m => {
  const r = 93,
    c = 2 * Math.PI * r,
    all = EAT.reduce((t, [k, , q]) => t + (m[k] || 0) * q, 0) || 1,
    space = 24;
  let from = space / 2;
  return `<div class="plate" role="img" aria-label="${N(m.kcal)} calories: ${EAT.map(([k, n]) => `${N(m[k])} grams of ${n}`).join(', ')}"><svg viewBox="0 0 236 236" aria-hidden="true">${EAT.map(
    ([k, , q], i) => {
      const len = Math.max(1, (((m[k] || 0) * q) / all) * c - space),
        a = `<g fill="none" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(${((from / c) * 360).toFixed(1)} 118 118)"><circle cx="118" cy="118" r="${r}" stroke="var(--e${i + 1})" stroke-width="16"/><circle cx="118" cy="118" r="${r + 3.5}" stroke="#fff" stroke-opacity=".45" stroke-width="2.5"/></g>`;
      from += len + space;
      return a;
    },
  ).join('')}</svg><span><b>${N(m.kcal)}</b>calories</span></div>`;
};
/* the week as a track down the hill, one ball a day. The rows' heights are fixed so the track can be drawn from them */
const ROW = [106, 68];
function track(days) {
  const t = today();
  let y = 6;
  const P = days.map(({ x }, i) => {
      const h = ROW[x ? 0 : 1],
        p = [38 + (i % 2 ? 13 : -13), y + h / 2];
      y += h;
      return p;
    }),
    end = y + 30,
    path = [[P[0][0] + 20, -20], ...P, [P[6][0] + 14, end]]
      .map((p, i, a) => {
        if (!i) return `M${p}`;
        const q = a[i - 1],
          m = (q[1] + p[1]) / 2;
        return `C${q[0]} ${m} ${p[0]} ${m} ${p}`;
      })
      .join('');
  const ball = (x, y, r, g) =>
    `<ellipse cx="${x + r * 0.35}" cy="${y + r * 0.75}" rx="${r}" ry="${r * 0.55}" fill="oklch(var(--l) / calc(.3 * var(--la)))" filter="url(#soft)"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})"/><ellipse cx="${x - r * 0.32}" cy="${y - r * 0.42}" rx="${r * 0.32}" ry="${r * 0.2}" fill="#fff" opacity=".8" transform="rotate(-32 ${x - r * 0.32} ${y - r * 0.42})"/>`;
  const dye = (id, a, b, c) =>
    `<radialGradient id="${id}" cx=".36" cy=".28" r=".8"><stop stop-color="var(${a})"/><stop offset=".5" stop-color="var(${b})"/><stop offset="1" stop-color="var(${c})"/></radialGradient>`;
  return `<svg class="track" viewBox="0 0 90 ${y}" height="${y}" aria-hidden="true"><defs>${dye('now', '--mark1', '--mark', '--mark2')}${dye('hit', '--ok1', '--ok', '--ok2')}${dye('snow', '--f3', '--bead', '--f1')}<filter id="soft" x="-60%" y="-90%" width="220%" height="280%"><feGaussianBlur stdDeviation="3"/></filter><filter id="dug" filterUnits="userSpaceOnUse" x="-30" y="-60" width="160" height="${end + 90}"><feOffset in="SourceAlpha" dx="2.500" dy="3.500"/><feGaussianBlur stdDeviation="2.500" result="b"/><feFlood flood-color="var(--dug)"/><feComposite in2="SourceAlpha" operator="in"/><feComposite in2="b" operator="out" result="s"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/></feMerge></filter></defs><path d="${path}" transform="translate(1.5 2)" fill="none" stroke="oklch(var(--w) / var(--wa))" stroke-width="27"/><path d="${path}" fill="none" stroke="var(--rut)" stroke-width="26" filter="url(#dug)"/>${days.map(({ d, x }, i) => ball(...P[i], d === t ? 16 : x ? 11 : 7, log(d).done ? 'hit' : d === t ? 'now' : 'snow')).join('')}</svg>`;
}
function vPlan() {
  const p = plan(),
    c = cfg(),
    t = today(),
    mon = add(t, -((D(t).getDay() + 6) % 7)),
    days = WEEK.map((k, i) => ({ k, d: add(mon, i), x: wk(p.week[k]) })),
    f = (food ||= kind(t)),
    m = target(f, t);
  return `${top_('Your week', 'Tap a day to move a workout')}
<div class="week">${track(days)}${days
    .map(
      ({ k, d, x }) =>
        `<button class="bare ${x ? '' : 'off'} ${d === t ? 't' : ''}" style="height:${ROW[x ? 0 : 1]}px" data-a="sheet" data-v="day" data-k="${k}"><span><small>${NAME[k]}${d === t ? ', today' : ''}</small><b>${esc(x?.title || 'Rest')}</b>${x ? `<em>${muscles(trains(x), 3)}</em>` : ''}</span>${x ? body(lit(trains(x)), facing(trains(x)), '', 'mini') : ''}</button>`,
    )
    .join('')}</div>
<div class="ground">${split().length ? rail('Look inside a workout', k => `data-a="sheet" data-v="workout" data-k="${k}"`) : ''}
${
  m
    ? `<section><h2>What to eat each day</h2><p class="mute">Hit the calories and the protein. ${c.macros.train && c.macros.rest ? 'Training days get more carbs.' : ''}</p>
<div class="sw" style="margin-top:18px">${[
        ['train', 'Training day'],
        ['rest', 'Rest day'],
      ]
        .filter(([k]) => c.macros[k])
        .map(([k, n]) => `<button aria-pressed="${f === k}" data-a="food" data-v="${k}">${n}</button>`)
        .join('')}</div>
<div class="table">${dinner(m)}</div>
<div class="eat big3">${EAT.map(([k, n, , say], i) => `<div><i style="--e:var(--e${i + 1})"></i><p><b>${N(m[k])} g</b> ${n}</p><small>${say}</small></div>`).join('')}<div><i class="drop"></i><p><b>${N(waterGoal())} oz</b> water</p><small>${toGo(waterGoal())}, sipped through the day</small></div></div>
${athome(t) ? `<p class="mute" style="margin-top:22px">These are your numbers while you’re home. After ${fmt(c.home.until)} it’s ${N(target(f, add(c.home.until, 1)).kcal)} calories and ${N(target(f, add(c.home.until, 1)).p)} g protein.</p>` : ''}
${mealsOn(t, f).length ? '<button class="big" style="margin-top:24px;height:54px;font-size:17px" data-a="sheet" data-v="meals">See a full day of meals</button>' : ''}</section>`
    : ''
}
${c.coach ? `<section><h2>Your coach</h2><p class="mute">Check in every Monday morning, with photos and videos. ${esc(c.coach)} can read the rest by itself once it’s connected.</p><button class="go big" style="margin-top:18px" data-a="sheet" data-v="coach">Connect or check in</button></section>` : ''}
<p class="mute ctr" style="margin-top:44px">Food targets are in settings. Look inside a workout to change its exercises.</p></div>`;
}

/* ---- weight graph: solid average up to the last weigh-in, dashed path from there to stage weight ---- */
const tipText = 'Dots are weigh-ins, the line is your 7-day average, and the dashes are the path to stage weight.';
/* what the graphs are made of: a lit edge of snow, its face falling into the ground, a glossy ball, soft shadows */
const snow = (T, H) =>
  `<defs><linearGradient id="face" x1="0" x2="0" y1="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(1 ${H})"><stop offset="${(T / H).toFixed(2)}" stop-color="color-mix(in oklab,var(--shade) 40%,var(--bg))"/><stop offset=".97" stop-color="var(--bg)"/></linearGradient><linearGradient id="top" x1="0" x2="1"><stop stop-color="var(--ramp)"/><stop offset="1" stop-color="color-mix(in oklab,var(--ramp) 72%,var(--bg))"/></linearGradient><radialGradient id="ball" cx=".36" cy=".28" r=".8"><stop stop-color="var(--mark1)"/><stop offset=".5" stop-color="var(--mark)"/><stop offset="1" stop-color="var(--mark2)"/></radialGradient><filter id="b3" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="3.500"/></filter><filter id="b9" x="-10%" y="-20%" width="120%" height="160%"><feGaussianBlur stdDeviation="7"/></filter></defs>`;
const marble = (x, y, r) =>
  `<ellipse cx="${x + r * 0.6}" cy="${y + r}" rx="${r * 1.13}" ry="${r * 0.4}" fill="oklch(var(--l) / .38)" filter="url(#b3)"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#ball)"/><ellipse cx="${x - r / 3}" cy="${y - r * 0.47}" rx="${r / 3}" ry="${r * 0.21}" fill="#fff" opacity=".85" transform="rotate(-32 ${x - r / 3} ${y - r * 0.47})"/>`;
/* Today's graph is a snowy ramp: the average so far, then the plan down to stage weight on show day */
function scene(svg) {
  const W = svg.clientWidth,
    H = svg.clientHeight;
  if (!W) return;
  const all = weights().filter(x => x.d <= date),
    c = cfg(),
    g = c.goalWeight,
    last = all[all.length - 1],
    x0 = 46,
    x9 = W - 58,
    T = 74,
    B = H - 86;
  const aim = !last || (g && c.show && c.show > last.d),
    d0 = last ? all[0].d : date,
    d9 = aim && c.show > d0 ? c.show : add(d0, Math.max(28, last ? gap(d0, last.d) : 0)),
    x = d => x0 + (gap(d0, d) / gap(d0, d9)) * (x9 - x0);
  const pts = last ? all.map(p => [x(p.d), avg(p.d)]) : [[x0, (g || 0) + 10]];
  if (aim) pts.push([x9, last ? g : g || 0]);
  let hi = Math.max(...pts.map(p => p[1])),
    lo = Math.min(...pts.map(p => p[1]));
  if (hi - lo < 4) lo = hi - 4;
  const y = v => T + ((hi - v) / (hi - lo)) * (B - T),
    P = pts.map(([a, v]) => [a, y(v)]),
    n = P.length - (aim ? 2 : 1),
    [bx, by] = P[n],
    [ex, ey] = P[P.length - 1];
  /* the ramp: a lit top about 26 px deep, then its face falling away to the ground */
  const R = P.filter((p, i) => !i || i >= n || (i % 7 === 0 && bx - p[0] > 14)),
    ed = (o, a = 0, b = 0) =>
      `M-20 ${(P[0][1] - 9 + o + a).toFixed(1)}C${x0 * 0.4} ${(P[0][1] - 8 + o + a).toFixed(1)} ${x0 * 0.6} ${(P[0][1] - 4 + o).toFixed(1)} ${P[0][0]} ${(P[0][1] + o).toFixed(1)}${R.slice(
        1,
      )
        .map((p, i) => {
          /* through every point with matching slopes, so the snow has no corners */
          const [q, r, t] = [R[i - 1] || R[i], R[i], R[i + 2] || p],
            k = (p[0] - r[0]) / 3,
            m = (u, w) => (w[1] - u[1]) / (w[0] - u[0] || 1);
          return `C${(r[0] + k).toFixed(1)} ${(r[1] + o + k * m(q, p)).toFixed(1)} ${(p[0] - k).toFixed(1)} ${(p[1] + o - k * m(r, t)).toFixed(1)} ${p[0].toFixed(1)} ${(p[1] + o).toFixed(1)}`;
        })
        .join(
          '',
        )}C${W - 30} ${(ey + 9 + o).toFixed(1)} ${W - 14} ${(ey + 11 + o + b).toFixed(1)} ${W + 20} ${(ey + 12 + o + b).toFixed(1)}`;
  const ball = last ? marble(bx, by - 10, 15) : '';
  const tx = (X, Y, t, k, s = 13, wt = 600, f = 'mute') =>
    `<text x="${X}" y="${Y}" text-anchor="${k}" font-size="${s}" font-weight="${wt}" fill="var(--${f})">${t}</text>`;
  svg.innerHTML = `${snow(T, H)}
<path d="${ed(-13, 0, 0)}V${H + 2}H-20Z" fill="url(#top)"/>
<path d="${ed(15, 5, 3)}V${H + 2}H-20Z" fill="url(#face)"/>
<path d="${ed(24, 5, 3)}" fill="none" stroke="oklch(var(--l) / calc(.1 * var(--la)))" stroke-width="16" filter="url(#b9)"/>
${
  n > 0
    ? `<path d="M${P.slice(0, n + 1)
        .map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1))
        .join(
          'L',
        )}" fill="none" stroke="var(--mark)" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>`
    : ''
}
${aim ? `<path d="M${bx} ${by}L${ex} ${ey}" stroke="var(--mark)" stroke-opacity=".75" stroke-width="4" stroke-dasharray=".1 10" stroke-linecap="round"/><ellipse cx="${ex + 13}" cy="${ey + 3}" rx="16" ry="3.500" fill="oklch(var(--l) / .3)" filter="url(#b3)"/>${flag(ex, ey, 52)}` : ''}${ball}
${aim && g ? tx(W - 22, ey + 44, one(g) + ' lb', 'end', 16, 800, 'ink') + tx(W - 22, ey + 62, fmt(c.show), 'end') : ''}${last && bx < W - 150 ? tx(Math.max(bx, 24), by + 44, last.d === today() ? 'Today' : fmt(last.d), bx < 60 ? 'start' : 'middle') : ''}`;
}
/* the ground under a line of points */
const hill = (P, H) => {
  const d = o => `M${P.map(([x, y]) => `${x.toFixed(1)} ${(y + o).toFixed(1)}`).join('L')}`,
    end = `V${H + 2}H${P[0][0]}Z`;
  return `<path d="${d(-4)}${end}" fill="url(#top)"/><path d="${d(15)}${end}" fill="url(#face)"/><path d="${d(24)}" fill="none" stroke="oklch(var(--l) / calc(.1 * var(--la)))" stroke-width="16" filter="url(#b9)"/>`;
};
function draw() {
  if ($('#hero')) return scene($('#hero'));
  const svg = $('#chart');
  if (!svg) return;
  const W = svg.clientWidth,
    H = svg.clientHeight;
  if (!W) return;
  const as = today(),
    all = weights().filter(x => x.d <= as),
    c = cfg(),
    g = c.goalWeight,
    B = range ? 30 : 60,
    T = 26;
  if (!all.length) {
    const a = T + 10,
      b = H - B - 24;
    svg.innerHTML = `${snow(a, H)}${hill(
      [
        [-4, a],
        [W + 4, b],
      ],
      H,
    )}<path d="M0 ${a}L${W} ${b}" stroke="var(--mark)" stroke-width="4" stroke-dasharray=".1 10" stroke-linecap="round" fill="none"/><text x="20" y="${H - 11}" font-size="14" font-weight="600" fill="var(--mute)">Your first weigh-in starts the graph</text>`;
    return;
  }
  const last = all[all.length - 1],
    a1 = avg(last.d),
    full = !range,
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
  const top = P.map(p => p.split(' ').map(Number)),
    ridge = [[-4, top[0][1]], ...top, ...(end ? [[xe, ye]] : [])];
  ridge.push([W + 4, ridge[ridge.length - 1][1] + (end && xe < W - 1 ? 7 : 0)]);
  let s = snow(Math.min(...ridge.map(p => p[1])), H);
  const st = [0.5, 1, 2, 5, 10, 20].find(q => (hi - lo) / q <= 5) || 50,
    marks = [];
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) if (!full || !end || y(v) < ye - 56) marks.push(v);
  s += marks.map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--sub)" opacity=".16"/>`).join('');
  s += hill(ridge, H);
  s += marks
    .map(
      v =>
        `<text x="${W - 18}" y="${y(v) - 5}" text-anchor="end" font-size="13" font-weight="600" fill="var(--sub)">${+v.toFixed(1)}</text>`,
    )
    .join('');
  if (end)
    s += `<path d="M${x1} ${y1}L${xe} ${ye}" stroke="var(--mark)" stroke-opacity=".8" stroke-width="4" stroke-dasharray=".1 10" stroke-linecap="round" fill="none"/>`;
  if (P.length > 1)
    s += `<path d="M${P.join('L')}" fill="none" stroke="var(--mark)" stroke-width="4.500" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += pts
    .map(p => `<circle cx="${x(p.d)}" cy="${y(p.w)}" r="${pts.length > 45 ? 2 : 3}" fill="var(--sub)" opacity=".7"/>`)
    .join('');
  if (full && end)
    s += `${flag(xe - 6, ye, 46)}<text x="${xe - 20}" y="${ye + 34}" text-anchor="end" font-size="15" font-weight="800" fill="var(--ink)">${esc(one(g))} lb on show day</text>`;
  s += marble(x1, y1 - 9, 13);
  const lab = (X, t, k, f) =>
      `<text x="${X}" y="${H - 11}" text-anchor="${k}" font-size="14" font-weight="600" fill="var(--${f})">${t}</text>`,
    cx = Math.min(Math.max(x1, 40), W - 40),
    td = last.d === today() ? 'Today' : fmt(last.d);
  s += lab(cx, td, 'middle', 'ink');
  if (cx > 120) s += lab(20, fmt(from < all[0].d ? all[0].d : from), 'start', 'mute');
  if (cx < W - 110) s += lab(W - 18, fmt(to), 'end', 'mute');
  s += `<line id="hair" y1="0" y2="${base}" stroke="var(--ink)" opacity=".5" visibility="hidden"/>`;
  svg.innerHTML = s;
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
    closeLens();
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
  app.innerHTML = {
    today: vToday,
    workout: vWorkout,
    progress: vProgress,
    plan: vPlan,
    setup: vSetup,
    why: vWhy,
    board: vBoard,
    shots: vShots,
  }[tab]();
  for (const i of open) {
    const e = document.getElementById(i);
    if (e) e.open = true;
  }
  $('#pin').innerHTML =
    tab === 'today'
      ? cta()
      : tab === 'workout'
        ? startBar()
        : tab === 'why'
          ? '<div class="duo"><button class="big" data-a="hit">Hit me again</button><button class="go big" data-a="tab" data-v="today">Back on plan</button></div>'
          : tab === 'shots' && !day(today()).shot
            ? `<button class="go cta" data-a="snap" data-v="${today()}"><span><b>Today’s photo</b><small>Same spot, same light</small></span><span>${icon('camera')}</span></button>`
            : '';
  $('#dock').classList.toggle('solo', tab === 'why');
  shell.classList.toggle('flat', !app.querySelector('.scene,.stage,#chart'));
  app.className = app.querySelector('.ground') ? 'p' : '';
  app.scrollTop = y;
  const l = from !== null && $('#level');
  from = null;
  if (l) {
    l.getBoundingClientRect(); // starts the pour from the old level
    l.style.transform = `translateY(${l.dataset.y}px)`;
    l.closest('svg').classList.add('pour');
  }
  for (const t of TABS) {
    const b = $('#t-' + t);
    if (b) t === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  }
  draw();
  drawFigures(app);
}
/* the mountains sink a little slower than the page, so they sit far away */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
app.addEventListener(
  'scroll',
  () => {
    const p = (tab === 'today' || tab === 'workout') && !calm.matches && app.scrollTop < 700 && $('.peaks');
    if (p) p.style.setProperty('--s', Math.max(0, app.scrollTop * 0.22).toFixed(1));
  },
  { passive: true },
);
let begun = false;
const go = t => {
  tab = TABS.includes(t) ? t : 'today';
  if (tab === 'why') hit = Math.floor(Math.random() * 997);
  if (tab === 'board') {
    when = today();
    span = 'day';
    loadScores();
  }
  over = begun ? false : null;
  begun = false;
  food = '';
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
shell.addEventListener('input', ev => {
  const t = ev.target,
    f = t.dataset.f;
  let v;
  const bad = b => {
    b ? t.setAttribute('aria-invalid', 'true') : t.removeAttribute('aria-invalid');
    return b;
  };
  const put = p => save('days/' + date, { date, ...p });
  if (t.dataset.m) {
    const k = t.dataset.m;
    v = k === 'name' ? t.value : num(t.value, 1);
    if (k === 'name' || !bad(Number.isNaN(v) || v > (k === 'kcal' ? 15000 : 2000))) {
      meal[k] = v;
      if (k !== 'name') {
        meal.by = null;
        $('#m-kcal').placeholder = worked(meal) || 0;
        for (const b of document.querySelectorAll('.half button')) b.setAttribute('aria-pressed', 'false');
      }
      holdDraft();
    }
  } else if (f === 'find') {
    wanted = t.value;
    $('.shelves').hidden = !!wanted.trim();
    $('#found').innerHTML = onShelf();
  } else if (f === 'hunt') {
    lib.hunt = t.value;
    $('#places').hidden = !!lib.hunt.trim();
    $('#rack').innerHTML = onRack();
    drawFigures($('#rack'));
  } else if (f === 'aim') {
    const v = t.value.trim().slice(0, 12),
      say = /^(max|fail.*|to fail.*)$/i.test(v) ? 'To failure' : v.replace(/\s*(–|—|to|-)\s*/g, '-');
    setParts(arg, ex =>
      ex.map(e => (e.id === part ? { ...e, sets: e.sets.map((r, j) => (j === +t.dataset.i ? say : r)) } : e)),
    );
  } else if (f === 'weigh') {
    v = num(t.value);
    if (!bad(Number.isNaN(v) || v > MOST[meal.w.u])) {
      meal.w.n = v;
      onScale();
      for (const [k, , u] of FOOD) $('#w-' + k).textContent = N(meal[k] || 0) + (k === 'kcal' ? '' : u);
      $('#w-net').textContent = net(meal.w);
    }
  } else if (f === 'weight') {
    v = num(t.value);
    if (!bad(v !== null && !(v >= 80 && v <= 500))) put({ weight: v });
  } else if (f === 'steps') {
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > 150000)) {
      save('days/' + hike.day, { date: hike.day, steps: v });
      hike.put = true;
      $(`.step-days [data-v="${hike.day}"] small`).textContent = stepsOn(hike.day);
    }
  } else if (f === 'water') {
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > 400)) {
      from ??= level();
      put({ water: v });
      delete sips[date];
    }
  } else if (['cmin', 'cinc', 'cmph'].includes(f)) {
    v = num(t.value, f === 'cmin');
    const [k, most] = { cmin: ['min', 600], cinc: ['incline', 40], cmph: ['mph', 15] }[f];
    if (!bad(Number.isNaN(v) || v > most) && cdraft) {
      cdraft[k] = v;
      if ($('#cal')) {
        const n = burn(cdraft, weighed(date));
        $('#cal').textContent = n ? about(n) : '–';
        $('#cal-say').textContent = calSay(n);
        $('#tilt').style.transform = `rotate(${tilt(cdraft)}deg)`;
        $('#belt-run').style.animationDuration = pace(cdraft) + 's';
      }
    }
  } else if (f === 'note') put({ note: t.value });
  else if (f === 'about') save('settings/app', { about: t.value });
  else if (f === 'reply') {
    answer = t.value.trim() ? read(t.value, nowPlan()) : null;
    $('#says').innerHTML = says();
  } else if (f === 'goals' || f === 'lines')
    save('plan/why', {
      [f]: t.value
        .split('\n')
        .map(x => x.trim())
        .filter(Boolean),
    });
  else if (f === 'wnote') save('logs/' + date, { date, workout: keyFor(date), note: t.value });
  else if (t.dataset.food) {
    const q = t.dataset.food;
    v = num(t.value, 1);
    if (!bad(Number.isNaN(v) || v > (q === 'kcal' ? 15000 : 2000))) {
      /* cleared, the total falls back to the meals */
      v ??= added(date)[q];
      put({ food: { [q]: v } });
      const u = t.dataset.un,
        g = +t.dataset.goal;
      $('#l-' + q).textContent = against(v, g, u);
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
  if (t.dataset.f === 'shot') {
    const file = t.files[0],
      m = meal;
    if (!file) return;
    /* the meal can't be logged without the photo it was just given */
    const box = t.closest('.shot'),
      done = $('#sheet .go');
    box.classList.add('busy');
    done.disabled = true;
    addPhoto(file).then(
      img => {
        const old = m.img;
        m.img = img;
        if (meal === m) {
          tidy(old);
          holdDraft();
          drawSheet();
        } else if (!showsPhoto(img)) dropPhoto(img);
      },
      () => {
        box.classList.remove('busy');
        done.disabled = false;
        say('That photo didn’t work. Try another one.');
        setTimeout(() => say(''), 3000);
      },
    );
    t.value = '';
    return;
  }
  if (t.id === 'when') {
    if (t.value && t.value <= today()) date = t.value;
    t.blur();
    render(true);
    return;
  }
  if (t.dataset.f === 'exsel') {
    exName = t.value;
    render(true);
  } else if (c) {
    let v = t.value;
    const most = {
      goalWeight: 500,
      stepGoal: 150000,
      waterGoal: 400,
      perWeek: 14,
      kcal: 15000,
      p: 2000,
      c: 2000,
      f: 2000,
    }[c.split('.').pop()];
    if (most) {
      v = num(v, c !== 'goalWeight');
      if (Number.isNaN(v) || v > most) {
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
    if (c === 'cardio.perWeek') save('settings/app', { cardio: { days: null } });
    save('settings/app', c === 'stepGoal' ? stepPatch(v) : c.split('.').reduceRight((x, k) => ({ [k]: x }), v));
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
  if (a === 'seen') {
    save(L, { seen: true });
    if (v) location.hash = v;
    else render();
    return;
  }
  if (a === 'begin') {
    over = false;
    delete cur[date];
    if (tab === 'workout') {
      render(true);
      app.scrollTop = 0;
    } else {
      begun = true;
      location.hash = 'workout';
    }
    return;
  }
  if (a === 'move') {
    if ((plan().week[arg] || '') !== v) save('plan/current', { week: { [arg]: v } });
    closeSheet();
    return;
  }
  if (a === 'poke') {
    /* tap a head and it pulls its next face, then goes back to how it's really doing */
    const old = b.querySelector('.face'),
      l = people()[v]?.face,
      m = MOOD_NAMES[(MOOD_NAMES.indexOf(old.dataset.mood) + 1) % MOOD_NAMES.length],
      hat = b.querySelector('span');
    old.outerHTML = face(l, m, 'fb' + v);
    if (hat) hat.style.top = crownAt(l, m) + '%';
    clearTimeout(poked);
    poked = setTimeout(() => tab === 'board' && render(), 3500);
    return;
  }
  if (a === 'span' || a === 'when') {
    if (a === 'when') when = v;
    span = a === 'span' ? v : 'day';
    render(true);
    if (a === 'when') app.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    return;
  }
  if (a === 'week') {
    when = add(when, 7 * v);
    if (when > today()) when = today();
    span = 'week';
    render(true);
    return;
  }
  if (a === 'food') {
    food = v;
    render(true);
    return;
  }
  if (a === 'pane') {
    if ((pane === 'new' && !started(meal)) || foodOf(meal)) letGo();
    pane = v;
    sorting = false;
    wanted = '';
    if (v === 'new') meal ??= heldDraft() || blank();
    drawSheet();
    return;
  }
  if (a === 'shelf') {
    shelf = v;
    $('#found').innerHTML = onShelf();
    for (const x of document.querySelectorAll('.shelves button')) {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b);
    }
    return;
  }
  if (a === 'take') {
    if (meal) letGo();
    meal = weighing(foodOf({ w: { id: v } }));
    drawSheet();
    $('#w-n').focus();
    return;
  }
  if (a === 'swap') {
    const e = list()[cur[date]];
    openLib({ mode: 'swap', k: keyFor(date), id: e.id, name: e.name });
    return;
  }
  if (a === 'addex') {
    openLib({ mode: 'add', k: keyFor(date) });
    return;
  }
  if (a === 'addto' || a === 'swapin') {
    openLib(
      a === 'addto'
        ? { mode: 'add', k: arg, plan: true }
        : { mode: 'swap', k: arg, id: part, name: partOf().name, plan: true },
    );
    return;
  }
  if (a === 'place' || a === 'kit') {
    lib[a] = a === 'kit' && lib.kit === v ? '' : v;
    const y = b.parentElement.scrollLeft;
    drawSheet();
    $(a === 'kit' ? '.kits' : '#places').scrollLeft = y;
    return;
  }
  if (a === 'choose') {
    const name = cap(lib.hunt.trim());
    lib.pick = lib.all.find(x => x.id === v) || { id: keyOf(name), name, base: name };
    drawSheet();
    return;
  }
  if (a === 'carry') {
    lib.carry = !!v;
    drawSheet();
    return;
  }
  if (a === 'rack') {
    lib.pick = null;
    drawSheet();
    return;
  }
  if (a === 'put') {
    put(v === 'always');
    const back = lib.plan && lib.k;
    lib = null;
    if (back) {
      sheet = part && partOf() ? 'part' : 'workout';
      drawSheet();
      return;
    }
    over = false;
    closeSheet();
    app.scrollTop = 0;
    return;
  }
  if (a === 'part' || a === 'whole') {
    part = a === 'part' ? v : '';
    sure = false;
    sheet = a === 'part' ? 'part' : 'workout';
    drawSheet();
    return;
  }
  if (a === 'fewer' || a === 'more') {
    setParts(arg, ex =>
      ex.map(e =>
        e.id === part ? { ...e, sets: a === 'more' ? [...e.sets, e.sets[e.sets.length - 1]] : e.sets.slice(0, -1) } : e,
      ),
    );
    drawSheet();
    return;
  }
  if (a === 'shift') {
    setParts(arg, ex => {
      const i = ex.findIndex(e => e.id === part),
        out = [...ex];
      [out[i], out[i + +v]] = [out[i + +v], out[i]];
      return out;
    });
    drawSheet();
    return;
  }
  if (a === 'dropit') {
    if (sure) {
      const id = part;
      part = '';
      sheet = 'workout';
      setParts(arg, ex => ex.filter(e => e.id !== id));
    }
    sure = !sure;
    drawSheet();
    return;
  }
  if (a === 'shelves') {
    letGo();
    drawSheet();
    return;
  }
  if (a === 'named') {
    if (meal) letGo();
    meal = { ...blank(), name: cap(wanted.trim()) };
    pane = 'new';
    holdDraft();
    drawSheet();
    return;
  }
  if (a === 'unit' || a === 'side') {
    if (a === 'unit') meal.w.u = v;
    else meal.w.whole = v === '1';
    if (meal.w.n > MOST[meal.w.u]) meal.w.n = null;
    learn(meal.w);
    onScale();
    drawSheet();
    if (!meal.w.n) $('#w-n').focus();
    return;
  }
  if (a === 'mkind') {
    meal.t = v;
    holdDraft();
    drawSheet();
    return;
  }
  if (a === 'keep') {
    meal.keep = !meal.keep;
    holdDraft();
    drawSheet();
    return;
  }
  if (a === 'unshoot') {
    const old = meal.img;
    meal.img = null;
    if (meal.as === 'new') tidy(old);
    holdDraft();
    drawSheet();
    return;
  }
  if (a === 'amount') {
    meal.by = +v;
    for (const k of MACROS) if (has(meal.was[k])) meal[k] = Math.round(meal.was[k] * v);
    drawSheet();
    return;
  }
  if (a === 'sorting') {
    sorting = !sorting;
    drawSheet();
    return;
  }
  if (a === 'meal' || a === 'fix') {
    const x =
      a === 'fix' ? saved().find(m => m.id === v) : v === 'loose' ? loose(date) : meals(date).find(m => m.id === v);
    if (!x) return;
    if (v === 'loose' && under(x)) {
      pane = 'total';
      sheet = 'eat';
      drawSheet();
      return;
    }
    meal = { ...x, as: a === 'fix' ? 'saved' : v === 'loose' ? 'loose' : 'meal' };
    if (x.w) meal.w = { ...x.w };
    if (v === 'loose') meal.t = guess(date, date === today() && new Date());
    if (a === 'meal' && v !== 'loose') Object.assign(meal, { was: { ...x }, by: 1 });
    sheet = 'meal';
    drawSheet(true);
    return;
  }
  if (a === 'again') {
    const { id, used, ...x } = saved().find(m => m.id === v),
      now = Date.now(),
      had = meals(date).some(m => m.t === x.t);
    keepMeal(id, { used: now });
    /* a second one of the same kind is probably for another time of day, but not a snack or one more part of a meal */
    logMeal({ ...x, t: had && x.t !== 'snack' && !x.w ? guess(date, date === today() && new Date()) : x.t, from: id });
    toFood();
    return;
  }
  if (a === 'planned') {
    const x = mealsOn(date, kind(date))[v],
      name = x.name.split(',')[0],
      t = Object.keys(KINDS).find(k => KINDS[k] === name) || 'snack';
    logMeal({ t, name: KINDS[t] === name ? null : name, kcal: worked(x), p: x.p, c: x.c, f: x.f });
    toFood();
    return;
  }
  if (a === 'eaten') {
    const m = meal,
      x = plain(m);
    const wrong = $('#sheet :is([data-m],#w-n)[aria-invalid]') || (foodOf(m) && !m.w.n && $('#w-n'));
    if (wrong) {
      wrong.setAttribute('aria-invalid', 'true');
      wrong.focus();
      return;
    }
    if (!has(x.kcal)) {
      $('#m-kcal').setAttribute('aria-invalid', 'true');
      $('#m-kcal').focus();
      return;
    }
    const old = m.as === 'saved' ? saved().find(y => y.id === m.id)?.img : meals(date).find(y => y.id === m.id)?.img;
    if (m.as === 'saved') keepMeal(m.id, x);
    else {
      const now = Date.now(),
        id = (fresh = m.as === 'meal' ? m.id : newId());
      let from = m.from || null;
      if (m.keep) {
        from = newId();
        keepMeal(from, { ...x, used: now });
      }
      setMeals(date, { [id]: { ...x, from, at: m.at || now } }, m.as === 'loose' ? null : undefined);
    }
    if (foodOf(m)) {
      learn(m.w);
      if (m.as === 'new') before = { date, t: m.t, at: Date.now() };
    } else if (m.as === 'new') before = null;
    letGo();
    tidy(old);
    if (m.as === 'saved') {
      sheet = 'eat';
      drawSheet();
    } else toFood();
    return;
  }
  if (a === 'uneat') {
    const { as, id } = meal,
      old = (as === 'saved' ? saved() : meals(date)).find(y => y.id === id)?.img;
    if (as === 'saved') keepMeal(id, null);
    else if (as === 'loose') setMeals(date, {}, null);
    else setMeals(date, { [id]: null });
    letGo();
    tidy(old);
    if (as === 'saved') {
      sorting = saved().length > 0;
      sheet = 'eat';
      drawSheet();
    } else toFood();
    return;
  }
  if (a === 'sheet') {
    cdraft = null;
    if (v === 'eat') {
      meal = heldDraft();
      sorting = false;
      wanted = '';
      shelf = lately().length > 3 ? 'lately' : 'fruit';
      /* adding one food after another stays in the library */
      pane = meal
        ? foodOf(meal)
          ? 'foods'
          : 'new'
        : before?.date === date
          ? 'foods'
          : saved().length
            ? 'saved'
            : 'new';
      meal ??= pane === 'new' ? blank() : null;
    }
    sheet = v;
    arg = b.dataset.k || '';
    if (v === 'steps') hike = hikeOn(arg || date);
    if (v === 'coach') {
      link = null;
      askLink('look');
    }
    drawSheet(true);
    return;
  }
  if (a === 'close') {
    const i = v && $('#weight,#steps,#water');
    if (i && !i.value.trim() && !hike?.put) {
      i.focus();
      return;
    }
    closeSheet();
    return;
  }
  if (a === 'stepday') {
    /* changed in place, and back to typing right away, so the keyboard stays up */
    hike.day = v;
    for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b);
    const i = $('#steps');
    i.value = day(v).steps ?? '';
    i.removeAttribute('aria-invalid');
    $('#step-goal').textContent = N(goalOn(v) || 0);
    i.focus({ preventScroll: true });
    i.select();
    return;
  }
  if (a === 'ctype') {
    const type = cdraft.type === v ? '' : v,
      s = day(date).cardio || {};
    cdraft = { ...startCardio(s.type === type ? s : {}, type), min: cdraft.min };
    drawSheet();
    return;
  }
  if (a === 'nudge') {
    const n = $('#' + b.dataset.k),
      k = b.dataset.k,
      by = { weight: 0.1, cmph: 0.1, cinc: 0.5, water: CUP }[k] || 5,
      cur = num(n.value),
      x = has(cur) && !Number.isNaN(cur) ? cur : num(n.placeholder) || (k === 'weight' ? 150 : 0);
    n.value = Math.max(0, +(x + v * by).toFixed(1));
    n.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (a === 'cardio') {
    save('days/' + date, { date, cardio: { done: true, mph: null, incline: null, ...cardioDone() } });
    closeSheet();
    return;
  }
  if (a === 'link') {
    /* ending a link that works means setting the coach up again, so that takes a second tap */
    if (link.on && v !== 'look' && !b.dataset.sure) {
      b.dataset.sure = 1;
      b.textContent = 'Tap again';
      return;
    }
    b.disabled = true;
    askLink(v);
    return;
  }
  if (a === 'copylink') {
    navigator.clipboard.writeText(linkUrl()).then(
      () => (b.textContent = 'Copied'),
      () => $('#url').select(),
    );
    return;
  }
  if (a === 'copy') {
    const t = checkIn(),
      shown = $('#out');
    navigator.clipboard.writeText(t).then(
      () => (b.textContent = 'Copied'),
      () => {
        /* no clipboard here: show it, selected, to copy by hand */
        shown.hidden = false;
        shown.value = t;
        shown.focus();
        shown.select();
        b.textContent = 'Now copy the text below';
      },
    );
    return;
  }
  if (a === 'load') {
    loadAnswer();
    closeSheet();
    render(true);
    app.scrollTop = 0;
    say('Your plan is updated');
    setTimeout(() => say(''), 2500);
    return;
  }
  if (a === 'nocardio') {
    save('days/' + date, { date, cardio: { done: false, min: null, type: null, mph: null, incline: null } });
    closeSheet();
    return;
  }
  if (a === 'cday') {
    const on = cardioDays(),
      days = WEEK.filter(k => (k === v ? !on.includes(k) : on.includes(k)));
    save('settings/app', { cardio: days.length ? { days, perWeek: days.length } : { days: null } });
    render(true);
    return;
  }
  if (a === 'theme') {
    setLook({ name: v });
    return;
  }
  if (a === 'snow') {
    setLook({ snow: !look().snow });
    return;
  }
  if (a === 'snap') {
    closeSheet();
    takeShot(v === 'camera' ? date : v);
    return;
  }
  if (a === 'look') {
    const c = cfg();
    openViewer({
      at: v,
      days: shotDays().map(d => ({
        day: d,
        id: day(d).shot,
        name: fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }),
        more: [
          has(day(d).weight) && one(day(d).weight) + ' lb',
          c.show && c.show >= d && (c.show === d ? 'Show day' : `${gap(d, c.show)} days out`),
        ]
          .filter(Boolean)
          .join(', '),
      })),
      retake: takeShot,
      remove(x) {
        save('days/' + x.day, { date: x.day, shot: null });
        dropShot(x.id);
        render(true);
      },
    });
    return;
  }
  if (a === 'feel') {
    save('days/' + date, { date, feel: day(date).feel === +v ? null : +v });
    render(true);
    return;
  }
  if (a === 'hit') {
    hit++;
    render(true);
    return;
  }
  if (a === 'signout') {
    b.disabled = true;
    Promise.all([sendPhotos(), sendShots()])
      .then(([a, b]) => (a || b ? 'A photo isn’t saved yet. Connect to the internet, then try again.' : signOut()))
      .then(why => {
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
  else if (a === 'drink' || a === 'undrink') {
    const n = a === 'drink' ? +v : -(sips[date] || []).pop();
    if (!n || drunk(date) + n > 400) return;
    if (n > 0) (sips[date] ??= []).push(n);
    from = level();
    save('days/' + date, { date, water: Math.max(0, drunk(date) + n) || null });
  } else if (a === 'supp') save('days/' + date, { date, supps: { [v]: !day(date).supps?.[v] } });
  else if (a === 'skip') save(L, { ...base(), skipped: !log(date).skipped });
  else if (a === 'pick') {
    over = true;
    pick[date] = v;
    delete cur[date];
    if (Object.keys(log(date)).length) {
      save(L, { workout: v, title: wk(v).title });
    }
    render(true);
    app.scrollTop = 0;
    return;
  } else if (a === 'over') {
    over = true;
    render(true);
    app.scrollTop = 0;
    return;
  } else if (a === 'ex') {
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
  } else if (a === 'help') {
    const e = list()[cur[date]],
      i = +$('#dr').dataset.i,
      d = seed(e, i);
    d.help = !d.help;
    d.w = before_(e, i, d.help).w;
  } else if (a === 'unswap' || a === 'dropex') {
    const e = list()[cur[date]];
    save(L, { ...base(), ex: { [e.id]: a === 'unswap' ? { name: e.plan } : { added: false } } });
    for (const x in draft) if (x.startsWith(date + e.id)) delete draft[x];
    delete pos[date + e.id];
    if (a === 'dropex') cur[date] = Math.min(cur[date], list().length);
  } else if (a === 'logset' || a === 'clearset') {
    const e = list()[cur[date]],
      i = +$('#dr').dataset.i,
      w = num($('#dw').value),
      n = num($('#dr').value, 1);
    if (a === 'clearset') {
      setPatch(e.id, i, { w: null, r: null, ...(e.x.sets?.[i]?.help ? { help: null } : {}) });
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
      const { help } = seed(e, i);
      setPatch(e.id, i, { w, r: n, ...(help || e.x.sets?.[i]?.help ? { help: help || null } : {}) });
      delete draft[date + e.id + i];
    }
    delete pos[date + e.id];
  } else if (a === 'addset') {
    const id = b.closest('[data-ex]').dataset.ex,
      e = list().find(x => x.id === id);
    save(L, { ...base(), ex: { [id]: { name: e.name, count: e.n + 1 } } });
    delete pos[date + id];
  } else if (a === 'rate') save(L, { ...base(), rating: +v });
  else if (a === 'reopen') {
    reopen[date] = true;
    over = true;
  } else if (a === 'finish') {
    const k = keyFor(date);
    if (bare(wk(k))) {
      const ex = list()
        .filter(e => setsOf(e.x).length)
        .map(e => ({
          id: e.id,
          name: e.name,
          sets: setsOf(e.x).map(s => String(s.r)),
          warm: '',
          note: '',
        }));
      if (ex.length) save('plan/current', { workouts: { [k]: { ex } } });
    }
    save(L, { ...base(), done: true, skipped: false });
    delete reopen[date];
    delete cur[date];
    over = false;
    location.hash = 'today';
    return;
  } else if (a === 'range') range = +v;
  render(true);
});
/* iPhone: a second quick tap on plain text or a gap would zoom the page. Taps on controls are left alone. */
let tapped = 0;
document.addEventListener(
  'touchend',
  e => {
    if (
      e.timeStamp - tapped < 400 &&
      e.cancelable &&
      !e.target.closest('button,a,input,select,textarea,label,summary,[data-a]')
    )
      e.preventDefault();
    tapped = e.timeStamp;
  },
  { passive: false },
);
document.addEventListener('gesturestart', e => e.preventDefault());
$('#sheet').addEventListener('pointerdown', e => {
  if (e.target.id === 'sheet') closeSheet();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !closeLens()) closeSheet();
});
addEventListener('hashchange', () => {
  closeLens();
  go(location.hash.slice(1));
});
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

/* On a phone, keep an open sheet's content above the keyboard. The sheet always covers the whole screen and only
   gets room at the bottom, because iPhones don't always say when the keyboard has closed. */
const view = window.visualViewport;
const keys = () => {
  const e = document.activeElement;
  return (
    $('#sheet').contains(e) && e.matches('textarea,input:not([type=checkbox],[type=radio],[type=file],[type=range])')
  );
};
function fit(show) {
  if (!view) return;
  const up = innerWidth < 600 && innerHeight - view.height > 80 && keys(),
    s = $('#sheet').style;
  s.top = up ? view.offsetTop + 'px' : '';
  s.setProperty('--keys', up ? Math.max(0, innerHeight - view.height - view.offsetTop) + 'px' : '0px');
  if (!up || !show) return;
  const r = document.activeElement.getBoundingClientRect(),
    under = r.bottom + 16 - view.offsetTop - view.height;
  if (under > 0) $('#sheet .sh').scrollTop += under;
}
view?.addEventListener('resize', () => fit(true));
view?.addEventListener('scroll', () => fit());
$('#sheet').addEventListener('focusin', () => fit(true));
$('#sheet').addEventListener('focusout', () => setTimeout(fit, 60));
document.addEventListener('visibilitychange', () => fit());

tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
start({
  onChange: () => {
    if (!signedIn()) {
      forgetPhotos();
      forgetShots();
      localStorage.removeItem(SCALE);
    }
    render(!signedIn() || !!$('#login'));
  },
  onStatus: say,
  onScores: () => {
    if (tab === 'board') return render();
    /* only the score line, so a pour or a scroll isn't cut short */
    const [b, l] = [$('#vs'), $('#duel')];
    if (b && l) {
      b.outerHTML = vsButton();
      l.outerHTML = vsLine();
    } else if (tab === 'today') render();
  },
});
render(true);
const sendAll = () => {
  sendPhotos();
  sendShots();
};
sendAll();
addEventListener('online', sendAll);
document.addEventListener('visibilitychange', () => document.hidden || sendAll());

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
