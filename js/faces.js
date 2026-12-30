// Cartoon heads that react to the score. This file only knows how to draw: what somebody looks like (`look`) comes
// with the scores from the database, so nobody's likeness is in here.
// look: {hair: 'afro' | 'curls' | 'crop', hairColor, skin, eyes, lips, lipsLow, phones: colors, long, jaw, lid, nose, full,
//        brow, size (how far the hair stands off, 1 is huge), high (a higher hairline): numbers,
//        glasses, studs (or 'small'), goatee, stache: true}
const N = n => +n.toFixed(1);
const COLOR = /^#[0-9a-f]{6}$/i;
/* a little randomness that is the same every time */
const dice = seed => () => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0xffff;
const mix = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/* hair: how full it stands. lid: how far shut. look: where the eyes go. brow: height, then tilt (worried is up) */
const MOODS = {
  asleep: { hair: 0.94, shut: true, brow: [2, 1], mouth: 'snore' },
  neutral: { hair: 1, lid: 0.12, brow: [0, 0], mouth: 'flat' },
  smug: { hair: 1.05, lid: 0.26, low: 0.2, gaze: [5, 0], brow: [-1, -3], cock: 9, mouth: 'smirk' },
  happy: { hair: 1.12, arc: true, brow: [-8, 0], mouth: 'grin', drop: 4, blush: 0.5 },
  hype: { hair: 1.26, lid: 0, brow: [-14, -5], mouth: 'roar', drop: 13, shades: true, blush: 0.4 },
  nervous: { hair: 0.93, lid: -0.2, gaze: [6, 0], tiny: true, brow: [-6, 7], mouth: 'wobble', sweat: true },
  sad: { hair: 0.84, lid: 0.14, gaze: [0, 3], wet: true, brow: [-2, 11], mouth: 'pout' },
  crying: { hair: 0.72, squeeze: true, brow: [-1, 13], mouth: 'wail', drop: 6, tears: true, blush: 0.7 },
};
export const MOOD_NAMES = Object.keys(MOODS);
/* from how far ahead somebody is, in points a day */
export const moodFor = (ahead, any = true) =>
  !any
    ? 'asleep'
    : !ahead
      ? 'neutral'
      : ahead > 0
        ? ahead >= 25
          ? 'hype'
          : ahead >= 8
            ? 'happy'
            : 'smug'
        : ahead <= -25
          ? 'crying'
          : ahead <= -8
            ? 'sad'
            : 'nervous';

const spiral = (x, y, r, turn, way, laps = 1.35) => {
  let d = '';
  const steps = Math.ceil(laps * 14);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      a = turn + way * t * laps * 2 * Math.PI,
      q = r * (1 - t * 0.78);
    d += `${i ? 'L' : 'M'}${N(x + Math.cos(a) * q)} ${N(y + Math.sin(a) * q * 0.92)}`;
  }
  return d;
};

/* An afro: one big soft cloud with a fuzzy edge and small coils all through it. */
/* its edges: `size` is how far it stands off the head, and a small one swings just as hard with the score */
const afroBox = (full, size) => {
  const h = 1 + (full - 1) * (1 + (1 - size) * (full < 1 ? 1.4 : 0.7)),
    top = 62 - (122 * h - 38) * size,
    low = 130 + (50 * h - 30) * size;
  return { rx: 62 + (99 * h - 62) * size, ry: (low - top) / 2, cy: (low + top) / 2 };
};
function afro(id, c, full, size, high) {
  const roll = dice(77),
    { rx, ry, cy } = afroBox(full, size),
    R = ry,
    n = 54,
    coil = (x, y, w) => {
      const a = roll() * 6.283,
        dx = Math.cos(a) * w,
        dy = Math.sin(a) * w;
      return `M${N(x - dx)} ${N(y - dy)}a${N(w)} ${N(w)} 0 1 1 ${N(dx * 1.5 - dy * 0.7)} ${N(dy * 1.5 + dx * 0.7)}`;
    };
  let edge = '',
    fuzz = '';
  for (let i = 0; i < n; i++) {
    const a = ((i + roll() * 0.6) / n) * 6.283,
      tuft = Math.max(0, -Math.sin(a)) * (1 - size) * (3 + 7 * Math.abs(Math.sin(a * 5 + 1))),
      r = 5 + roll() * 6 + tuft * 0.5;
    edge += `<circle cx="${N(120 + Math.cos(a) * (rx - 2))}" cy="${N(cy + Math.sin(a) * (ry - 2 + tuft))}" r="${N(r)}"/>`;
    fuzz += coil(
      120 + Math.cos(a + 0.05) * (rx + 5),
      cy + Math.sin(a + 0.05) * (ry + 5 + tuft * 1.4),
      2.6 + roll() * 1.8,
    );
  }
  const tone = ['', '', ''];
  for (let i = 0; i < (rx * ry) / 26; i++) {
    const a = roll() * 6.283,
      q = Math.sqrt(roll()) * 0.99,
      x = 120 + Math.cos(a) * q * rx,
      y = cy + Math.sin(a) * q * ry,
      light = ((120 - x) * 0.55 + (cy - y)) / R + roll() * 0.9 - 0.35;
    tone[light > 0.55 ? 2 : light > 0.05 ? 1 : 0] += coil(x, y, 2.6 + roll() * 2.2);
  }
  let low = '';
  for (let i = 0; i < 60; i++) {
    const t = roll();
    low += coil(62 + t * 116, 92 - Math.sin(t * 3.14) * 12 - roll() * 26, 2.6 + roll() * 2);
  }
  const line = (d, w, col, o) =>
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
  return {
    box: [cy, rx, ry],
    back: `<g fill="url(#${id}h)"><ellipse cx="120" cy="${N(cy)}" rx="${N(rx)}" ry="${N(ry)}"/>${edge}</g>${line(fuzz, 2.2, c, 1)}${line(tone[0], 2.4, mix(c, '#000000', 0.5), 0.8)}${line(tone[1], 2.2, mix(c, '#ffffff', 0.13), 0.9)}${line(tone[2], 2.2, mix(c, '#ffffff', 0.27), 0.9)}`,
    front: `<g transform="translate(0 ${N(-high)})"><path d="M57 130C52 104 58 84 70 72C98 54 142 54 170 72C182 84 188 104 183 130Q176 128 175 116C174 104 171 98 166 93C150 85 90 85 74 93C69 98 66 104 65 116Q64 128 57 130Z" fill="url(#${id}h)"/>${line(low, 2.2, mix(c, '#ffffff', 0.13), 0.8)}</g>`,
  };
}

/* Big loose curls that fall over the forehead and ears, with a few that go their own way. */
function curls(id, c, full) {
  const roll = dice(4242),
    up = y => 112 - (112 - y) * (y < 112 ? 1 + (full - 1) * 1.1 : 1),
    out = x => 120 + (x - 120) * (1 + (full - 1) * 0.75),
    fat = 1 + (full - 1) * 0.35,
    layer = (list, w) => {
      const d = list
        .map(([x, y, r, way = 1, turn = roll() * 6.283]) => spiral(out(x), up(y), r * fat, turn, way))
        .join('');
      return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${mix(c, '#000000', 0.5)}" stroke-width="${w + 3}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/><path d="${d}" stroke="${mix(c, '#ffffff', 0.22)}" stroke-width="${N(w * 0.3)}" opacity=".8" transform="translate(-1.400 -1.700)"/></g>`;
    };
  const blob = [
    [120, 62, 56],
    [80, 76, 42],
    [160, 76, 42],
    [62, 112, 30],
    [178, 112, 30],
    [58, 142, 22],
    [182, 142, 22],
    [62, 164, 13],
    [178, 164, 13],
  ].map(([x, y, r]) => `<circle cx="${N(out(x))}" cy="${N(up(y))}" r="${N(r * Math.min(1, full))}"/>`);
  const back = [
    [48, 178, 11, -1],
    [192, 178, 11],
    [38, 152, 15],
    [202, 152, 15, -1],
    [31, 122, 17, -1],
    [209, 122, 17],
    [36, 90, 19],
    [204, 90, 19, -1],
    [54, 58, 20, -1],
    [186, 58, 20],
    [82, 32, 20],
    [158, 32, 20, -1],
    [120, 18, 21, -1],
    [100, 22, 15],
    [142, 20, 14],
  ];
  const top = [
    [66, 90, 18, -1],
    [174, 90, 18],
    [78, 62, 19],
    [162, 62, 19, -1],
    [104, 44, 19, -1],
    [138, 44, 19],
    [120, 62, 18],
  ];
  const side = [
    [52, 118, 14, -1],
    [188, 118, 14],
    [54, 142, 12],
    [186, 142, 12, -1],
    [58, 162, 9, -1],
    [182, 162, 9],
  ];
  const mid = [
    [90, 72, 15, -1],
    [118, 68, 16],
    [148, 71, 15, -1],
    [70, 88, 14],
    [170, 88, 14, -1],
    [104, 82, 14],
    [134, 81, 14, -1],
  ];
  const fringe = [
    [78, 99, 14, 1, 2.6],
    [101, 97, 15, -1, 0.4],
    [127, 99, 14, 1, 2.9],
    [151, 97, 14, -1, 0.2],
    [169, 106, 11, 1, 3],
    [64, 113, 11, -1, 0.6],
    [113, 107, 9, 1, 2.2],
  ];
  /* springs that stick out, more of them the better things go */
  const wild =
    full > 1.08
      ? [
          [92, 4, 10, -1],
          [150, 2, 11],
          [22, 70, 10],
          [218, 72, 10, -1],
          [122, -6, 9],
        ]
      : full > 0.9
        ? [
            [96, 8, 9, -1],
            [212, 78, 8],
          ]
        : [];
  /* and loose ends that never listen to anybody */
  const ends = [
    [70, 34, -26, -20],
    [172, 32, 24, -22],
    [30, 104, -22, -6],
    [210, 104, 22, -8],
    [128, 6, 10, -26],
    [46, 172, -14, 14],
    [196, 172, 15, 12],
  ]
    .map(
      ([x, y, dx, dy]) =>
        `M${N(out(x))} ${N(up(y))}q${N(dx * 0.9 * full)} ${N(dy * 0.1)} ${N(dx * 0.7 * full)} ${N(dy * 0.7 * full)}t${N(dx * 0.5 * full)} ${N(dy * 0.3 * full)}`,
    )
    .join('');
  return {
    box: [100, N(out(206) - 120), N(96 - up(20))],
    back: `<path d="${ends}" fill="none" stroke="${c}" stroke-width="2.600" stroke-linecap="round"/><g fill="url(#${id}h)">${blob.join('')}</g>${layer([...wild, ...back], 8)}${layer(side, 8.5)}`,
    front: `<path d="M58 116C46 92 66 ${N(up(56) - 14)} 120 ${N(up(52) - 14)}S194 92 182 116Q172 104 160 104Q140 112 120 106Q98 112 82 104Q70 104 60 116Z" fill="url(#${id}h)"/>${layer(top, 8.5)}${layer(mid, 8.5)}${layer(fringe, 8)}`,
  };
}

/* A short straight crop, cut choppy, with a short fringe. It spikes up on a good day and lies flat on a bad one. */
const cropLift = full => 5 + Math.max(0, full - 1) * 118 - Math.max(0, 1 - full) * 14;
function crop(id, c, full, w, high) {
  const roll = dice(909),
    up = cropLift(full),
    limp = Math.max(0, 0.93 - full) * 75,
    dark = mix(c, '#000000', 0.45),
    light = mix(c, '#ffffff', 0.24),
    rx = w + 7,
    ry = 80,
    cy = 124,
    at = (a, q = 1) => [120 + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q],
    /* one tuft: a wide root, a bent middle, a sharp end */
    tuft = (x, y, a, len, wide, bend) => {
      const dx = Math.cos(a),
        dy = Math.sin(a),
        mx = x + dx * len * 0.55 - dy * bend,
        my = y + dy * len * 0.55 + dx * bend;
      return `M${N(x - dy * wide)} ${N(y + dx * wide)}Q${N(mx - dy * wide * 0.7)} ${N(my + dx * wide * 0.7)} ${N(x + dx * len)} ${N(y + dy * len)}Q${N(mx + dy * wide * 0.5)} ${N(my - dx * wide * 0.5)} ${N(x + dy * wide)} ${N(y - dx * wide)}Z`;
    };
  let edge = '',
    messy = '',
    inner = '',
    shine = '',
    fringe = '',
    cut = '';
  const n = 27;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      a = Math.PI * (1.04 + t * 0.92),
      top = Math.sin(t * Math.PI),
      [x, y] = at(a, 0.93),
      stand =
        a + (t - 0.42) * -0.5 * Math.min(1, up / 20) + (up < 8 ? (t < 0.45 ? -0.75 : 0.75) : (roll() - 0.5) * 0.35);
    edge += tuft(x, y, stand, 6 + top * 4 + up * (0.25 + top * (0.75 + roll() * 0.4)), 6.5, (roll() - 0.5) * 6);
    /* a few that woke up like that */
    if (full > 0.9 && top > 0.45 && i % 2)
      messy += tuft(x, y, a + (roll() - 0.62) * 0.9, 12 + roll() * 6 + up * 0.7, 4, (roll() - 0.5) * 9);
  }
  for (let i = 0; i < 90; i++) {
    const t = roll(),
      a = Math.PI * (1.06 + t * 0.88),
      q = 0.42 + roll() * 0.5,
      [x, y] = at(a, q),
      down = Math.PI / 2 + (120 - x) * -0.011 + (roll() - 0.5) * 0.9,
      way = up > 14 && q > 0.72 ? a + (roll() - 0.5) * 0.3 : down,
      d = tuft(x, y, way, 9 + roll() * 9, 1.3 + roll() * 0.8, (roll() - 0.5) * 8);
    if (y > 90 - high) continue;
    if (x < 128 && roll() > 0.45) shine += d;
    else inner += d;
  }
  for (let i = 0; i < 15; i++) {
    const t = i / 14,
      x = 120 + (t - 0.5) * 2 * (w - 9),
      side = Math.abs(t - 0.5) * 2,
      y = 80 - high + side * side * (9 + high * 0.9);
    const d = tuft(
      x,
      y,
      Math.PI / 2 + (0.45 - t) * 0.35 + (roll() - 0.5) * 0.3,
      13 - high * 0.3 + roll() * 9 + limp + side * 4 - Math.min(5, up * 0.12),
      6,
      (roll() - 0.5) * 5,
    );
    fringe += d;
    if (i % 2) cut += tuft(x + 2, y - 8, Math.PI / 2 + (0.45 - t) * 0.35, 20 + roll() * 6 + limp, 1.4, 1);
  }
  /* down in front of the ears, ending ragged */
  const burn = s => {
    const x = 120 + s * (w - 1);
    return `M${N(x + s * 7)} 104L${N(x + s * 6)} 134L${N(x + s * 3)} 142L${N(x + s * 1)} 136L${N(x - s * 2)} 144L${N(x - s * 4)} 132Q${N(x - s * 6)} 112 ${N(x - s * 14)} 90L${N(x - s * 4)} 80Z`;
  };
  const [lx, ly] = at(Math.PI * 1.02);
  const cap = `M${N(lx)} ${N(ly)}A${N(rx)} ${ry} 0 0 1 ${N(240 - lx)} ${N(ly)}L${N(120 + w - 12)} 96Q120 ${70 - high * 1.7} ${N(120 - w + 12)} 96Z`;
  return {
    box: [0, 0, 0],
    back: '',
    front: `<g fill="url(#${id}h)"><path d="${edge}"/><path d="${messy}"/><path d="${cap}"/><path d="${burn(-1)}"/><path d="${burn(1)}"/><path d="${fringe}"/></g><path d="${inner}${cut}" fill="${dark}" opacity=".6"/><path d="${shine}" fill="${light}" opacity=".7"/>`,
  };
}

const sized = look => (look.size > 0 && look.size <= 1 ? look.size : 1);
/* where a crown sits, as a share of the picture's height: it rides on the hair, whatever the hair is up to */
export const crownAt = (look, mood) => {
  const h = (MOODS[mood] || MOODS.neutral).hair,
    box = afroBox(h, sized(look)),
    top =
      look.hair === 'crop'
        ? 40 - cropLift(h) * 0.7
        : look.hair === 'curls'
          ? 91 - 94 * (1 + (h - 1) * 1.1)
          : box.cy - box.ry - 6;
  return N(((top - 4) / 280) * 100);
};

const EX = [92, 148]; // the eyes
const EY = 138;

export function face(look, mood, id, cls = '') {
  const m = MOODS[mood] || MOODS.neutral,
    col = (k, d) => (COLOR.test(look[k]) ? look[k] : d),
    num = (k, d) => (Number.isFinite(look[k]) ? look[k] : d);
  const skin = col('skin', '#c68a62'),
    lit = mix(skin, '#ffe9d2', 0.36),
    dim = mix(skin, '#2a0f0a', 0.34),
    deep = mix(skin, '#1c0907', 0.58),
    hairC = col('hairColor', '#1d1716'),
    lips = col('lips', mix(skin, '#b0403f', 0.4)),
    lipsLow = col('lipsLow', mix(lips, '#ffffff', 0.14)),
    lipsUp = mix(lips, '#2a0a0a', 0.2),
    iris = col('eyes', '#3a2418'),
    slim = num('long', 0),
    jaw = num('jaw', 0),
    browW = num('brow', 7);
  /* the head: `long` narrows it, `jaw` squares it off */
  const w = 59 - slim * 6,
    j = 37 + jaw * 9 - slim * 3,
    chin = 221 + slim * 4 + (m.drop || 0),
    L = 120 - w,
    Rr = 120 + w,
    hair =
      look.hair === 'crop'
        ? crop(id, hairC, m.hair, w, num('high', 0))
        : (look.hair === 'curls' ? curls : afro)(id, hairC, m.hair, sized(look), num('high', 0));
  const head = `M${N(L)} 126C${N(L - 2)} 82 ${N(120 - w * 0.55)} 62 120 62C${N(120 + w * 0.55)} 62 ${N(Rr + 2)} 82 ${N(Rr)} 126C${N(Rr)} 158 ${N(Rr - 3)} 182 ${N(120 + j)} ${N(chin - 19)}C${N(120 + j * 0.66)} ${N(chin - 3)} ${N(120 + 14)} ${chin} 120 ${chin}C${N(120 - 14)} ${chin} ${N(120 - j * 0.66)} ${N(chin - 3)} ${N(120 - j)} ${N(chin - 19)}C${N(L + 3)} 182 ${N(L)} 158 ${N(L)} 126Z`;
  const ear = s => {
    const x = 120 + s * (w + 3);
    return `<ellipse cx="${N(x)}" cy="${look.phones ? 150 : 146}" rx="11" ry="${look.phones ? 19 : 17}" fill="${mix(skin, dim, 0.35)}"/><path d="M${N(x + s * 3)} 137c${N(s * 5)} 4 ${N(s * 4)} 13 ${N(-s * 1)} 17" fill="none" stroke="${deep}" stroke-width="2.200" stroke-linecap="round" opacity=".5"/>`;
  };

  /* eyes */
  const eye = i => {
    const x = EX[i],
      s = i ? 1 : -1;
    if (m.shut)
      return `<path d="M${x - 15} ${EY + 1}q15 9 30 0" fill="none" stroke="${deep}" stroke-width="4" stroke-linecap="round"/><path d="M${x + s * 14} ${EY + 1}l${s * 4} 3M${x + s * 8} ${EY + 4.5}l${s * 3} 4" stroke="${deep}" stroke-width="2.400" stroke-linecap="round"/>`;
    if (m.arc)
      return `<path d="M${x - 15} ${EY + 5}q15 -20 30 0" fill="none" stroke="${deep}" stroke-width="5" stroke-linecap="round"/><path d="M${x - 12} ${EY + 12}q12 -5 24 0" fill="none" stroke="${dim}" stroke-width="2.200" stroke-linecap="round" opacity=".6"/>`;
    if (m.squeeze)
      return `<path d="M${x - s * 13} ${EY + 1}L${x + s * 11} ${EY - 7}M${x - s * 13} ${EY + 1}L${x + s * 11} ${EY + 8}" fill="none" stroke="${deep}" stroke-width="4.600" stroke-linecap="round"/>`;
    const rx = 17,
      ry = m.tiny || m.wet ? 15.5 : 14,
      lid = Math.max(-0.2, m.lid + num('lid', 0) * (m.tiny ? 0 : m.wet ? 0.5 : 1)),
      cut = EY - ry + 2 * ry * lid,
      low = EY + ry - 2 * ry * (m.low || 0.06),
      [gx, gy] = m.gaze || [0, 0],
      ir = m.tiny ? 5.5 : m.wet ? 10.5 : 9.2,
      ix = x + gx,
      iy = Math.max(EY + 1 + gy, cut + ir * 0.55);
    return `<clipPath id="${id}e${i}"><ellipse cx="${x}" cy="${EY}" rx="${rx}" ry="${ry}"/></clipPath>
<g clip-path="url(#${id}e${i})"><rect x="${x - 18}" y="${N(Math.max(EY - 18, cut - 6))}" width="36" height="${N(Math.min(EY + 18, low + 5) - Math.max(EY - 18, cut - 6))}" fill="#fbf8f4"/><circle cx="${ix}" cy="${N(iy)}" r="${ir}" fill="${iris}"/><circle cx="${ix}" cy="${N(iy)}" r="${N(ir * 0.55)}" fill="#0c0808"/><circle cx="${N(ix - ir * 0.34)}" cy="${N(iy - ir * 0.38)}" r="${N(ir * (m.wet ? 0.34 : 0.27))}" fill="#fff"/>${m.wet ? `<circle cx="${N(ix + ir * 0.36)}" cy="${N(iy + ir * 0.36)}" r="${N(ir * 0.2)}" fill="#fff"/><path d="M${x - 18} ${EY + 9}q18 7 36 0V${EY + 18}H${x - 18}Z" fill="#bfe3ff" opacity=".85"/>` : ''}
<path d="M${x - 19} ${EY - 20}H${x + 19}V${N(cut + (m.wet ? s * 2 : 0))}Q${x} ${N(cut - 5)} ${x - 19} ${N(cut - (m.wet ? s * 2 : 0))}Z" fill="${mix(skin, dim, 0.3)}"/><path d="M${x - 19} ${EY + 20}H${x + 19}V${N(low)}Q${x} ${N(low + 5)} ${x - 19} ${N(low)}Z" fill="${mix(skin, dim, 0.18)}"/></g>
<path d="M${x - 17} ${N(Math.max(cut, EY - ry + 1) + 1.5)}Q${x} ${N(Math.max(cut, EY - ry + 1) - 5)} ${x + 17} ${N(Math.max(cut, EY - ry + 1) + 1.5)}" fill="none" stroke="${mix(deep, '#000000', 0.35)}" stroke-width="3.600" stroke-linecap="round"/>`;
  };
  const brow = i => {
    const s = i ? 1 : -1,
      [up, tilt] = m.brow,
      y = 113 + up - (m.cock && i ? m.cock : 0),
      x = EX[i],
      inX = x - s * 15,
      outX = x + s * 18;
    return `<path d="M${inX} ${N(y - tilt + 3)}Q${x + s * 4} ${N(y - 6 - (m.cock && i ? 4 : 0) - tilt * 0.35)} ${outX} ${N(y + 3 + tilt * 0.45)}" fill="none" stroke="${mix(hairC, skin, 0.12)}" stroke-width="${browW}" stroke-linecap="round"/>`;
  };

  /* nose: one simple button for everybody, wider or longer */
  const nw = 12 + num('nose', 0) * 4,
    ny = 168 + slim * 3;
  const nose = `<path d="M${N(120 - nw * 0.45)} 144Q${N(120 - nw * 0.3)} 156 ${N(120 - nw)} ${N(ny - 4)}" fill="none" stroke="${dim}" stroke-width="2.600" stroke-linecap="round" opacity=".35"/><ellipse cx="120" cy="${N(ny - 5)}" rx="${N(nw * 0.92)}" ry="9.500" fill="url(#${id}n)"/><path d="M${N(120 - nw)} ${N(ny - 3)}Q${N(120 - nw)} ${N(ny + 3)} ${N(120 - nw * 0.55)} ${N(ny + 2)}Q120 ${N(ny + 7)} ${N(120 + nw * 0.55)} ${N(ny + 2)}Q${N(120 + nw)} ${N(ny + 3)} ${N(120 + nw)} ${N(ny - 3)}" fill="none" stroke="${deep}" stroke-width="2.800" stroke-linecap="round" opacity=".62"/><ellipse cx="${N(116)}" cy="${N(ny - 9)}" rx="4.500" ry="2.800" fill="#fff" opacity=".4"/>`;

  /* mouths */
  const my = 192 + slim * 3,
    teeth = '#fffdf8',
    inside = '#5a1720',
    tongue = '#e2737a';
  const lipLine = (d, wide = 3) =>
    `<path d="${d}" fill="none" stroke="${mix(deep, '#3a0a0c', 0.4)}" stroke-width="${wide}" stroke-linecap="round"/>`;
  const MOUTH = {
    flat: `<path d="M100 ${my}Q109 ${my - 8} 116 ${my - 6}Q120 ${my - 4} 124 ${my - 6}Q131 ${my - 8} 140 ${my}Q120 ${my + 3} 100 ${my}Z" fill="${lipsUp}"/><path d="M101 ${my}Q120 ${my + 3} 139 ${my}Q132 ${my + 12} 120 ${my + 12}Q108 ${my + 12} 101 ${my}Z" fill="${lipsLow}"/><ellipse cx="116" cy="${my + 6}" rx="7" ry="1.800" fill="#fff" opacity=".35"/>${lipLine(`M99 ${my}Q120 ${my + 3} 141 ${my}`, 2.4)}`,
    smirk: `<path d="M101 ${my + 3}Q112 ${my - 3} 120 ${my - 2}Q134 ${my - 5} 147 ${my - 11}Q136 ${my + 4} 118 ${my + 4}Z" fill="${lipsUp}"/><path d="M103 ${my + 3}Q126 ${my + 6} 146 ${my - 9}Q142 ${my + 9} 123 ${my + 12}Q109 ${my + 12} 103 ${my + 3}Z" fill="${lipsLow}"/>${lipLine(`M100 ${my + 3}Q126 ${my + 6} 149 ${my - 12}`)}<path d="M152 ${my - 18}q6 6 2 13" fill="none" stroke="${dim}" stroke-width="2.800" stroke-linecap="round"/>`,
    grin: `<path d="M86 ${my - 9}Q120 ${my - 2} 154 ${my - 9}Q152 ${my + 21} 120 ${my + 21}Q88 ${my + 21} 86 ${my - 9}Z" fill="${inside}" stroke="${lips}" stroke-width="5" stroke-linejoin="round"/><path d="M89 ${my - 7}Q120 ${my} 151 ${my - 7}Q150 ${my + 3} 146 ${my + 5}Q120 ${my + 10} 94 ${my + 5}Q90 ${my + 3} 89 ${my - 7}Z" fill="${teeth}"/><path d="M103 ${my + 15}Q120 ${my + 6} 137 ${my + 15}Q130 ${my + 19} 120 ${my + 19}Q110 ${my + 19} 103 ${my + 15}Z" fill="${tongue}"/><path d="M82 ${my - 15}q-5 5 0 11M158 ${my - 15}q5 5 0 11" fill="none" stroke="${dim}" stroke-width="2.800" stroke-linecap="round"/>`,
    roar: `<path d="M82 ${my - 14}Q120 ${my - 8} 158 ${my - 14}Q159 ${my + 27} 120 ${my + 28}Q81 ${my + 27} 82 ${my - 14}Z" fill="${inside}" stroke="${lips}" stroke-width="5.500" stroke-linejoin="round"/><path d="M85 ${my - 12}Q120 ${my - 6} 155 ${my - 12}Q155 ${my - 2} 151 ${my + 1}Q120 ${my + 6} 89 ${my + 1}Q85 ${my - 2} 85 ${my - 12}Z" fill="${teeth}"/><path d="M99 ${my + 20}Q120 ${my + 5} 141 ${my + 20}Q133 ${my + 26} 120 ${my + 26}Q107 ${my + 26} 99 ${my + 20}Z" fill="${tongue}"/>`,
    wobble: `<path d="M96 ${my + 1}q6 -7 12 0t12 0t12 0t12 0" fill="none" stroke="${lips}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>${lipLine(`M96 ${my + 1}q6 -7 12 0t12 0t12 0t12 0`)}`,
    pout: `<path d="M100 ${my + 6}Q120 ${my - 13} 140 ${my + 6}Q120 ${my - 1} 100 ${my + 6}Z" fill="${lipsUp}"/><path d="M103 ${my + 5}Q120 ${my - 3} 137 ${my + 5}Q140 ${my + 17} 120 ${my + 17}Q100 ${my + 17} 103 ${my + 5}Z" fill="${lipsLow}"/><ellipse cx="116" cy="${my + 9}" rx="8" ry="2.200" fill="#fff" opacity=".4"/>${lipLine(`M97 ${my + 9}Q120 ${my - 9} 143 ${my + 9}`)}<path d="M112 ${my + 22}q8 -4 16 0" fill="none" stroke="${dim}" stroke-width="2.600" stroke-linecap="round" opacity=".7"/>`,
    wail: `<path d="M88 ${my + 17}Q84 ${my - 15} 120 ${my - 15}Q156 ${my - 15} 152 ${my + 17}Q143 ${my + 8} 134 ${my + 17}Q127 ${my + 24} 120 ${my + 17}Q113 ${my + 10} 104 ${my + 17}Q96 ${my + 24} 88 ${my + 17}Z" fill="${inside}" stroke="${lips}" stroke-width="5" stroke-linejoin="round"/><path d="M99 ${my - 9}Q120 ${my - 16} 141 ${my - 9}Q139 ${my - 3} 120 ${my - 5}Q101 ${my - 3} 99 ${my - 9}Z" fill="${teeth}"/><path class="uvula" d="M117 ${my - 5}h6l-1 8a2 2 0 01-4 0z" fill="${tongue}"/>`,
    snore: `<ellipse cx="124" cy="${my + 3}" rx="13" ry="10" fill="${inside}" stroke="${lips}" stroke-width="5"/><path d="M114 ${my + 9}q10 -6 20 0q-4 4 -10 4t-10 -4z" fill="${tongue}"/><path class="drool" d="M136 ${my + 7}q5 7 3 16a4 4 0 01-7 -1q3 -7 2 -13z" fill="#bfe3ff" opacity=".9"/>`,
  };

  const full = 1 + num('full', 0) * (['flat', 'smirk', 'pout'].includes(m.mouth) ? 0.16 : 0.03),
    lipsBig = `<g transform="translate(120 ${my}) scale(${(1 + (full - 1) * 0.5).toFixed(2)} ${full.toFixed(2)}) translate(-120 ${-my})">${MOUTH[m.mouth]}</g>`;
  const beard = look.goatee
    ? `<path d="M${N(120 - j * 0.95)} ${chin - 21}Q${N(120 - j * 0.6)} ${chin - 9} ${N(120 - j * 0.3)} ${chin - 9}Q120 ${chin - 12} ${N(120 + j * 0.3)} ${chin - 9}Q${N(120 + j * 0.6)} ${chin - 9} ${N(120 + j * 0.95)} ${chin - 21}Q${N(120 + j * 0.9)} ${chin + 4} 120 ${chin + 4}T${N(120 - j * 0.95)} ${chin - 21}Z" fill="${hairC}" opacity=".72"/>`
    : '';
  const stache =
    look.stache && !['roar', 'wail'].includes(m.mouth)
      ? `<path d="M100 ${my - 9}Q110 ${my - 16} 119 ${my - 13}M121 ${my - 13}Q130 ${my - 16} 140 ${my - 9}" fill="none" stroke="${hairC}" stroke-width="3.600" stroke-linecap="round" opacity=".5"/>`
      : '';

  const lens = i => {
    const x = EX[i] - 25 + (i ? 1 : -1) * 1;
    return `M${x + 9} ${EY - 21}H${x + 41}Q${x + 51} ${EY - 21} ${x + 50} ${EY - 10}L${x + 48} ${EY + 9}Q${x + 46} ${EY + 21} ${x + 34} ${EY + 21}H${x + 16}Q${x + 4} ${EY + 21} ${x + 2} ${EY + 9}L${x} ${EY - 10}Q${x - 1} ${EY - 21} ${x + 9} ${EY - 21}Z`;
  };
  const specs =
    look.glasses && !m.shades
      ? `<g class="specs"${m.tears ? ' transform="rotate(-9 120 140) translate(0 5)"' : m.wet ? ' transform="translate(0 7)"' : ''}><path d="${lens(0)}${lens(1)}" fill="#dfefff" opacity="${m.arc ? 0.3 : 0.16}"/>${EX.map((x, i) => `<path d="M${x - 14 + i * 2} ${EY + 10}l12 -24h7l-12 24z" fill="#fff" opacity="${m.arc ? 0.6 : 0.3}"/>`).join('')}<path d="${lens(0)}${lens(1)}M115.500 ${EY - 9}Q120 ${EY - 13} 124.500 ${EY - 9}M${66} ${EY - 11}L${N(120 - w - 5)} ${EY - 6}M174 ${EY - 11}L${N(120 + w + 5)} ${EY - 6}" fill="none" stroke="#14161a" stroke-width="5.200" stroke-linejoin="round"/><path d="M${72} ${EY - 21}h34M${135} ${EY - 21}h34" stroke="#565d68" stroke-width="1.800" stroke-linecap="round"/></g>`
      : '';
  /* so far ahead that the shades come down: big square pixels */
  const px = 7,
    sh = (cells, f) =>
      `<path d="${cells.map(([x, y, n = 1]) => `M${120 + x * px} ${EY - 18 + y * px}h${n * px}v${px}h${-n * px}z`).join('')}" fill="${f}"/>`;
  const shades = m.shades
    ? `<g class="shades">${sh(
        [
          [-9, 0, 18],
          [-9, 1, 18],
          [-8, 2, 7],
          [1, 2, 7],
          [-7, 3, 6],
          [2, 3, 6],
          [-6, 4, 4],
          [3, 4, 4],
        ],
        '#0b0c10',
      )}${sh(
        [
          [-7, 1],
          [-6, 2],
          [-5, 1],
          [-4, 2],
          [2, 1],
          [3, 2],
          [4, 1],
          [5, 2],
        ],
        '#f3f6fb',
      )}</g>`
    : '';
  /* the tooth that catches the light */
  const ding = m.shades
    ? `<path class="ding" d="M143 ${my - 26}Q145 ${my - 8} 163 ${my - 6}Q145 ${my - 4} 143 ${my + 14}Q141 ${my - 4} 123 ${my - 6}Q141 ${my - 8} 143 ${my - 26}Z" fill="#fff"/>`
    : '';
  const tears = m.tears
    ? `<g class="tears">${EX.map((x, i) => {
        const s = i ? 1 : -1;
        return `<path d="M${x - 9} ${EY + 6}q9 5 18 0q${s * 5 + 3} 40 ${s * 6 + 1} 78q-10 8 -20 0q-3 -40 1 -78z" fill="#8fd0ff" opacity=".88"/><path class="run" d="M${x - 2} ${EY + 14}q${s * 3} 32 ${s * 4} 66" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="14 16" opacity=".85"/>`;
      }).join('')}</g>`
    : '';
  const extra =
    (m.sweat
      ? `<path class="sweat" d="M170 92q12 17 12 24a11 11 0 01-22 0q0 -8 10 -24z" fill="#8fd0ff"/><path d="M165 113q0 6 5 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`
      : '') +
    (m.mouth === 'snore'
      ? `<g class="bubble"><circle cx="146" cy="168" r="17" fill="#cfe9ff" opacity=".72"/><circle cx="146" cy="168" r="17" fill="none" stroke="#fff" stroke-width="1.800" opacity=".9"/><path d="M137 161q3 -5 8 -5" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round"/></g>`
      : '');
  const blush = m.blush
    ? EX.map(
        (x, i) =>
          `<ellipse cx="${x + (i ? 10 : -10)}" cy="170" rx="14" ry="8" fill="#f0605a" opacity="${N(m.blush * 0.45) || 0.2}"/>`,
      ).join('')
    : '';
  /* The headphones are set for the hair on a normal day and keep that size: it bulges out of them on a good one and
     shrinks away on a bad one. One color, and everything on them is shaded from it. */
  const kit = typeof look.phones === 'string' ? col('phones', '#262a32') : '#262a32',
    white = parseInt(kit.slice(3, 5), 16) > 140,
    kitLow = mix(kit, white ? '#46577c' : '#000000', white ? 0.42 : 0.6),
    kitLit = mix(kit, '#ffffff', white ? 0.9 : 0.5),
    normal = afroBox(1, sized(look)),
    bt = N(look.hair === 'crop' ? 41 : look.hair === 'curls' ? 11 : normal.cy - normal.ry + 4),
    bx = N(look.hair === 'crop' ? 53 : look.hair === 'curls' ? 23 : 120 - normal.rx * 0.99),
    band = `M50 140C${bx} 100 ${N(bx + 2)} ${bt} 120 ${bt}S${N(240 - bx)} 100 190 140`,
    [cy, rx, ry] = hair.box;
  const phones = look.phones
    ? `<clipPath id="${id}b"><ellipse cx="120" cy="${N(cy)}" rx="${N(rx)}" ry="${N(ry)}"/></clipPath><g clip-path="url(#${id}b)"><path d="${band}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="18" transform="translate(0 4)"/></g><path d="${band}" fill="none" stroke="${kitLow}" stroke-width="14"/><path d="${band}" fill="none" stroke="${kit}" stroke-width="${white ? 11 : 13}"/><path d="M${N(bx + 20)} 118C${N(bx + 8)} 78 ${N(bx + 18)} ${N(bt - 3)} 120 ${N(bt - 3)}" fill="none" stroke="${kitLit}" stroke-width="2.800" stroke-linecap="round" opacity=".85"/>`
    : '';
  /* big over-ear cups, leaning in toward the jaw: an arm from the band, the shell, and the cushion against the face.
     They sit higher over earrings, so those still show. */
  const cupY = look.studs ? 131 : 150;
  const cup = s => {
    const x = N(120 + s * (w + 9)),
      line = white ? ` stroke="${kitLow}" stroke-width="1.200"` : '',
      left = (from, wide) => N(s > 0 ? x + from : x - from - wide);
    return look.phones
      ? `<g transform="rotate(${s * 7} ${x} ${cupY})"><rect x="${left(-15, 13)}" y="${cupY - 23}" width="13" height="46" rx="6.500" fill="${mix(kit, white ? '#46577c' : '#000000', white ? 0.34 : 0.65)}"/><rect x="${left(-8, 24)}" y="${cupY - 27}" width="24" height="54" rx="10" fill="url(#${id}c)"${line}/><path d="M${N(x + s * 5)} ${cupY - 34}Q${N(x + s * 13)} ${cupY - 20} ${N(x + s * 9)} ${cupY - 2}" fill="none" stroke="${mix(kit, kitLow, white ? 0.35 : 0.2)}" stroke-width="6" stroke-linecap="round"/><path d="M${N(x + s * 4)} ${cupY - 33}Q${N(x + s * 11.5)} ${cupY - 20} ${N(x + s * 8)} ${cupY - 4}M${N(x - s * 1)} ${cupY - 12}v24" fill="none" stroke="${kitLit}" stroke-width="2.200" stroke-linecap="round" opacity=".8"/></g>`
      : '';
  };

  /* earrings hang below the headphones, and are drawn bigger on a small head so that they can still be seen */
  const stud = s => {
    const x = N(120 + s * (w + 5)),
      y = 165,
      q = (cls ? 9 : 6.6) * (look.studs === 'small' ? 0.78 : 1),
      star = N(q * 1.35),
      n = N(q * 0.28);
    return look.studs
      ? `<circle cx="${x}" cy="${y}" r="${q}" fill="#c3d6f0" stroke="#6f7f99" stroke-width="1.500"/><path d="M${x} ${N(y - q * 0.72)}L${N(x + q * 0.72)} ${y}L${x} ${N(y + q * 0.72)}L${N(x - q * 0.72)} ${y}Z" fill="#fff"/><path class="glint" d="M${x} ${N(y - star)}Q${N(x + n)} ${N(y - n)} ${N(x + star)} ${y}Q${N(x + n)} ${N(y + n)} ${x} ${N(y + star)}Q${N(x - n)} ${N(y + n)} ${N(x - star)} ${y}Q${N(x - n)} ${N(y - n)} ${x} ${N(y - star)}Z" fill="#fff"/>`
      : '';
  };

  return `<svg class="face ${cls}" viewBox="0 -40 240 280" data-mood="${mood}" aria-hidden="true"><defs>
<radialGradient id="${id}s" cx=".36" cy=".3" r=".82"><stop stop-color="${lit}"/><stop offset=".45" stop-color="${skin}"/><stop offset="1" stop-color="${dim}"/></radialGradient>
<radialGradient id="${id}h" gradientUnits="userSpaceOnUse" cx="84" cy="${N(60 - 50 * m.hair)}" r="${N(170 * m.hair)}"><stop stop-color="${mix(hairC, '#ffffff', 0.2)}"/><stop offset=".5" stop-color="${hairC}"/><stop offset="1" stop-color="${mix(hairC, '#000000', 0.4)}"/></radialGradient>
<radialGradient id="${id}n" cx=".4" cy=".25" r=".8"><stop stop-color="${mix(lit, '#ffffff', 0.12)}"/><stop offset="1" stop-color="${skin}" stop-opacity=".2"/></radialGradient>
<linearGradient id="${id}c" x2="1" y2="1"><stop stop-color="${mix(kit, '#ffffff', white ? 0.8 : 0.18)}"/><stop offset=".5" stop-color="${mix(kit, kitLow, 0.3)}"/><stop offset="1" stop-color="${kitLow}"/></linearGradient>
<clipPath id="${id}k"><path d="${head}"/></clipPath></defs>
<g class="hair">${hair.back}${phones}</g>${ear(-1)}${ear(1)}<path d="${head}" fill="url(#${id}s)"/><g clip-path="url(#${id}k)">${beard}${blush}</g>${stache}${lipsBig}${nose}${m.shades ? '' : eye(0) + eye(1)}${brow(0)}${brow(1)}<g class="hair">${hair.front}</g>${cup(-1)}${cup(1)}${stud(-1)}${stud(1)}${specs}${tears}${shades}${ding}${extra}</svg>`;
}
