// Small drawings for the food library: one shape, colored in for each food. The shading (#fd-ball, #fd-flat) is in index.html.
const ball = (x, y, r, c) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#fd-ball)"/>`;
const flat = d => d + d.replace(/fill="[^"]*"/, 'fill="url(#fd-flat)"');
const LEAF = '<path d="M31 14c2-7 9-9 14-7-1 6-7 10-14 7z" fill="#5d9a48"/>';
const SPECKS = [
  14, 26, 20, 17, 27, 14, 35, 17, 42, 22, 47, 31, 44, 40, 36, 47, 27, 46, 18, 42, 12, 34, 22, 26, 31, 24, 38, 29, 34,
  37, 24, 36,
];
const SHAPES = {
  round: a =>
    ball(30, 33, 21, a) + `<path d="M30 14q-1-5 2-8" stroke="#6b4a2f" stroke-width="2.4" fill="none"/>` + LEAF,
  cut: (rind, flesh) =>
    `<circle cx="30" cy="30" r="24" fill="${rind}"/><circle cx="30" cy="30" r="21" fill="#fff" opacity=".82"/><circle cx="30" cy="30" r="19" fill="${flesh}"/><path d="M30 11v38M11 30h38M16.600 16.600l26.800 26.800M43.400 16.600L16.600 43.400" stroke="#fff" stroke-width="1.8" opacity=".75"/><circle cx="30" cy="30" r="24" fill="url(#fd-flat)"/>`,
  kiwi: (skin, flesh) =>
    `<circle cx="30" cy="30" r="24" fill="${skin}"/><circle cx="30" cy="30" r="21.500" fill="${flesh}"/><ellipse cx="30" cy="30" rx="7" ry="6" fill="#f3f1cf"/>${Array.from({ length: 14 }, (_, i) => `<ellipse cx="41" cy="30" rx="2" ry="1" fill="#2b2a20" transform="rotate(${(i * 360) / 14} 30 30)"/>`).join('')}<circle cx="30" cy="30" r="24" fill="url(#fd-flat)"/>`,
  half: (skin, flesh, seed) =>
    `<g transform="rotate(24 30 30)"><ellipse cx="30" cy="30" rx="19.500" ry="25" fill="${skin}"/><ellipse cx="30" cy="30" rx="17" ry="22.500" fill="${flesh}"/>${seed ? `<ellipse cx="30" cy="33" rx="7.500" ry="9.500" fill="${seed}"/><ellipse cx="30" cy="33" rx="7.500" ry="9.500" fill="url(#fd-ball)"/>` : ''}<ellipse cx="30" cy="30" rx="19.500" ry="25" fill="url(#fd-flat)"/></g>`,
  wedge: (rind, flesh) =>
    `<g transform="rotate(-14 30 30)"><path d="M4 20a26 26 0 0052 0z" fill="${rind}"/><path d="M8.500 20a21.500 21.500 0 0043 0z" fill="#fff" opacity=".7"/><path d="M10.500 20a19.500 19.500 0 0039 0z" fill="${flesh}"/>${rind === '#3f8f46' ? '<g fill="#2b1a1c"><ellipse cx="21" cy="26" rx="1.300" ry="2"/><ellipse cx="30" cy="30" rx="1.300" ry="2"/><ellipse cx="39" cy="26" rx="1.300" ry="2"/></g>' : ''}<path d="M4 20a26 26 0 0052 0z" fill="url(#fd-flat)"/></g>`,
  straw: a =>
    `<path d="M30 55C15 47 7 33 11 23s30-10 38 0-4 24-19 32z" fill="${a}"/><path d="M30 55C15 47 7 33 11 23s30-10 38 0-4 24-19 32z" fill="url(#fd-ball)"/><g fill="#ffe2a0">${[
      [18, 27],
      [28, 25],
      [39, 26],
      [22, 35],
      [32, 34],
      [41, 34],
      [27, 43],
      [35, 42],
    ]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1" ry="1.600"/>`)
      .join(
        '',
      )}</g><path d="M30 18c-5 5-12 5-16 1 4-1 6-4 10-5-2-3-1-5 0-6 3 1 4 2 6 4 2-3 4-4 7-4 0 3-1 4-2 6 4 0 7 3 10 4-4 5-11 5-15 0z" fill="#4e9440"/>`,
  tuber: a =>
    `<g transform="rotate(-24 30 30)">${flat(`<path d="M7 31C6 19 19 14 31 15s23 5 22 17-15 14-25 14S8 43 7 31z" fill="${a}"/>`)}<g fill="#000" opacity=".2"><ellipse cx="20" cy="26" rx="2" ry="1.100"/><ellipse cx="36" cy="23" rx="2" ry="1.100"/><ellipse cx="42" cy="34" rx="2" ry="1.100"/><ellipse cx="27" cy="37" rx="2" ry="1.100"/></g></g>`,
  onion: a =>
    `<path d="M30 6c0 8 21 12 21 28 0 13-10 19-21 19S9 47 9 34C9 18 30 14 30 6z" fill="${a}"/><path d="M30 10c-7 10-10 30-3 43M30 10c7 10 10 30 3 43" stroke="#7d4f1f" stroke-width="1.300" fill="none" opacity=".4"/><path d="M30 6c0 8 21 12 21 28 0 13-10 19-21 19S9 47 9 34C9 18 30 14 30 6z" fill="url(#fd-ball)"/>`,
  bunch: a =>
    [
      [20, 18],
      [35, 15],
      [46, 25],
      [12, 30],
      [28, 28],
      [42, 39],
      [18, 42],
      [32, 44],
    ]
      .map(([x, y]) => ball(x, y, 9, a))
      .join(''),
  long: a =>
    `<path d="M13 14Q15 47 48 45" stroke="${a}" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M10.500 16Q13 49 47 48.500" stroke="#000" stroke-width="5" stroke-linecap="round" fill="none" opacity=".13"/><path d="M16.500 15Q18 41 46 41.500" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".42"/><path d="M12.500 8.500l.5 4" stroke="#6b5227" stroke-width="4.500" stroke-linecap="round"/><path d="M53 44.500l.4.100" stroke="#6b5227" stroke-width="4.500" stroke-linecap="round"/>`,
  sticks: a =>
    `<g transform="rotate(-32 30 30)" stroke-linecap="round" fill="none">${[15, 25, 35, 45].map((y, i) => `<path d="M${10 + (i % 2) * 5} ${y}h${36 - i * 2}" stroke="${a}" stroke-width="8"/><path d="M${12 + (i % 2) * 5} ${y - 2}h${32 - i * 2}" stroke="#fff" stroke-width="1.800" opacity=".4"/>`).join('')}</g>`,
  grain: a =>
    `${ball(30, 31, 23, a)}${SPECKS.map((_, i) => (i % 2 ? '' : `<ellipse cx="${SPECKS[i]}" cy="${SPECKS[i + 1]}" rx="3.400" ry="1.700" fill="${i % 4 ? '#fff' : '#000'}" opacity="${i % 4 ? 0.42 : 0.14}" transform="rotate(${(i * 47) % 180} ${SPECKS[i]} ${SPECKS[i + 1]})"/>`)).join('')}`,
  slab: a =>
    `<g transform="rotate(-20 30 30)">${flat(`<path d="M10 24q2-9 13-9h17q12 0 12 13t-14 17H20Q7 45 10 24z" fill="${a}"/>`)}<path d="M19 19l-4 20M29 17l-4 26M39 17l-4 26M48 21l-5 20" stroke="#000" stroke-width="2.400" opacity=".13" stroke-linecap="round"/></g>`,
  leaf: a =>
    [-58, 58, -18, 22]
      .map(
        r =>
          `<g transform="rotate(${r} 30 50)">${flat(`<path d="M30 52C16 38 19 17 30 7c11 10 14 31 0 45z" fill="${a}"/>`)}<path d="M30 50V16" stroke="#fff" stroke-width="1.400" opacity=".45"/></g>`,
      )
      .join(''),
  floret: a =>
    `<path d="M25 32h10l4 21q-9 4-18 0z" fill="${a}"/><path d="M25 32h10l4 21q-9 4-18 0z" fill="#fff" opacity=".45"/>${[
      [15, 28],
      [45, 28],
      [22, 17],
      [38, 17],
      [30, 27],
    ]
      .map(([x, y]) => ball(x, y, 10, a))
      .join('')}`,
  pool: a =>
    `<circle cx="30" cy="30" r="24" fill="${a}"/><circle cx="30" cy="30" r="24" fill="url(#fd-flat)"/><path d="M17 31c1-9 13-14 21-7 6 6 1 15-7 14-6-1-7-8-1-9" stroke="#fff" stroke-width="3.200" stroke-linecap="round" fill="none" opacity=".55"/>`,
  egg: () =>
    `<path d="M11 31C9 16 24 7 36 11s18 14 14 26-16 15-25 12S12 42 11 31z" fill="#fffdf6"/><path d="M11 31C9 16 24 7 36 11s18 14 14 26-16 15-25 12S12 42 11 31z" fill="url(#fd-flat)"/>${ball(32, 30, 10.5, '#f6b52c')}`,
};
export const drawing = art => {
  const [shape, ...colors] = art.split(' ');
  return `<svg class="fd" viewBox="0 0 60 60" aria-hidden="true">${SHAPES[shape](...colors)}</svg>`;
};
