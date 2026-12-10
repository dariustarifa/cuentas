// Red primero; si no hay conexión, lo último guardado.
const C = 'cuentas';
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'estilo.css', 'app.js', 'modelo.js', 'ticket.js', 'excel.js', 'icono.png', 'fuentes/Tanker-Regular.woff2', 'fuentes/Zodiak-VariableItalic.woff2', 'fuentes/CabinetGrotesk-Variable.woff2', 'fuentes/Chillax-Variable.woff2'])).then(() => skipWaiting())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(location.origin)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(C).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
