// The food log: what was eaten in a day, meal by meal, and the meals saved to log again.
// `food` on a day is always that day's total, which is what scores, graphs and check-ins read.
// `meals` on a day are the meals behind it. Whatever they don't add up to was typed in as a total.
import { doc, has, ids, save } from './store.js';

export const MACROS = ['kcal', 'p', 'c', 'f'];
export const KINDS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

const listed = all =>
  Object.entries(all || {})
    .filter(([, m]) => m)
    .map(([id, m]) => ({ id, ...m }));
const place = m => (Object.keys(KINDS).indexOf(m.t) + 5) % 5; // with no kind, last
export const meals = d => listed(doc('days', d).meals).sort((a, b) => place(a) - place(b) || (a.at || 0) - (b.at || 0));
const sum = (list, k) => {
  const a = list.map(m => m[k]).filter(has);
  return a.length ? a.reduce((x, y) => x + y, 0) : null;
};
export const added = d => Object.fromEntries(MACROS.map(k => [k, sum(meals(d), k)]));

/* the part of a day's total that no meal explains, or null */
export const loose = d => {
  const total = doc('days', d).food || {},
    m = added(d),
    left = {};
  for (const k of MACROS) left[k] = has(total[k]) ? total[k] - (m[k] || 0) : null;
  return MACROS.some(k => left[k]) ? left : null;
};

/* Add, change or take out (null) meals. The total moves with them and keeps what was typed in on its own. */
export const setMeals = (d, patch, rest = loose(d)) => {
  const next = listed({ ...doc('days', d).meals, ...patch }),
    food = {};
  for (const k of MACROS) {
    const a = [rest?.[k], sum(next, k)].filter(has);
    food[k] = a.length
      ? Math.max(
          0,
          a.reduce((x, y) => x + y, 0),
        )
      : null;
  }
  save('days/' + d, { date: d, food, meals: patch });
};

/* What this meal probably is: by the clock today, or the first one missing on a day gone by.
   A second one of a kind is taken for a snack, unless it's one more part of the same meal. */
export const guess = (d, now, part) => {
  const had = new Set(meals(d).map(m => m.t)),
    h = now && now.getHours() + now.getMinutes() / 60,
    k = now
      ? h >= 4 && h < 11
        ? 'breakfast'
        : h >= 11 && h < 15
          ? 'lunch'
          : h >= 17 && h < 22
            ? 'dinner'
            : 'snack'
      : ['breakfast', 'lunch', 'dinner'].find(k => !had.has(k)) || 'snack';
  return had.has(k) && !part ? 'snack' : k;
};

/* ---- saved meals ---- */
export const saved = () => listed(doc('plan', 'saved').meals);
/* the ones for this time of day first, then the ones logged last */
export const savedFor = kind =>
  saved().sort((a, b) => (b.t === kind) - (a.t === kind) || (b.used || 0) - (a.used || 0));
export const keepMeal = (id, meal) => save('plan/saved', { meals: { [id]: meal } });

export const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const showsPhoto = img =>
  saved().some(m => m.img === img) || ids('days').some(d => meals(d).some(m => m.img === img));
