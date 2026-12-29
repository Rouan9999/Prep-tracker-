// The app's only way in. It passes on sign-ins, a person's own entries and photos, and
// their crew's scores, and nothing else, so the project's API key stays here instead of in a public page.
// Who may see what is decided by the sign-in token and the rules in the database, not here.
const BASE = Deno.env.get('SUPABASE_URL')!;
const KEY: string =
  JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_ANON_KEY');
const MAX_BODY = 250_000;
const MAX_SHOT = 1_250_000; // a daily photo and its small copy

const cors = (req: Request) => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') ?? 'authorization, content-type',
  'Access-Control-Expose-Headers': 'x-supabase-api-version',
  'Access-Control-Max-Age': '86400',
});
const refuse = (req: Request, status: number, message: string) =>
  Response.json({ message }, { status, headers: cors(req) });
const count = (value: string | null, fallback: number, max: number) =>
  Math.min(max, /^\d{1,6}$/.test(value ?? '') ? Number(value) : fallback);

// The requests this door accepts, each rebuilt here instead of being copied from the caller.
function target(method: string, path: string, query: URLSearchParams): string | null {
  switch (`${method} ${path}`) {
    case 'POST /auth/v1/token': {
      const grant = query.get('grant_type');
      return grant === 'password' || grant === 'refresh_token' ? `/auth/v1/token?grant_type=${grant}` : null;
    }
    case 'POST /auth/v1/logout':
      return '/auth/v1/logout?scope=local';
    case 'GET /rest/v1/prep_entries': {
      const offset = count(query.get('offset'), 0, 999_999);
      const limit = count(query.get('limit'), 1000, 1000);
      return `/rest/v1/prep_entries?select=kind,id,data&order=kind,id&offset=${offset}&limit=${limit}`;
    }
    case 'POST /rest/v1/rpc/prep_save':
      return '/rest/v1/rpc/prep_save';
    case 'POST /rest/v1/rpc/prep_board':
      return '/rest/v1/rpc/prep_board';
    case 'POST /rest/v1/rpc/prep_photo':
      return '/rest/v1/rpc/prep_photo';
    case 'POST /rest/v1/rpc/prep_photo_save':
      return '/rest/v1/rpc/prep_photo_save';
    case 'POST /rest/v1/rpc/prep_photo_drop':
      return '/rest/v1/rpc/prep_photo_drop';
    case 'POST /rest/v1/rpc/prep_shot':
      return '/rest/v1/rpc/prep_shot';
    case 'POST /rest/v1/rpc/prep_shot_small':
      return '/rest/v1/rpc/prep_shot_small';
    case 'POST /rest/v1/rpc/prep_shot_save':
      return '/rest/v1/rpc/prep_shot_save';
    case 'POST /rest/v1/rpc/prep_shot_drop':
      return '/rest/v1/rpc/prep_shot_drop';
    case 'POST /rest/v1/rpc/prep_coach_link':
      return '/rest/v1/rpc/prep_coach_link';
    default:
      return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });

  const url = new URL(req.url);
  const path = url.pathname.replace(/^(\/functions\/v1)?\/prep(?=\/)/, '');
  const to = target(req.method, path, url.searchParams);
  if (!to) return refuse(req, 404, 'Not found');

  const headers = new Headers({ apikey: KEY, 'Content-Type': 'application/json' });
  const version = req.headers.get('x-supabase-api-version');
  if (version) headers.set('x-supabase-api-version', version);
  if (!to.startsWith('/auth/v1/token')) {
    const auth = req.headers.get('Authorization') ?? '';
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return refuse(req, 401, 'Sign in first');
    headers.set('Authorization', auth);
  }

  const body = req.method === 'POST' ? await req.text() : undefined;
  if (body && body.length > (to.endsWith('/prep_shot_save') ? MAX_SHOT : MAX_BODY))
    return refuse(req, 413, 'Too large');

  const res = await fetch(BASE + to, { method: req.method, headers, body });
  const out = new Headers(cors(req));
  for (const name of ['Content-Type', 'x-supabase-api-version']) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(res.status === 204 ? null : res.body, { status: res.status, headers: out });
});
