// Saved data. Every change is a small patch, kept on this phone until the database confirms it,
// and everything already loaded is cached so the app opens at once, with or without a signal.
import { API_URL } from './config.js';

const KINDS = ['days', 'logs', 'plan', 'settings'];
const AUTH_KEY = 'prep-auth';
const PENDING_KEY = 'prep-pending-v1';
const CACHE_KEY = 'prep-cache-v1';
const PAGE = 1000;

export const has = v => v !== null && v !== undefined && v !== '';
const isObject = v => v && typeof v === 'object' && !Array.isArray(v);
export const merge = (base, patch) => {
  const out = { ...(base || {}) };
  for (const key in patch) {
    out[key] = isObject(patch[key]) ? merge(isObject(out[key]) ? out[key] : {}, patch[key]) : patch[key];
  }
  return out;
};

const readLocal = key => {
  try {
    return JSON.parse(localStorage.getItem(key)) || null;
  } catch {
    return null;
  }
};
const writeLocal = (key, value) => {
  try {
    value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the app still works, it just can't keep a copy.
  }
};

// The only answers that mean the sign-in itself is over.
const ENDED =
  /refresh_token_(not_found|already_used)|session_(not_found|expired)|user_(not_found|banned)|validation_failed/;

// The function behind API_URL adds the project's real key, so none is needed or sent from here.
const send = async (url, options = {}) => {
  const headers = new Headers(options.headers);
  headers.delete('apikey');
  const res = await fetch(url, { ...options, headers });
  // The library signs the phone out when renewing a sign-in fails for any reason but a lost connection.
  // A crash or a rate limit passes, so report those the same way and it tries again later.
  if (res.ok || !String(url).includes('grant_type=refresh_token')) return res;
  return ENDED.test(await res.clone().text()) ? res : new Response('{}', { status: 503 });
};
const client = window.supabase.createClient(API_URL, 'none', {
  auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: send },
});

const empty = () => ({ days: {}, logs: {}, plan: {}, settings: {} });
let server = empty();
let board = null; // the crew's daily scores, as the database worked them out
let owner = null; // the account the cached data belongs to
let loaded = false; // there is something to show, from the cache or the database
let pending = readLocal(PENDING_KEY) || {};
let flying = {};
let flushing = false;
let loading = null;
let saves = 0;
let wait = 1000;
let timer = 0;
let lastLoad = 0;
let onChange = () => {};
let onStatus = () => {};
let onScores = () => {};

const keepPending = () => {
  const all = { ...flying };
  for (const path in pending) all[path] = merge(all[path], pending[path]);
  writeLocal(PENDING_KEY, Object.keys(all).length ? all : null);
};
const keepCache = () => writeLocal(CACHE_KEY, { owner, server, board });

export const signedIn = () => !!readLocal(AUTH_KEY);
export const isLoaded = () => loaded;
export const scores = () => board;
export const account = () => owner;
export const unsaved = () => Object.keys(pending).length + Object.keys(flying).length;
export const email = () => readLocal(AUTH_KEY)?.user?.email || '';

export const doc = (kind, id) => {
  const path = kind + '/' + id;
  let value = server[kind][id];
  if (flying[path]) value = merge(value, flying[path]);
  if (pending[path]) value = merge(value, pending[path]);
  return value || {};
};
export const ids = kind => {
  const waiting = Object.keys({ ...flying, ...pending })
    .filter(path => path.startsWith(kind + '/'))
    .map(path => path.slice(kind.length + 1));
  return [...new Set([...Object.keys(server[kind]), ...waiting])].sort();
};

export const save = (path, patch) => {
  pending[path] = merge(pending[path], patch);
  keepPending();
  clearTimeout(timer);
  timer = setTimeout(flush, 700);
};

const isAuthError = (error, status) => status === 401 || /^PGRST30[0-3]$/.test(error?.code || '');

export async function flush() {
  if (flushing || !signedIn()) return;
  flushing = true;
  clearTimeout(timer);
  const before = saves;
  try {
    while (Object.keys(pending).length) {
      const path = Object.keys(pending)[0];
      const [kind, id] = path.split('/');
      flying[path] = pending[path];
      delete pending[path];
      const { data, error, status } = await client.rpc('prep_save', {
        p_kind: kind,
        p_id: id,
        p_patch: flying[path],
      });
      if (error) {
        pending[path] = merge(flying[path], pending[path]);
        delete flying[path];
        keepPending();
        throw Object.assign(new Error(error.message), { auth: isAuthError(error, status) });
      }
      saves++;
      server[kind][id] = data;
      delete flying[path];
      keepPending();
      keepCache();
      wait = 1000;
      onStatus('');
    }
  } catch (error) {
    if (error.auth) {
      await client.auth.refreshSession();
      if (!signedIn()) return;
    }
    onStatus('Not saved yet. Kept on this phone, retrying.');
    wait = Math.min(wait * 2, 30000);
    timer = setTimeout(flush, wait);
  } finally {
    flushing = false;
    if (saves > before) loadScores();
  }
}

// Scores are worked out in the database, so both people always see the same numbers.
export async function loadScores() {
  if (!signedIn()) return;
  const whose = owner;
  const { data, error } = await client.rpc('prep_board');
  if (error || whose !== owner || JSON.stringify(data) === JSON.stringify(board)) return;
  board = data;
  keepCache();
  onScores();
}

// Photos are too big to travel with the entries, so each has its own request. Resolves to {data, error, status}.
export const photoCall = async (name, args) =>
  signedIn() ? client.rpc(name, args) : { data: null, error: { message: 'Signed out' }, status: 401 };

async function fetchAll() {
  const next = empty();
  for (let from = 0; ; from += PAGE) {
    const { data, error, status } = await client
      .from('prep_entries')
      .select('kind,id,data')
      .order('kind')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw Object.assign(new Error(error.message), { auth: isAuthError(error, status) });
    for (const row of data) if (KINDS.includes(row.kind)) next[row.kind][row.id] = row.data;
    if (data.length < PAGE) return next;
  }
}

export function load() {
  if (loading || !signedIn()) return loading;
  loading = pull()
    .finally(() => (loading = null))
    .then(changed => changed && onChange());
  return loading;
}

// Brings in the latest copy. Resolves to whether anything on screen may have changed.
async function pull() {
  try {
    let next, before;
    do {
      before = saves;
      next = await fetchAll();
    } while (before !== saves); // something was saved meanwhile, so this copy may be older
    if (!signedIn()) return false;
    const changed = !loaded || JSON.stringify(next) !== JSON.stringify(server);
    lastLoad = Date.now();
    server = next;
    loaded = true;
    keepCache();
    if (!unsaved()) onStatus('');
    loadScores();
    return changed;
  } catch (error) {
    if (error.auth) await client.auth.refreshSession();
    if (signedIn() && !loaded) {
      onStatus('Can’t reach your log yet. Still trying.');
      setTimeout(load, 4000);
    }
    return false;
  }
}

export const refresh = () => {
  flush();
  if (Date.now() - lastLoad > 15000) load();
};

// Asks the phone not to clear this app's storage, where the sign-in lives, when space runs low.
const keepStorage = () => navigator.storage?.persist?.().catch(() => {});

export async function signIn(address, password) {
  const { data, error } = await client.auth.signInWithPassword({ email: address.trim(), password });
  if (error) {
    if (error.code === 'invalid_credentials') return 'That email or password isn’t right.';
    if (error.status === 429) return 'Too many tries. Wait a few minutes, then try again.';
    return 'Can’t connect right now. Check your internet and try again.';
  }
  if (owner !== data.user.id) {
    server = empty();
    board = null;
    loaded = false;
    owner = data.user.id;
  }
  keepStorage();
  onChange();
  flush();
  load();
  return '';
}

// Returns a message instead of signing out while entries still exist only on this phone.
export async function signOut() {
  await flush();
  if (unsaved()) return 'Some entries aren’t saved yet. Connect to the internet, then try again.';
  await client.auth.signOut({ scope: 'local' });
  return '';
}

export function start(callbacks) {
  onChange = callbacks.onChange;
  onStatus = callbacks.onStatus;
  onScores = callbacks.onScores;
  const cache = readLocal(CACHE_KEY);
  if (cache?.server && signedIn() && cache.owner === readLocal(AUTH_KEY)?.user?.id) {
    server = { ...empty(), ...cache.server };
    board = cache.board || null;
    owner = cache.owner;
    loaded = true;
  }
  owner ??= readLocal(AUTH_KEY)?.user?.id || null;
  if (signedIn()) keepStorage();
  client.auth.onAuthStateChange(event => {
    if (event !== 'SIGNED_OUT') return;
    server = empty();
    board = null;
    loaded = false;
    writeLocal(CACHE_KEY, null);
    setTimeout(onChange);
  });
  flush();
  load();
  addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => (document.hidden ? flush() : refresh()));
  setInterval(() => document.hidden || refresh(), 120000);
}
