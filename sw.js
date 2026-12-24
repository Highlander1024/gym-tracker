// Bei jeder Änderung an der App hochzählen, sonst lädt das iPhone die alte Version.
const V = 'gymtracker-6';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'app.js', 'aura.js', 'archivo.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
// Bei einem Update die offene App einmal neu laden, damit sofort die neue Version zu sehen ist.
addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(n => n.startsWith('gymtracker-') && n !== V);
  await Promise.all(old.map(n => caches.delete(n)));
  await clients.claim();
  if (old.length) for (const c of await clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
