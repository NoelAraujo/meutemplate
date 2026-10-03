const REGISTRO = new URL('../../vendor/bergamot/registry.json', import.meta.url).href;
const CACHE = 'tg-ita-bergamot-pten-v1';

/** O cache é opcional: navegadores com storage restrito ainda podem traduzir. */
export async function carregarArquivoModelo(url, { cache, baixar, progresso = () => {} }) {
  let cached;
  try { cached = await cache?.match(url); } catch { /* usa o download */ }
  if (cached) return cached.arrayBuffer();
  progresso({ status: 'download' });
  const buffer = await baixar();
  try { await cache?.put(url, new Response(buffer)); } catch { /* pesos continuam disponíveis em RAM */ }
  return buffer;
}

export function criarTradutorBergamot({
  carregarBiblioteca = () => import('../../vendor/bergamot/translator.js'),
  abrirCache = () => globalThis.caches?.open(CACHE),
} = {}) {
  let pendente;
  let fila = Promise.resolve();
  async function executar(texto, { progresso = () => {} } = {}) {
    if (!String(texto ?? '').trim()) return '';
    pendente ||= (async () => {
      const { TranslatorBacking, LatencyOptimisedTranslator } = await carregarBiblioteca();
      let cache;
      try { cache = await abrirCache(); } catch { cache = null; }
      class BackingComCache extends TranslatorBacking {
        fetch(url, checksum, extra) {
          return carregarArquivoModelo(url, {
            cache, progresso,
            baixar: () => super.fetch(url, checksum, extra),
          });
        }
      }
      const options = { registryUrl: REGISTRO, downloadTimeout: 120000, pivotLanguage: null };
      const backing = new BackingComCache(options);
      await backing.getTranslationModel({ from: 'pt', to: 'en' });
      const translator = new LatencyOptimisedTranslator(options, backing);
      try { await translator.worker; } catch (error) {
        await translator.delete();
        throw error;
      }
      return translator;
    })().catch(error => { pendente = null; throw error; });
    const translator = await pendente;
    progresso({ status: 'translate' });
    const result = await translator.translate({ from: 'pt', to: 'en', text: String(texto), html: false });
    return String(result?.target?.text ?? '').trim();
  }
  return (texto, options) => {
    const result = fila.then(() => executar(texto, options));
    fila = result.catch(() => {});
    return result;
  };
}

export const traduzirComBergamot = criarTradutorBergamot();
