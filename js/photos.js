// Photos of meals. Each one is shrunk, kept on this phone, and sent on its own when there is a signal,
// so the entries stay small and the app opens at once. Another phone fetches a photo the first time it shows it.
import { account, photoCall, signedIn } from './store.js';

const SIDE = 800; // pixels, square: they are only ever shown on a round plate
const MOST = 220_000; // characters, under what the database takes

const urls = new Map();
const asked = new Set();
let opened = null;
let sending = null;

const open = () =>
  (opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('prep-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opened = null;
      reject(req.error);
    };
  }));
const run = async (mode, work) => {
  const t = (await open()).transaction('photos', mode),
    req = work(t.objectStore('photos'));
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
};
const all = () => run('readonly', s => s.getAll());
const get = id => run('readonly', s => s.get(id));
const put = photo => run('readwrite', s => s.put(photo));
const erase = id => run('readwrite', s => s.delete(id));

const show = (id, data) => {
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0));
  urls.set(id, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
  for (const i of document.querySelectorAll(`img[data-img="${CSS.escape(id)}"]`)) i.src = urls.get(id);
};
const find = async id => {
  if (asked.has(id)) return;
  asked.add(id);
  try {
    let data = (await get(id).catch(() => null))?.data;
    if (!data) {
      ({ data } = await photoCall('prep_photo', { p_id: id }));
      if (data) put({ id, owner: account(), data, state: 'sent' }).catch(() => {});
    }
    if (data && signedIn()) show(id, data);
  } finally {
    asked.delete(id);
  }
};
/* Its address, or nothing yet: the picture then fills in by itself when it arrives */
export const pic = id => {
  if (!urls.has(id)) find(id);
  return urls.get(id) || '';
};

/* Cut to a square from the middle and saved again, which also drops the place and time stored in it */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth,
      h = img.naturalHeight,
      from = Math.min(w, h),
      side = Math.min(SIDE, from),
      c = document.createElement('canvas');
    c.width = c.height = side;
    c.getContext('2d').drawImage(img, (w - from) / 2, (h - from) / 2, from, from, 0, 0, side, side);
    for (let q = 0.82; q > 0.2; q -= 0.12) {
      const data = c.toDataURL('image/jpeg', q);
      if (data.length <= MOST) return data;
    }
    throw new Error('Too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function addPhoto(file) {
  const data = await shrink(file),
    id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    photo = { id, owner: account(), data, state: 'new' };
  try {
    await put(photo);
    sendPhotos();
  } catch {
    // This phone won't store it, so it has to reach the database now.
    const { error } = await photoCall('prep_photo_save', { p_id: id, p_data: data });
    if (error) throw new Error(error.message);
  }
  show(id, data);
  return id;
}
export async function dropPhoto(id) {
  URL.revokeObjectURL(urls.get(id));
  urls.delete(id);
  await put({ id, owner: account(), state: 'gone' }).catch(() => {});
  sendPhotos();
}

/* Sends what is waiting. Resolves to how many are still only on this phone. */
export const sendPhotos = () => (sending ??= push().finally(() => (sending = null)));
async function push() {
  const mine = async () => (await all().catch(() => [])).filter(p => p.state !== 'sent' && p.owner === account());
  let list = await mine();
  while (list.length && signedIn()) {
    for (const p of list) {
      const { error, status } =
        p.state === 'gone'
          ? await photoCall('prep_photo_drop', { p_id: p.id })
          : await photoCall('prep_photo_save', { p_id: p.id, p_data: p.data });
      /* 400 is a photo the database will never take. Anything else may work later */
      if (error && status !== 400) return list.length;
      if (p.state === 'gone') await erase(p.id);
      else if ((await get(p.id))?.state === 'new') await put({ ...p, state: 'sent' });
    }
    list = await mine();
  }
  return list.length;
}

/* Signed out: nothing stays behind but photos that never got sent, for when the same person is back */
export async function forgetPhotos() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  for (const p of await all().catch(() => [])) if (p.state === 'sent') await erase(p.id);
}
