// Desativa o worker das versões anteriores e libera apenas o cache do compilador.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const nomes = await caches.keys();
  await Promise.all(nomes.filter(nome => nome.startsWith('meutemplate-tex-')).map(nome => caches.delete(nome)));
  await self.registration.unregister();
})()));
