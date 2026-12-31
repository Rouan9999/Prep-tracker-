// The exercise library, to swap one that's taken or build a workout. What an exercise trains is read from its name in
// body.js, so the names here have to fit the rules there.
import { hits } from './body.js';

/* name, what it's done on, other names for exactly the same thing */
const MOVES = [
  ['Bench Press (Barbell)', 'barbell', 'Barbell Bench Press|Flat Bench|Bench Press|Bench'],
  ['Bench Press (Dumbbell)', 'dumbbell', 'DB Bench Press|Dumbbell Bench Press|Flat DB Press|Flat Dumbbell Press'],
  ['Chest Press (Machine)', 'machine', 'Machine Chest Press|Flat Machine Press|Seated Chest Press|Chest Press'],
  ['Chest Press (Machine Plates)', 'machine', 'Hammer Strength Press|Plate Loaded Chest Press'],
  ['Bench Press (Smith Machine)', 'smith', 'Smith Bench Press|Smith Machine Bench Press'],
  ['Incline Bench Press (Dumbbell)', 'dumbbell', 'Incline DB Press|Incline Dumbbell Press|Incline DB Bench Press'],
  ['Incline Bench Press (Barbell)', 'barbell', 'Incline Barbell Press|Incline Bench|Incline Barbell Bench Press'],
  ['Incline Chest Press (Machine)', 'machine', 'Incline Machine Press|Machine Incline Press'],
  ['Incline Bench Press (Smith Machine)', 'smith', 'Incline Smith Press|Smith Machine Incline Press'],
  ['Chest Fly (Machine)', 'machine', 'Pec Deck|Machine Fly|Pec Fly'],
  ['Cable Fly', 'cable', 'Cable Crossover|Cable Chest Fly|Chest Fly (Cable)'],
  ['Low to High Cable Fly', 'cable', 'Low Cable Fly'],
  ['High to Low Cable Fly', 'cable', 'High Cable Fly'],
  ['Chest Fly (Dumbbell)', 'dumbbell', 'Dumbbell Fly|DB Fly'],
  ['Incline Fly (Dumbbell)', 'dumbbell', 'Incline DB Fly|Incline Dumbbell Fly'],
  ['Chest Dip', 'body', 'Dips|Dip'],
  ['Push Up', 'body', 'Push-Ups'],
  ['Decline Bench Press (Barbell)', 'barbell', 'Decline Bench|Decline Barbell Press'],
  ['Decline Bench Press (Dumbbell)', 'dumbbell', 'Decline DB Press|Decline Dumbbell Press'],
  ['Decline Chest Press (Machine)', 'machine', 'Decline Machine Press'],
  ['Chest Press (Cable)', 'cable', 'Cable Chest Press|Cable Press'],

  ['Shoulder Press (Machine)', 'machine', 'Machine Shoulder Press'],
  ['Shoulder Press (Machine Plates)', 'machine', 'Plate Loaded Shoulder Press|Hammer Strength Shoulder Press'],
  ['Shoulder Press (Dumbbell)', 'dumbbell', 'DB Shoulder Press|Dumbbell Shoulder Press'],
  ['Shoulder Press (Barbell)', 'barbell', 'Overhead Press|Military Press|Barbell Shoulder Press|OHP'],
  ['Shoulder Press (Smith Machine)', 'smith', 'Smith Machine Shoulder Press|Smith Shoulder Press'],
  ['Arnold Press (Dumbbell)', 'dumbbell', 'Arnold Press'],
  ['Lateral Raise (Dumbbell)', 'dumbbell', 'DB Lateral Raise|Dumbbell Lateral Raise|Side Raise'],
  ['Lateral Raise (Machine)', 'machine', 'Machine Lateral Raise'],
  ['Lateral Raise (Cable)', 'cable', 'Cable Lateral Raise'],
  ['Leaning Lateral Raise (Cable)', 'cable', 'Leaning Cable Lateral Raise'],
  ['Upright Row (Cable)', 'cable', 'Cable Upright Row'],
  ['Upright Row (Barbell)', 'barbell', 'Upright Row|Barbell Upright Row'],
  ['Rear Delt Fly (Machine)', 'machine', 'Reverse Pec Deck|Reverse Fly Machine|Rear Delt Machine'],
  ['Rear Delt Fly (Cable)', 'cable', 'Cable Rear Delt Fly|Reverse Cable Fly'],
  ['Rear Delt Fly (Dumbbell)', 'dumbbell', 'DB Rear Delt Fly|Bent Over Rear Delt Raise|Rear Delt Raise'],
  ['Face Pull', 'cable', 'Cable Face Pull|Face Pulls'],
  ['Front Raise (Cable)', 'cable', 'Cable Front Raise'],
  ['Front Raise (Dumbbell)', 'dumbbell', 'DB Front Raise|Dumbbell Front Raise|Front Raise'],
  ['Front Raise (Plate)', 'plate', 'Plate Front Raise'],

  ['Lat Pulldown (Cable)', 'cable', 'Lat Pulldown|Cable Lat Pulldown'],
  ['Pull Up', 'body', 'Pull-Ups|Pullup'],
  ['Wide Grip Pull Up', 'body', 'Wide Pull Up'],
  ['Neutral Grip Pull Up', 'body', 'Hammer Grip Pull Up'],
  ['Chin Up', 'body', 'Chin-Ups|Chinup'],
  ['Neutral Grip Lat Pulldown', 'cable', 'Neutral Grip Pulldown'],
  ['Close Grip Lat Pulldown', 'cable', 'Close Grip Pulldown|V Bar Pulldown'],
  ['Wide Grip Lat Pulldown', 'cable', 'Wide Grip Pulldown'],
  ['Single Arm Lat Pulldown', 'cable', 'Single Arm Pulldown|One Arm Pulldown'],
  ['Lat Pulldown (Machine)', 'machine', 'Machine Lat Pulldown|Machine Pulldown|Plate Loaded Pulldown'],
  ['Straight Arm Lat Pulldown', 'cable', 'Straight Arm Pulldown|Lat Prayer|Cable Pullover'],
  ['Lat Pullover (Machine)', 'machine', 'Machine Pullover'],
  ['Pullover (Dumbbell)', 'dumbbell', 'DB Pullover|Dumbbell Pullover'],
  ['Seated Row (Machine)', 'machine', 'Machine Row|Machine Seated Row'],
  ['Seated Cable Row - V Grip (Cable)', 'cable', 'Seated Cable Row|Close Grip Cable Row|Cable Row'],
  ['Seated Cable Row - Wide Grip (Cable)', 'cable', 'Wide Grip Cable Row'],
  ['Chest Supported Row (Machine)', 'machine', 'Chest Supported Row|Chest Supported Machine Row'],
  ['Chest Supported Row (Dumbbell)', 'dumbbell', 'Incline DB Row|Seal Row|Chest Supported DB Row'],
  ['T Bar Row', 'plate', 'T-Bar Rows|Landmine Row'],
  ['High Row (Machine)', 'machine', 'Machine High Row|Hammer Strength High Row'],
  ['Low Row (Machine)', 'machine', 'Machine Low Row|Hammer Strength Low Row'],
  ['Single Arm Row (Dumbbell)', 'dumbbell', 'DB Row|Dumbbell Row|One Arm Dumbbell Row|Single Arm DB Row'],
  ['Single Arm Row (Cable)', 'cable', 'Single Arm Cable Row|Single Arm Lat Row'],
  ['Bent Over Row (Barbell)', 'barbell', 'Barbell Row|Bent Over Row'],
  ['Pendlay Row (Barbell)', 'barbell', 'Pendlay Row'],
  ['Row (Smith Machine)', 'smith', 'Smith Machine Row|Smith Row'],
  ['Inverted Row', 'body', 'Body Row'],
  ['Shrug (Dumbbell)', 'dumbbell', 'DB Shrug|Dumbbell Shrug'],
  ['Shrug (Barbell)', 'barbell', 'Barbell Shrug|Shrugs'],
  ['Shrug (Machine)', 'machine', 'Machine Shrug'],
  ['Back Extension', 'body', 'Hyperextension|45 Degree Back Extension'],
  ['Back Extension (Machine)', 'machine', 'Machine Back Extension'],
  ['Deadlift (Barbell)', 'barbell', 'Deadlift|Conventional Deadlift'],
  ['Deadlift (Trap Bar)', 'barbell', 'Trap Bar Deadlift'],
  ['Rack Pull (Barbell)', 'barbell', 'Rack Pull'],

  ['Bicep Curl (Dumbbell)', 'dumbbell', 'DB Curl|Dumbbell Curl|DB Bicep Curl'],
  ['Bicep Curl (EZ Bar)', 'barbell', 'EZ Bar Curl'],
  ['Bicep Curl (Barbell)', 'barbell', 'Barbell Curl'],
  ['Bicep Curl (Cable)', 'cable', 'Cable Curl|Cable Bicep Curl'],
  ['Bicep Curl (Machine)', 'machine', 'Machine Curl|Machine Bicep Curl'],
  ['Preacher Curl (Machine)', 'machine', 'Machine Preacher Curl'],
  ['Preacher Curl (Dumbbell)', 'dumbbell', 'DB Preacher Curl|Dumbbell Preacher Curl'],
  ['Preacher Curl (EZ Bar)', 'barbell', 'EZ Bar Preacher Curl|Barbell Preacher Curl'],
  ['Preacher Curl (Cable)', 'cable', 'Cable Preacher Curl'],
  ['Incline Curl (Dumbbell)', 'dumbbell', 'Incline DB Curl|Incline Dumbbell Curl'],
  ['Bayesian Curl (Cable)', 'cable', 'Bayesian Curl|Behind the Back Cable Curl'],
  ['Hammer Curl (Dumbbell)', 'dumbbell', 'DB Hammer Curl|Dumbbell Hammer Curl|Hammer Curl'],
  ['Hammer Curl (Cable)', 'cable', 'Rope Hammer Curl|Cable Hammer Curl'],
  ['Cross Body Hammer Curl (Dumbbell)', 'dumbbell', 'Cross Body Hammer Curl'],
  ['Concentration Curl (Dumbbell)', 'dumbbell', 'Concentration Curl'],
  ['Spider Curl (Dumbbell)', 'dumbbell', 'Spider Curl'],
  ['Reverse Curl (EZ Bar)', 'barbell', 'Reverse Curl|Reverse Curl (Barbell)'],
  ['Reverse Curl (Cable)', 'cable', 'Cable Reverse Curl'],
  ['Wrist Curl (Dumbbell)', 'dumbbell', 'Wrist Curl|DB Wrist Curl'],
  ['Farmer’s Walk (Dumbbell)', 'dumbbell', 'Farmers Walk|Farmer Carry'],

  ['Triceps Pushdown', 'cable', 'Tricep Pushdown|Cable Pushdown|Pushdown|Tricep Bar Pushdown'],
  ['Triceps Rope Pushdown', 'cable', 'Tricep Rope Pushdown|Rope Pushdown'],
  ['Single Arm Triceps Pushdown (Cable)', 'cable', 'Single Arm Cable Tricep Extension|Single Arm Pushdown'],
  [
    'Overhead Triceps Extension (Cable)',
    'cable',
    'Overhead Tricep Extension|Overhead Cable Extension|Overhead Rope Extension',
  ],
  ['Overhead Triceps Extension (Dumbbell)', 'dumbbell', 'Overhead DB Extension|Dumbbell Overhead Extension'],
  ['Skull Crusher (EZ Bar)', 'barbell', 'Skull Crushers|Skullcrusher|Lying Tricep Extension'],
  ['Skull Crusher (Dumbbell)', 'dumbbell', 'DB Skull Crusher|Dumbbell Skull Crusher'],
  ['Triceps Extension (Machine)', 'machine', 'Machine Tricep Extension|Tricep Machine'],
  ['Triceps Dip', 'body', 'Tricep Dips'],
  ['Seated Dip (Machine)', 'machine', 'Dip Machine|Machine Dip|Seated Dip'],
  ['Close Grip Bench Press (Barbell)', 'barbell', 'Close Grip Bench Press|Close Grip Bench'],
  ['Close Grip Bench Press (Smith Machine)', 'smith', 'Smith Close Grip Bench Press'],
  ['JM Press (Smith Machine)', 'smith', 'JM Press'],
  ['Triceps Kickback (Cable)', 'cable', 'Cable Tricep Kickback'],
  ['Triceps Kickback (Dumbbell)', 'dumbbell', 'DB Tricep Kickback|Tricep Kickback'],
  ['Bench Dip', 'body', 'Bench Dips'],
  ['Close Grip Push Up', 'body', 'Diamond Push Up'],

  ['Leg Press (Machine)', 'machine', 'Leg Press'],
  ['Hack Squat (Machine)', 'machine', 'Hack Squat|Machine Hack Squat'],
  ['Leg Extension (Machine)', 'machine', 'Leg Extension|Leg Extensions'],
  ['Squat (Smith Machine)', 'smith', 'Smith Machine Squat|Smith Squat'],
  ['Squat (Barbell)', 'barbell', 'Back Squat|Barbell Squat|Squat|Barbell Back Squat'],
  ['Bulgarian Split Squat (Dumbbell)', 'dumbbell', 'Bulgarian Split Squat (DB)|Bulgarian Split Squat|Bulgarians'],
  ['Bulgarian Split Squat (Smith Machine)', 'smith', 'Smith Bulgarian Split Squat'],
  ['Single Leg Press (Machine)', 'machine', 'Single Leg Press'],
  ['Single Leg Extension (Machine)', 'machine', 'Single Leg Extension'],
  ['Pendulum Squat (Machine)', 'machine', 'Pendulum Squat'],
  ['Belt Squat (Machine)', 'machine', 'Belt Squat'],
  ['V Squat (Machine)', 'machine', 'V Squat'],
  ['Front Squat (Barbell)', 'barbell', 'Front Squat'],
  ['Goblet Squat (Dumbbell)', 'dumbbell', 'Goblet Squat'],
  ['Walking Lunge (Dumbbell)', 'dumbbell', 'Walking Lunge|Walking Lunges'],
  ['Reverse Lunge (Dumbbell)', 'dumbbell', 'Reverse Lunge|DB Reverse Lunge'],
  ['Reverse Lunge (Smith Machine)', 'smith', 'Smith Reverse Lunge'],
  ['Step Up (Dumbbell)', 'dumbbell', 'Step Up|DB Step Up'],
  ['Sissy Squat', 'body', ''],

  ['Seated Leg Curl (Machine)', 'machine', 'Seated Hamstring Curl|Seated Leg Curl'],
  ['Lying Leg Curl (Machine)', 'machine', 'Lying Hamstring Curl|Lying Leg Curl'],
  ['Standing Leg Curl (Machine)', 'machine', 'Standing Leg Curl|Single Leg Curl'],
  ['Romanian Deadlift (Barbell)', 'barbell', 'RDL|Barbell RDL|Romanian Deadlift'],
  ['Romanian Deadlift (Dumbbell)', 'dumbbell', 'DB RDL|Dumbbell RDL'],
  ['Romanian Deadlift (Smith Machine)', 'smith', 'Smith Machine RDL|Smith RDL'],
  ['Single Leg Romanian Deadlift (Dumbbell)', 'dumbbell', 'Single Leg RDL'],
  ['Stiff Leg Deadlift (Barbell)', 'barbell', 'Stiff Leg Deadlift|SLDL'],
  ['Good Morning (Barbell)', 'barbell', 'Good Morning|Good Mornings'],
  ['Glute Ham Raise', 'body', 'GHR'],
  ['Nordic Curl', 'body', 'Nordic Hamstring Curl'],

  ['Hip Thrust (Barbell)', 'barbell', 'Hip Thrust|Barbell Hip Thrust'],
  ['Hip Thrust (Machine)', 'machine', 'Machine Hip Thrust|Glute Drive'],
  ['Hip Thrust (Smith Machine)', 'smith', 'Smith Hip Thrust|Smith Machine Hip Thrust'],
  ['Hip Abduction (Machine)', 'machine', 'Abductor Machine|Abductor|Hip Abductor'],
  ['Hip Adduction (Machine)', 'machine', 'Adductor Machine|Adductor|Hip Adductor'],
  ['Glute Kickback (Machine)', 'machine', 'Machine Glute Kickback|Glute Machine'],
  ['Glute Kickback (Cable)', 'cable', 'Cable Kickback|Cable Glute Kickback'],
  ['Cable Pull Through', 'cable', 'Pull Through'],
  ['Glute Bridge', 'body', ''],

  ['Standing Calf Raise (Machine)', 'machine', 'Standing Calf Raise|Machine Calf Raise'],
  ['Seated Calf Raise (Machine)', 'machine', 'Seated Calf Raise'],
  ['Calf Press (Leg Press)', 'machine', 'Leg Press Calf Raise|Calf Press'],
  ['Calf Raise (Smith Machine)', 'smith', 'Smith Calf Raise|Smith Machine Calf Raise'],
  ['Calf Raise (Dumbbell)', 'dumbbell', 'DB Calf Raise|Single Leg Calf Raise'],

  ['Crunch (Machine)', 'machine', 'Machine Crunch|Ab Machine|Abdominal Crunch'],
  ['Cable Crunch', 'cable', 'Rope Crunch|Kneeling Cable Crunch|Crunch (Cable)'],
  ['Hanging Leg Raise', 'body', 'Hanging Leg Raises'],
  ['Roman Chair Leg Raise', 'body', 'Captains Chair Leg Raise'],
  ['Hanging Knee Raise', 'body', 'Knee Raise'],
  ['Lying Leg Raise', 'body', 'Leg Raise'],
  ['Decline Crunch', 'body', 'Decline Sit Up'],
  ['Crunch', 'body', 'Crunches'],
  ['Sit Up', 'body', 'Sit-Ups'],
  ['Ab Wheel', 'body', 'Ab Rollout|Ab Roller'],
  ['Plank', 'body', ''],
  ['Russian Twist', 'body', ''],
  ['Cable Wood Chop', 'cable', 'Woodchopper'],
  ['Torso Rotation (Machine)', 'machine', 'Torso Twist Machine'],
];

export const KITS = {
  machine: 'Machines',
  cable: 'Cables',
  dumbbell: 'Dumbbells',
  barbell: 'Barbells',
  smith: 'Smith machine',
  body: 'Bodyweight',
};
export const PLACES = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes and hips',
  calves: 'Calves',
  abs: 'Abs',
};
const PLACE = {
  lats: 'back',
  'upper back': 'back',
  'lower back': 'back',
  traps: 'back',
  'front delts': 'shoulders',
  'side delts': 'shoulders',
  'rear delts': 'shoulders',
  forearms: 'biceps',
  adductors: 'glutes',
};
const place = m => PLACE[m] || m;

/* Assisted pull-ups and dips are the same exercise with help, switched on and off set by set. A plan may still name
   them "Pull Up (Assisted)", which starts them with help */
export const canHelp = n =>
  /assisted/i.test(n) ||
  (/pull.?ups?\b|chin.?ups?\b|muscle.?up|\bdips?\b/i.test(n) && !/machine|bench|seated/i.test(n));
export const helped = n => /assisted/i.test(n);
export const nice = n =>
  String(n ?? '')
    .replace(/\s*\(\s*assisted\s*\)|\bassisted\s+|[\s,-]+assisted\b/gi, '')
    .trim() || String(n ?? '');

const flat = n =>
  nice(n)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const known = new Map();
export const moves = MOVES.map(([name, kit, also]) => {
  const x = { id: flat(name), name, kit, also: also ? also.split('|') : [] };
  for (const n of [name, ...x.also]) known.set(flat(n), x.id);
  return x;
});
/* one key for every name an exercise goes by, so its history follows it */
const keys = new Map();
export const keyOf = n => {
  if (!keys.has(n)) keys.set(n, known.get(flat(n)) || flat(n));
  return keys.get(n);
};

/* what someone's own exercise is done on, as far as its name says */
const KIT = [
  [/smith/i, 'smith'],
  [/cable|rope|pull.?down|push.?down|crossover/i, 'cable'],
  [/machine|pec deck|leg press|leg extension|leg curl|hamstring curl/i, 'machine'],
  [/dumbbell|\bdbs?\b/i, 'dumbbell'],
  [/barbell|\bbb\b|\bez\b/i, 'barbell'],
  [/pull.?up|push.?up|chin.?up|\bdips?\b|leg raise/i, 'body'],
];
/* the library, with exercises going by the names in `own` where someone already uses one, and their own ones added */
export const shelfOf = own => {
  const mine = new Map();
  for (const n of own) if (n && !mine.has(keyOf(n))) mine.set(keyOf(n), n);
  const out = moves.map(x => ({ ...x, name: mine.get(x.id) || x.name, base: x.name, yours: mine.has(x.id) }));
  for (const [id, name] of mine)
    if (!moves.some(x => x.id === id))
      out.push({ id, name, base: name, kit: KIT.find(([r]) => r.test(name))?.[1] || '', also: [], yours: true });
  return out;
};
export const inPlace = (x, p) => {
  const [a, b] = hits(x.base);
  return a.some(m => place(m) === p) || (p === 'triceps' && /dip/i.test(x.base) && b.includes('triceps'));
};
/* how good a stand-in b is for a: the same main muscles first, then the ones that help, then how it moves */
const HOW = [
  /press|bench|dip|push.?up/i,
  /fly|flye|pec deck|crossover/i,
  /row/i,
  /pull.?(up|down)|\bchin/i,
  /curl/i,
  /raise/i,
];
const like = (a, b) => {
  const [p, q] = hits(a),
    [r, s] = hits(b),
    both = (x, y) => x.filter(m => y.includes(m)).length,
    main = both(p, r);
  if (!main && !both(p, s)) return 0;
  return (
    (main ? 10 + (4 * main) / Math.max(p.length, r.length) : 4) +
    both(q, s) +
    (HOW.some(h => h.test(a) && h.test(b)) ? 3 : 0)
  );
};
/* the same move on other equipment comes first: what's in the parentheses is all that differs */
const plain = n => keyOf(n.replace(/\s*\(.*\)/, ''));
export const standIns = (name, list) =>
  list
    .filter(x => x.id !== keyOf(name))
    .map(x => [like(name, x.base) + (x.yours ? 0.5 : 0) + (plain(x.base) === plain(name) ? 20 : 0), x])
    .filter(([n]) => n >= 4)
    .sort((a, b) => b[0] - a[0])
    .map(([, x]) => x);

const word = w => (w === 'db' ? 'dumbbell' : w === 'bb' ? 'barbell' : w.length > 3 ? w.replace(/([^s])s$/, '$1') : w);
const split = t =>
  t
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(word);
export const findMoves = (q, list) => {
  const typed = split(q),
    whole = typed.join(' ');
  if (!typed.length) return [];
  return list
    .map(x => {
      const names = [x.name, x.base, ...x.also].map(n => split(n).join(' ')),
        all = [
          ...names.join(' ').split(' '),
          ...split((KITS[x.kit] || '') + (canHelp(x.base) ? ' assisted ' : ' ') + hits(x.base)[0].map(place).join(' ')),
        ];
      if (!typed.every(t => all.some(w => w.startsWith(t)))) return null;
      return [names.some(n => n === whole) ? 0 : names.some(n => n.startsWith(whole)) ? 1 : 2, x];
    })
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0])
    .map(([, x]) => x);
};
