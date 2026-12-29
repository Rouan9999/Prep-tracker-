/* The food score: how well what has been eaten so far fits the day's targets, 0 to 100, from the first meal on.
   Eat a third of the day's calories and about a third of its protein, carbs and fat should come with them. Protein
   behind that pace costs, extra protein is free, and fat ahead of it costs the most. Being off counts as a share of
   what should be eaten by now, and never of less than 40% of the day, so a small first meal can't sink it.
   `prep_private.fuel` in the database is the same sum for the battle: change them together. */
const known = x => typeof x === 'number' && isFinite(x);
const clip = x => Math.max(0, Math.min(1, x));
const WORTH = { p: 40, f: 40, c: 20 },
  CAL = { p: 4, c: 4, f: 9 },
  FIT = {
    p: d => clip((0.55 + d) / 0.5),
    f: d => (d > 0 ? clip((0.9 - d) / 0.85) : clip(1 + (d + 0.4) / 1.2)),
    c: d => clip((0.6 - Math.abs(d)) / 0.5),
  };
/* food and goal are { kcal, p, c, f }. Gives nothing back until there are calories and a target.
   score: 0 to 1, or null with calories but no protein, carbs or fat; pace: where each one should be by now, in grams;
   lost: points each one cost; full: how much of the day's calories are in; earned: the share of the battle's points */
const fuel = (food, goal) => {
  const k = food?.kcal,
    K = goal?.kcal;
  if (!(k > 0) || !(K > 0)) return null;
  const v = { p: food.p, c: food.c, f: food.f },
    gone = Object.keys(v).filter(x => !known(v[x]));
  /* one missing number can be told from the calories */
  if (gone.length === 1)
    v[gone[0]] = Math.max(0, Object.keys(v).reduce((t, x) => t - (known(v[x]) ? v[x] * CAL[x] : 0), k) / CAL[gone[0]]);
  const on = Object.keys(WORTH).filter(x => known(v[x]) && goal[x] > 0),
    all = Object.keys(CAL).reduce((t, x) => t + (goal[x] || 0) * CAL[x], 0),
    s = all ? Math.min(1, k / all) : 0,
    max = on.reduce((t, x) => t + WORTH[x], 0),
    over = clip(1 - (k / K - 1.05) / 0.2),
    full = Math.min(1, k / K / 0.95),
    pace = {},
    lost = {};
  let sum = 0;
  for (const x of on) {
    pace[x] = goal[x] * s;
    const fit = FIT[x]((v[x] - pace[x]) / (goal[x] * Math.max(s, 0.4)));
    lost[x] = ((1 - fit) * WORTH[x] * 100) / max;
    sum += (fit * WORTH[x]) / max;
  }
  const score = max ? sum * over : null;
  return { score, pace, lost, over, full, eaten: v, earned: (score ?? 0.4 * over) * full };
};

export { fuel };
