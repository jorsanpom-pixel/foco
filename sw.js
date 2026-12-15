// Foco — service worker: la app abre sin conexión y siempre carga la última versión.
// Estrategia "red primero": si hay internet, descarga lo nuevo y lo guarda; si no, usa la copia.
const CACHE = 'foco-v1';
const BASICOS = ['./', 'index.html', 'estilos.css', 'config.js', 'plan.js', 'entreno.js', 'estudio.js',
  'progreso.js', 'nube.js', 'app.js', 'manifest.json', 'icon-180.png', 'icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname.endsWith('supabase.co')) return; // los datos van directos
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
