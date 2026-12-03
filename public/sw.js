// Kabati service worker: lets the app open quickly and work on a weak connection.
// The app page is fetched fresh when online and kept as a fallback for offline.
const CACHE = 'kabati-03-Dec-2259';
// Photos have their own cache that survives new versions of the app (Stage 7a), trimmed to the newest 400.
const PHOTOS = 'kabati-photos-1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== PHOTOS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // always live
  if (url.pathname.startsWith('/photos/')) {
    // photos never change: cache first
    e.respondWith(caches.open(PHOTOS).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) { c.put(req, res.clone()).then(() => trim(c)).catch(() => {}); }
      return res;
    }));
    return;
  }
  // The app page (Stage 7a, speed): open the saved copy at once and fetch a fresh one in the background.
  // A new version of Kabati changes this file, so the new service worker loads the new page and the app reloads by itself.
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const fresh = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/', copy)); }
      return res;
    });
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(caches.open(CACHE).then(c => c.match('/', { ignoreSearch: true })).then(hit => hit || fresh.catch(() =>
      new Response('<p style="font:16px sans-serif;padding:24px">No internet connection. Kabati will open when you’re back online.</p>', { headers: { 'content-type': 'text/html; charset=utf-8' } }))));
    return;
  }
  // other pages and icons: network first, fall back to the saved copy
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('/')))
  );
});

let trimming = false;
async function trim(c) {
  if (trimming || Math.random() > 0.1) return;
  trimming = true;
  try { const keys = await c.keys(); if (keys.length > 400) await Promise.all(keys.slice(0, keys.length - 400).map(k => c.delete(k))); } finally { trimming = false; }
}

// Phone notifications from Kabati: show them, and open the app on Alerts when tapped.
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Kabati', {
    body: m.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: m.tag || undefined,
    data: { url: m.url || '/?alerts=1' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
