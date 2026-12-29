// Keeps a full copy of the app on the phone, so it opens at once and without a signal.
// VERSION is stamped by tools/stamp.mjs; a new value makes phones fetch the new copy.
const VERSION = 'd8a8d7cdb95a';
const CACHE = 'prep-' + VERSION;
const FILES = [
  './',
  'manifest.webmanifest',
  'css/app.css',
  'fonts/archivo.woff2',
  'img/body-map.webp',
  'img/body.webp',
  'img/peaks-light.webp',
  'img/peaks.webp',
  'js/app.js',
  'js/body.js',
  'js/coach.js',
  'js/config.js',
  'js/faces.js',
  'js/food.js',
  'js/foodart.js',
  'js/foods.js',
  'js/fuel.js',
  'js/keep.js',
  'js/lens.js',
  'js/moves.js',
  'js/photos.js',
  'js/shots.js',
  'js/store.js',
  'js/vendor/supabase-2.121.0.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('prep-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Only the app's own files are served from here. Entries always go straight to the database.
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  event.respondWith(
    caches
      .open(CACHE)
      .then(cache => cache.match(wanted, { ignoreSearch: true }))
      .then(hit => hit || fetch(request)),
  );
});
