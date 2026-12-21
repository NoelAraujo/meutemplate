// Faz o frontend, que chama `fetch('/api/...')`, falar com o Rust em vez de um servidor.
// Só as chamadas para /api/ da própria origem; o resto do `fetch` segue como estava.
(() => {
  if (window.__meutemplateApi) return;
  window.__meutemplateApi = true;
  const original = window.fetch.bind(window);
  window.fetch = async (entrada, init = {}) => {
    const req = typeof entrada === 'string' || entrada instanceof URL ? null : entrada;
    const url = new URL(req ? req.url : String(entrada), location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return original(entrada, init);
    const cabecalhos = {};
    new Headers(init.headers || (req && req.headers) || {}).forEach((v, k) => { cabecalhos[k.toLowerCase()] = v; });
    let corpo = init.body ?? null;
    if (corpo == null && req && req.method !== 'GET' && req.method !== 'HEAD') corpo = await req.clone().text();
    const metodo = init.method || (req && req.method) || 'GET';
    const caminho = url.pathname + url.search;
    let r;
    if (corpo != null && typeof corpo !== 'string') {
      // Binário (imagens): os bytes vão crus e o resto em cabeçalhos do IPC.
      const bytes = new Uint8Array(await new Response(corpo).arrayBuffer());
      r = await window.__TAURI_INTERNALS__.invoke('api_bruto', bytes, {
        headers: {
          'x-mt-metodo': encodeURIComponent(metodo),
          'x-mt-caminho': encodeURIComponent(caminho),
          'x-mt-cabecalhos': encodeURIComponent(JSON.stringify(cabecalhos)),
        },
      });
    } else {
      r = await window.__TAURI_INTERNALS__.invoke('api', { pedido: { metodo, caminho, cabecalhos, corpo } });
    }
    return new Response(r.corpo, { status: r.status, headers: r.cabecalhos });
  };
})();
