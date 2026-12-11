// Red primero; si no hay conexión, lo último guardado.
const C = 'cuentas';
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'manifest.webmanifest', 'estilo.css', 'aspecto.js', 'modelo.js', 'ticket.js', 'excel.js', 'app.js', 'gestos.js', 'icono.png', 'fuentes/Tanker-Regular.woff2', 'fuentes/Chillax-Variable.woff2'])).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(clients.claim()));
// el lector de tickets viene de fuera: una vez bajado, se usa el guardado y funciona sin conexión
const LECTOR = ['cdn.jsdelivr.net', 'tessdata.projectnaptha.com'];
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const guardar = r => { if (r.ok) { const copia = r.clone(); caches.open(C).then(c => c.put(e.request, copia)); } return r; };
  if (LECTOR.includes(url.hostname)) e.respondWith(caches.match(e.request).then(r => r ?? fetch(e.request).then(guardar)));
  else if (url.origin === location.origin) e.respondWith(fetch(e.request).then(guardar).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
