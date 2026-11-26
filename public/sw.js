// Network-first for the app shell, so users always get the latest version when online, and the
// app still opens (showing the offline notice and the 1930 button) when the connection drops.
// API calls are never cached: verdicts must always be fresh and nothing personal is kept.
const CACHE = 'kavach-v3';
const SHELL = [
  '/', '/index.html', '/app.css', '/app.js', '/home.js', '/intent.js', '/convo.js', '/voice.js', '/speech-text.js', '/i18n.js',
  '/settings.js', '/settings-ui.js', '/check.js', '/report.js', '/drill.js', '/summary.js',
  '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit ?? caches.match('/index.html'))),
  );
});
