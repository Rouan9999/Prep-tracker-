// The door for an outside coach, such as ChatGPT: a small MCP server that reaches one person's prep and nothing else.
// Who that is follows from the key in the address, which the person makes in the app and can turn off there.
// Everything it reads or changes goes through prep_coach_call in the database, so that is the whole of what it can do.
const BASE = Deno.env.get('SUPABASE_URL')!;
const KEY: string =
  JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_ANON_KEY');
const MAX_BODY = 100_000;
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS = `You coach one natural physique competitor. Their prep tracker app writes everything here, and this is all you can reach.
Call get_report before you say anything about their progress, food, training or plan. Never ask them to paste a report and never guess a number.
Empty or missing means it was not logged, which is not the same as zero. Today is not over yet, so don't judge today's totals.
Feeling is their own rating of the day: 1 rough, 2 low, 3 OK, 4 good, 5 great. session_rating is how a workout went, 1 to 10. For intensity_pct_of_best, 100 matches their best so far.
Assisted sets show the pounds the machine takes off, so less is stronger.
Check-in is every Monday morning. check_in in the report says if it is today. On that day ask for front, side and back photos and for videos of lifts or posing, go over the last full week and the feeling ratings, and only then decide on changes.
Before you change the plan, say what you want to change and why, and wait for a yes. Changes show up in their app. Each one has a number and can be undone.`;

const why = { type: 'string', description: 'The reason, in one sentence. It is kept with the change.' };
const int = (description: string) => ({ type: 'integer', description });
const reads = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const writes = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const shape = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const TOOLS = [
  {
    name: 'get_report',
    title: 'Get the full report',
    description:
      'Everything about the person you coach: what stands out (cheat meals, missed workouts, lifts going down, rough days, notes), when check-in is, targets, weeks, days, every meal, every workout with its sets, best lifts, the current plan and your last changes. Use this first in every chat.',
    inputSchema: shape({ days: int('How many days back, 1 to 120. 14 when left out.') }),
    annotations: { title: 'Get the full report', ...reads },
  },
  {
    name: 'look_up',
    title: 'Look something up',
    description:
      'Details from further back than the report: days, weeks, meals, workouts, sets (every single set), lift_history (each lift next to the time before), lifts (last and best of each), plan, targets.',
    inputSchema: shape(
      {
        what: {
          type: 'string',
          enum: ['days', 'weeks', 'meals', 'workouts', 'sets', 'lift_history', 'lifts', 'plan', 'targets'],
        },
        from: { type: 'string', description: 'First day, YYYY-MM-DD' },
        to: { type: 'string', description: 'Last day, YYYY-MM-DD' },
        exercise: { type: 'string', description: 'Part of an exercise name, for sets, lift_history, lifts and plan' },
      },
      ['what'],
    ),
    annotations: { title: 'Look something up', ...reads },
  },
  {
    name: 'set_targets',
    title: 'Change targets',
    description:
      'Changes daily targets. Food goes one kind of day at a time, with calories, protein, carbs and fat that add up. Steps, water and cardio can change on their own. Leave out what stays the same. No day goes under 1,600 calories.',
    inputSchema: shape(
      {
        why,
        day: { type: 'string', enum: ['training', 'rest'], description: 'Which kind of day the food is for' },
        calories: int('Calories a day'),
        protein: int('Grams'),
        carbs: int('Grams'),
        fat: int('Grams'),
        steps: int('Steps a day'),
        water_oz: int('Ounces a day'),
        cardio_sessions: int('Sessions a week, 0 to 7'),
        cardio_minutes: int('Minutes a session'),
        cardio_rest_day_minutes: int('Minutes a session on rest days'),
      },
      ['why'],
    ),
    annotations: { title: 'Change targets', ...writes },
  },
  {
    name: 'swap_exercise',
    title: 'Swap an exercise',
    description: 'Puts one exercise in the place of another, from now on, with the same sets.',
    inputSchema: shape(
      {
        why,
        workout: { type: 'string', description: 'As the plan names it, such as push' },
        old_exercise: { type: 'string' },
        new_exercise: { type: 'string', description: 'Name with equipment, such as Lateral Raise (Cable)' },
      },
      ['why', 'workout', 'old_exercise', 'new_exercise'],
    ),
    annotations: { title: 'Swap an exercise', ...writes },
  },
  {
    name: 'set_workout',
    title: 'Rewrite a workout',
    description:
      'Replaces the whole exercise list of one workout, in order, or makes a new workout. Send every exercise that should stay. An exercise that keeps its name keeps its history.',
    inputSchema: shape(
      {
        why,
        workout: { type: 'string' },
        title: { type: 'string' },
        exercises: {
          type: 'array',
          minItems: 1,
          maxItems: 20,
          items: shape(
            {
              name: { type: 'string' },
              sets: {
                type: 'array',
                items: { type: 'string' },
                description: 'Rep target of each set, such as ["6-8", "8-10"]',
              },
              note: { type: 'string' },
            },
            ['name', 'sets'],
          ),
        },
      },
      ['why', 'workout', 'exercises'],
    ),
    annotations: { title: 'Rewrite a workout', ...writes },
  },
  {
    name: 'set_day',
    title: 'Change a day of the split',
    description: 'Sets which workout falls on a weekday, or makes it a rest day.',
    inputSchema: shape(
      {
        why,
        weekday: { type: 'string', enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] },
        workout: { type: 'string', description: 'A workout from the plan, or rest' },
      },
      ['why', 'weekday', 'workout'],
    ),
    annotations: { title: 'Change a day of the split', ...writes },
  },
  {
    name: 'undo_change',
    title: 'Undo a change',
    description: 'Takes back one of your changes by its number, as your_last_changes in the report lists them.',
    inputSchema: shape({ change_id: int('The number of the change') }, ['change_id']),
    annotations: { title: 'Undo a change', ...writes },
  },
];

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> };

// null: no such key
async function ask(key: string, tool?: string, args?: unknown) {
  const res = await fetch(`${BASE}/rest/v1/rpc/prep_coach_call`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: key, ...(tool ? { p_tool: tool, p_args: args ?? {} } : {}) }),
  });
  if (!res.ok) {
    console.error('prep_coach_call', res.status, (await res.text()).slice(0, 300));
    return { error: 'The tracker did not answer. Try again in a minute.' };
  }
  return (await res.json()) as { result?: unknown; error?: string } | null;
}

async function answer(key: string, { id, method, params }: Message) {
  const result = (value: unknown) => ({ jsonrpc: '2.0', id, result: value });
  const wrong = (code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  switch (method) {
    case 'initialize':
      return result({
        protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params!.protocolVersion : VERSIONS[1],
        capabilities: { tools: {} },
        serverInfo: { name: 'prep-tracker', title: 'Prep tracker', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return result({});
    case 'tools/list':
      return result({ tools: TOOLS });
    case 'tools/call': {
      if (!TOOLS.some(t => t.name === params?.name)) return wrong(-32602, `There is no tool called ${params?.name}`);
      const out = await ask(key, params!.name, params!.arguments);
      const text = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));
      return result(
        !out || out.error
          ? { content: [{ type: 'text', text: out?.error ?? 'This link was turned off.' }], isError: true }
          : { content: [{ type: 'text', text: text(out.result) }] },
      );
    }
    default:
      return wrong(-32601, 'Not something this server does');
  }
}

Deno.serve(async (req: Request) => {
  const key = new URL(req.url).pathname.match(/\/coach\/([0-9a-f]{64})(?:\/mcp)?\/?$/)?.[1];
  if (!key) return new Response('Not found', { status: 404 });
  if (req.method !== 'POST') return new Response('Use POST', { status: 405, headers: { Allow: 'POST' } });

  const text = await req.text();
  if (text.length > MAX_BODY) return new Response('Too large', { status: 413 });
  let body: Message | Message[];
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not JSON' } }, { status: 400 });
  }
  if (!(await ask(key))) return new Response('Not found', { status: 404 });

  // messages without an id want no answer
  const asked = (Array.isArray(body) ? body.slice(0, 20) : [body]).filter(m => m?.method && m.id !== undefined);
  if (!asked.length) return new Response(null, { status: 202 });
  const done = [];
  for (const m of asked) done.push(await answer(key, m));
  const out = Array.isArray(body) ? done : done[0];

  const accept = req.headers.get('Accept') ?? '';
  return accept.includes('text/event-stream') && !accept.includes('application/json')
    ? new Response(`event: message\ndata: ${JSON.stringify(out)}\n\n`, {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    : Response.json(out);
});
