// Xizmat ishchisi (PWA): ilova qobig‘ini oflayn ochish uchun. Foydalanuvchi ma’lumoti (Firestore) bu yerda keshlanmaydi.
// Strategiya: o‘z saytimiz fayllari — avval tarmoq (yangi versiya doim olinadi), internet yo‘q bo‘lsa — kesh.
// Firebase SDK va shriftlar (gstatic/googleapis) — kesh birinchi. Versiya o‘zgarsa eski kesh o‘chadi.
const V = 'sd-shell-v4';
const CDN = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(['/', '/index.html', '/icons/icon.svg', '/manifest.webmanifest']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await self.clients.claim(); })()); });

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) {
    if (url.search.includes('t=')) return;                      // soat sinxronlash so‘rovlari
    e.respondWith((async () => {
      try { const r = await fetch(req); if (r.ok) (await caches.open(V)).put(req, r.clone()); return r; }
      catch { return (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await caches.match('/index.html') : Response.error()); }
    })());
  } else if (CDN.includes(url.hostname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req); if (hit) return hit;
      const r = await fetch(req); if (r.ok || r.type === 'opaque') (await caches.open(V)).put(req, r.clone()); return r;
    })());
  }
});
