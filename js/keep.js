// What meal photos and daily photos share: a cupboard on this phone, and turning a saved photo back into a picture.

/* One database with a few shelves. Resolves to whatever `work` asked for */
export const cupboard = (name, shelves) => {
  let opened = null;
  const open = () =>
    (opened ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => shelves.forEach(s => req.result.createObjectStore(s, { keyPath: 'id' }));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        opened = null;
        reject(req.error);
      };
    }));
  return async (shelf, mode, work) => {
    const t = (await open()).transaction(shelf, mode),
      req = work(t.objectStore(shelf));
    return new Promise((resolve, reject) => {
      t.oncomplete = () => resolve(req.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  };
};

export const address = data => {
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
};

export const newPhotoId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
