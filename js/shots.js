// One photo of yourself a day, lined up with the one before. Kept large and dated, so they can become a video at
// the end. Each has a small copy for the grid; the large one is only fetched when it is opened.
import { address, cupboard, newPhotoId } from './keep.js';
import { account, photoCall, signedIn } from './store.js';

const WIDE = 1440,
  TALL = 1920;
const MOST = 1_000_000; // characters, under what the database takes
const BATCH = 30;

/* small copies, large ones, and what the database has yet to hear about */
const shelf = cupboard('prep-shots', ['small', 'large', 'todo']);
const get = (on, id) => shelf(on, 'readonly', s => s.get(id)).catch(() => null);
const put = (on, x) => shelf(on, 'readwrite', s => s.put(x));
const erase = (on, id) => shelf(on, 'readwrite', s => s.delete(id)).catch(() => {});

const urls = { small: new Map(), large: new Map() };
const asked = new Set();
let wanted = [];
let sending = null;

const show = (on, id, data) => {
  if (!urls[on].has(id)) urls[on].set(id, address(data));
  for (const i of document.querySelectorAll(`img[data-${on}="${CSS.escape(id)}"]`)) i.src = urls[on].get(id);
};
const keep = (on, id, data) => {
  put(on, { id, owner: account(), data }).catch(() => {});
  if (signedIn()) show(on, id, data);
};

/* the grid asks for many at once, so they go out together */
const ask = async () => {
  const ids = wanted.splice(0, BATCH);
  if (wanted.length) setTimeout(ask);
  const { data } = await photoCall('prep_shot_small', { p_ids: ids });
  for (const id of ids) {
    if (data?.[id]) keep('small', id, data[id]);
    asked.delete('small' + id);
  }
};
const find = async (on, id) => {
  if (asked.has(on + id)) return;
  asked.add(on + id);
  const kept = (await get(on, id))?.data;
  if (kept) {
    if (signedIn()) show(on, id, kept);
  } else if (on === 'small') {
    if (wanted.push(id) === 1) setTimeout(ask, 20);
    return;
  } else {
    const { data } = await photoCall('prep_shot', { p_id: id });
    if (data) keep(on, id, data);
  }
  asked.delete(on + id);
};
/* Its address, or nothing yet: the picture then fills in by itself when it arrives */
export const shot = (on, id) => {
  if (!urls[on].has(id)) find(on, id);
  return urls[on].get(id) || '';
};

/* The middle of a picture or of what the camera sees, always three by four, so every day has the same frame */
const cut = (source, w, h, most) => {
  const wide = Math.min(w, (h * WIDE) / TALL),
    high = (wide * TALL) / WIDE,
    scale = Math.min(1, most / wide),
    c = document.createElement('canvas');
  c.width = Math.round(wide * scale);
  c.height = Math.round(high * scale);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, (w - wide) / 2, (h - high) / 2, wide, high, 0, 0, c.width, c.height);
  return c;
};
export const fromVideo = v => cut(v, v.videoWidth, v.videoHeight, WIDE);
export async function fromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return cut(img, img.naturalWidth, img.naturalHeight, WIDE);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Saves a frame from one of the two above for a day, and gives back its id */
export async function addShot(frame, day) {
  let data = '';
  for (let q = 0.9; q > 0.3 && (!data || data.length > MOST); q -= 0.1) data = frame.toDataURL('image/jpeg', q);
  const small = cut(frame, frame.width, frame.height, 360).toDataURL('image/jpeg', 0.72),
    id = newPhotoId(),
    owner = account();
  try {
    await put('large', { id, owner, data });
    await put('small', { id, owner, data: small });
    await put('todo', { id, owner, day });
    sendShots();
  } catch {
    // This phone won't store it, so it has to reach the database now.
    const { error } = await photoCall('prep_shot_save', { p_id: id, p_day: day, p_data: data, p_small: small });
    if (error) throw new Error(error.message);
  }
  show('small', id, small);
  show('large', id, data);
  return id;
}
export async function dropShot(id) {
  for (const on of ['small', 'large']) {
    URL.revokeObjectURL(urls[on].get(id));
    urls[on].delete(id);
    await erase(on, id);
  }
  await put('todo', { id, owner: account(), gone: true }).catch(() => {});
  sendShots();
}

/* Sends what is waiting. Resolves to how many are still only on this phone. */
export const sendShots = () => (sending ??= push().finally(() => (sending = null)));
async function push() {
  const mine = async () =>
    ((await shelf('todo', 'readonly', s => s.getAll()).catch(() => [])) || []).filter(x => x.owner === account());
  let list = await mine();
  while (list.length && signedIn()) {
    for (const { id, day, gone } of list) {
      const large = !gone && (await get('large', id)),
        small = !gone && (await get('small', id));
      if (gone || (large && small)) {
        const { error, status } = gone
          ? await photoCall('prep_shot_drop', { p_id: id })
          : await photoCall('prep_shot_save', { p_id: id, p_day: day, p_data: large.data, p_small: small.data });
        /* 400 is a photo the database will never take. Anything else may work later */
        if (error && status !== 400) return list.length;
      }
      /* taken off again while it was on its way: that still has to be sent */
      const now = await get('todo', id);
      if (!!now?.gone === !!gone) await erase('todo', id);
    }
    list = await mine();
  }
  return list.length;
}

/* Signed out: nothing stays behind but photos that never got sent, for when the same person is back */
export async function forgetShots() {
  for (const on of ['small', 'large']) {
    for (const url of urls[on].values()) URL.revokeObjectURL(url);
    urls[on].clear();
  }
  const waiting = new Set((await shelf('todo', 'readonly', s => s.getAllKeys()).catch(() => [])) || []);
  for (const on of ['small', 'large'])
    for (const id of (await shelf(on, 'readonly', s => s.getAllKeys()).catch(() => [])) || [])
      if (!waiting.has(id)) await erase(on, id);
}
