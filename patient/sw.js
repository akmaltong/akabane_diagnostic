/* Кабинет клиента: работает как приложение и принимает напоминания о сеансах. */
const CACHE = 'cabinet-v1';

self.addEventListener('install', e => { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname.includes('supabase.co')) return;            // данные — только из сети
  if (url.origin !== location.origin && !url.hostname.includes('jsdelivr') && !url.hostname.includes('fonts.g')) return;
  // сеть первой, сохранённая копия — если нет интернета
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); const key = url.origin === location.origin ? url.origin + url.pathname : e.request; caches.open(CACHE).then(x => x.put(key, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: url.origin === location.origin })));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'KUNGFU MAN', {
    body: d.body || '', icon: '../assets/icon-192.png', badge: '../assets/icon-192.png', tag: d.tag || 'cabinet', data: { url: self.registration.scope }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
    return self.clients.openWindow(self.registration.scope);
  }));
});
