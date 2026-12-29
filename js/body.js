// The 3D body: which muscles an exercise trains, and a figure that lights them up.
// img/body.webp holds the light on the figure, front and back side by side. img/body-map.webp says which muscle each
// point belongs to, as 15 times the numbers in PARTS. Colors come from the theme.
const PARTS = {
  chest: [1],
  abs: [2],
  biceps: [3],
  triceps: [4],
  forearms: [5],
  traps: [6],
  quads: [7],
  adductors: [8],
  calves: [9],
  glutes: [10],
  hamstrings: [11],
  'lower back': [12],
  'front delts': [13],
  'side delts': [13, 14],
  'rear delts': [14],
  lats: [15],
  'upper back': [16],
};
/* read from the name, so a new split works without extra data. First match wins: what it targets, then what helps */
const RULES = [
  [/crunch|leg raise|knee raise|plank|sit.?up|ab wheel|twist|wood.?chop|rotation|toes to bar|\babs?\b/, 'abs'],
  [/lateral raise|side raise|upright row/, 'side delts'],
  [/reverse (pec|fly|machine|cable fly)|rear delt|face pull/, 'rear delts', 'upper back'],
  [/front raise/, 'front delts'],
  [/shoulder press|overhead press|military|arnold/, 'front delts,side delts', 'triceps'],
  [/leg extension|sissy/, 'quads'],
  [
    /tricep.*dip|(seated|bench|machine) dip|dip machine|close.?grip (bench|push)|diamond|\bjm\b/,
    'triceps',
    'chest,front delts',
  ],
  [/tricep|pushdown|skull|overhead.*extension/, 'triceps'],
  [/leg curl|hamstring|nordic|glute.?ham/, 'hamstrings'],
  [/rdl|romanian|stiff|good morning/, 'hamstrings,glutes', 'lower back'],
  [/deadlift|rack pull/, 'hamstrings,glutes,lower back', 'upper back,traps'],
  [/hammer(?! (strength|grip))|reverse curl/, 'biceps,forearms'],
  [/wrist|forearm|farmer/, 'forearms'],
  [/curl/, 'biceps'],
  [/adduct/, 'adductors'],
  [/hip thrust|bridge|pull.?through/, 'glutes', 'hamstrings'],
  [/glute|abduct|kickback/, 'glutes'],
  [/calf|calves/, 'calves'],
  [/squat|leg press|hack|lunge|step.?up/, 'quads', 'glutes,adductors'],
  [/shrug/, 'traps'],
  [/back extension|hyper/, 'lower back', 'glutes'],
  [/fly|flye|pec|crossover/, 'chest'],
  [/press|bench|dip|push.?up/, 'chest', 'front delts,triceps'],
  [/pull.?down|pull.?up|\bchin|pullover|lat\b/, 'lats', 'biceps'],
  [/row/, 'upper back,lats', 'biceps'],
];
export const hits = name => {
  const [, a = '', b = ''] = RULES.find(r => r[0].test(String(name).toLowerCase())) || [];
  return [a, b].map(x => x.split(',').filter(Boolean));
};
const GROUP = {
  'front delts': 'shoulders',
  'side delts': 'shoulders',
  'rear delts': 'shoulders',
  lats: 'back',
  'upper back': 'back',
};
/* direct sets per muscle, most first */
export const volume = (exercises, count) => {
  const v = {};
  for (const e of exercises)
    for (const g of new Set(hits(e.name)[0].map(m => GROUP[m] || m))) v[g] = (v[g] || 0) + count(e);
  return v;
};
export const lit = exercises => {
  const m = {};
  for (const e of exercises)
    hits(e.name).forEach((ms, second) => ms.forEach(k => (m[k] = Math.max(m[k] || 0, second ? 0.38 : 1))));
  return m;
};
/* the side of the body most of the sets are on */
const BACK = ['back', 'hamstrings', 'glutes', 'lower back', 'traps'],
  FRONT = ['chest', 'abs', 'biceps', 'quads', 'adductors'];
export const facing = exercises => {
  const v = volume(exercises, e => (e.sets || []).length || 1),
    sum = a => a.reduce((t, g) => t + (v[g] || 0), 0);
  if (sum(BACK) !== sum(FRONT)) return sum(BACK) > sum(FRONT) ? 'back' : 'front';
  return exercises.some(e => /triceps|calves|rear delts/.test(hits(e.name)[0])) ? 'back' : 'front';
};
/* the same per muscle group, for showing how far along a week is */
export const litGroups = groups => {
  const m = {};
  for (const k in PARTS) if (groups[GROUP[k] || k] !== undefined) m[k] = groups[GROUP[k] || k];
  return m;
};

let W = 0,
  H = 0,
  src = null,
  box = null;
const open = async file => {
  const i = new Image();
  i.src = file;
  await i.decode();
  const c = document.createElement('canvas');
  W = c.width = i.naturalWidth;
  H = c.height = i.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(i, 0, 0);
  return g.getImageData(0, 0, W, H).data;
};
const ready = Promise.all([open('img/body.webp'), open('img/body-map.webp')]).then(([light, map]) => {
  src = { light, part: new Uint8Array(W * H) };
  /* where each muscle sits, front and back, to frame small figures on what they train */
  box = [{}, {}];
  for (let i = 0, y = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const k = (src.part[i] = Math.round(map[i * 4] / 15));
      if (!k) continue;
      (box[x < W / 2 ? 0 : 1][k] ??= { a: y }).z = y;
    }
});

const probe = document.createElement('i');
probe.hidden = true;
document.body.append(probe);
const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
/* one color of the theme, or of the rival's side of it */
const rgb = v => {
  probe.style.color = `var(${v})`;
  dot.fillStyle = getComputedStyle(probe).color;
  dot.fillRect(0, 0, 1, 1);
  return dot.getImageData(0, 0, 1, 1).data;
};
const mix = (a, b, t) => a + (b - a) * t;
const made = new Map();
/* the whole figure in a theme's colors, with some muscles lit from 0 to 1 */
const figure = (theme, parts, rival) => {
  const key = theme + rival + JSON.stringify(parts);
  if (made.has(key)) return made.get(key);
  probe.className = rival ? 'rv' : '';
  const [f1, f2, f3, h1, h2, h3] = ['--f1', '--f2', '--f3', '--h1', '--h2', '--h3'].map(rgb),
    on = new Float32Array(17),
    stone = new Uint8Array(768),
    hot = new Uint8Array(768);
  for (const k in parts) for (const n of PARTS[k] || []) on[n] = Math.max(on[n], parts[k]);
  const tone = (a, b, c, v, q) => (v < 0.5 ? mix(a[q], b[q], v * 2) : mix(b[q], c[q], v * 2 - 1));
  for (let i = 0; i < 768; i++) {
    const v = Math.floor(i / 3) / 255;
    stone[i] = tone(f1, f2, f3, v, i % 3);
    hot[i] = tone(h1, h2, h3, v, i % 3);
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    out = g.createImageData(W, H),
    { part, light } = src;
  for (let i = W, n = W * (H - 1); i < n; i++) {
    const a = light[i * 4 + 3];
    if (!a) continue;
    /* averaged with its neighbors, so the edge of a lit muscle is smooth */
    const t = light[i * 4] * 3,
      m = (on[part[i]] * 2 + on[part[i - 1]] + on[part[i + 1]] + on[part[i - W]] + on[part[i + W]]) / 6;
    for (let q = 0; q < 3; q++) out.data[i * 4 + q] = m ? mix(stone[t + q], hot[t + q], m) : stone[t + q];
    out.data[i * 4 + 3] = a;
  }
  g.putImageData(out, 0, 0);
  if (made.size > 9) made.delete(made.keys().next().value);
  made.set(key, c);
  return c;
};
/* the stretch of the body, from the top, that shows the lit muscles */
const frame = (parts, side, tall) => {
  let a = H,
    z = 0;
  for (const k in parts)
    if (parts[k] > 0.5)
      for (const p of PARTS[k]) {
        const b = box[side][p];
        if (!b) continue;
        a = Math.min(a, b.a);
        z = Math.max(z, b.z);
      }
  if (!z) return [0, H];
  const h = Math.min(H, Math.max(H * tall, (z - a) * 1.12));
  return [Math.max(0, Math.min(H - h, (a + z - h) / 2)), h];
};
/* fills every <canvas class="fig" data-m='{"chest":1}'>. data-v: both, whole for all of the front,
   or front or back framed on what is lit */
export async function drawFigures(root) {
  const all = [...root.querySelectorAll('canvas.fig')];
  if (!all.length) return;
  await ready;
  const theme = document.documentElement.dataset.theme,
    scale = Math.min(3, devicePixelRatio || 1);
  for (const c of all) {
    const w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !c.isConnected) continue;
    const parts = JSON.parse(c.dataset.m),
      f = figure(theme, parts, c.classList.contains('rv')),
      g = c.getContext('2d');
    c.width = w * scale;
    c.height = h * scale;
    g.imageSmoothingQuality = 'high';
    if (c.dataset.v === 'both') {
      const k = Math.min(c.width / W, c.height / H);
      g.drawImage(f, (c.width - W * k) / 2, c.height - H * k, W * k, H * k);
      continue;
    }
    if (c.dataset.v === 'whole') {
      const k = c.height / H;
      g.drawImage(f, 0, 0, W / 2, H, (c.width - (W / 2) * k) / 2, 0, (W / 2) * k, H * k);
      continue;
    }
    const i = c.dataset.v === 'back' ? 1 : 0,
      [y, q] = frame(parts, i, c.classList.contains('close') ? 0.4 : 0.5),
      p = (q * w) / h;
    /* clipped to its own half, so the other side never shows */
    const k = c.height / q,
      x = (W / 2) * (i + 0.5) - p / 2;
    g.save();
    g.beginPath();
    g.rect(((W / 2) * i - x) * k, 0, (W / 2) * k, c.height);
    g.clip();
    g.drawImage(f, -x * k, -y * k, W * k, H * k);
    g.restore();
    /* fade out wherever the body runs past the edge */
    g.globalCompositeOperation = 'destination-in';
    const soft = (x, y, a, b) => {
      const s = g.createLinearGradient(0, 0, x, y);
      s.addColorStop(0, a ? 'transparent' : '#000');
      s.addColorStop(0.16, '#000');
      s.addColorStop(b ? 0.76 : 0.99, '#000');
      s.addColorStop(1, b ? 'transparent' : '#000');
      g.fillStyle = s;
      g.fillRect(0, 0, c.width, c.height);
    };
    soft(0, c.height, y > 0, y + q < H);
    if (p < W / 2) soft(c.width, 0, true, true);
  }
}
