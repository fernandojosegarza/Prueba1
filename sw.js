// Guarda la app para usarla sin internet. Sube VERSION junto con los ?v= de index.html y VERSION en js/app.js.
const VERSION = '3.1.0', CACHE = 'casa-' + VERSION, V = '?v=' + VERSION;
const ARCHIVOS = ['./', 'manifest.webmanifest', 'fonts/rubik.woff2', 'icons/icono.svg', 'icons/icono-192.png', 'icons/apple-180.png', 'css/estilo.css' + V,
  ...'data-actividades plan sync iconos util hojas v-dia v-empleada v-admin v-tareas v-reportes v-cuestionario v-ajustes app'.split(' ').map(n => 'js/' + n + '.js' + V)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('casa-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // los datos de GitHub nunca pasan por aquí
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match('./', { cacheName: CACHE })));
  e.respondWith(caches.match(e.request, { cacheName: CACHE }).then(r => r || fetch(e.request)));
});
