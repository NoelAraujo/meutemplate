// O cache só armazena componentes públicos do compilador. O ZIP nunca passa por aqui.
const prefixo = 'meutemplate-tex-';
const versao = prefixo + 'VERSAO_BUILD';
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefixo) && key !== versao) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== location.origin || req.method !== 'GET' || url.search ||
      !/^\/(busytex|tex-suplementos)\//.test(url.pathname) || req.headers.has('range')) return;
  event.respondWith((async () => {
    const cache = await caches.open(versao).catch(() => null);
    const hit = await cache?.match(req);
    if (hit) return hit;
    const response = await fetch(req);
    if (cache && response.status === 200 && !response.redirected &&
        !response.headers.get('content-type')?.includes('text/html')) {
      await cache.put(req, response.clone()).catch(() => {});
    }
    return response;
  })());
});
