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

// Baixa em fluxo para alimentar a barra de progresso do inspetor. Mantém o
// timeout e a integridade (SRI) que o TranslatorBacking.fetch original aplica.
async function baixarEmFluxo(backing, url, checksum, extra, progresso) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = backing.downloadTimeout ? setTimeout(abort, backing.downloadTimeout) : null;
  try {
    if (extra?.signal) extra.signal.addEventListener('abort', abort);
    const options = { credentials: 'omit', signal: controller.signal };
    if (checksum) options.integrity = `sha256-${backing.hexToBase64(checksum)}`;
    const resposta = await fetch(url, options);
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const total = Number(resposta.headers.get('content-length')) || 0;
    if (!resposta.body) return await resposta.arrayBuffer();
    const leitor = resposta.body.getReader();
    const partes = [];
    let baixados = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
      baixados += value.byteLength;
      progresso({ status: 'download', arquivo: url, baixados, total });
    }
    const buffer = new Uint8Array(baixados);
    let posicao = 0;
    for (const parte of partes) { buffer.set(parte, posicao); posicao += parte.byteLength; }
    return buffer.buffer;
  } finally {
    if (timeout) clearTimeout(timeout);
    if (extra?.signal) extra.signal.removeEventListener('abort', abort);
  }
}

export function criarTradutorBergamot({
  // @vite-ignore: o translator precisa dos arquivos irmãos (worker + wasm) por
  // URL em runtime; qualquer reescrita de caminho os perderia. Serve.py e o
  // public/ do Vite expõem /vendor/bergamot/ a partir da raiz do editor.
  carregarBiblioteca = () => import(/* @vite-ignore */ '/vendor/bergamot/translator.js'),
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
      // A barra do inspetor precisa do total do modelo (vocab + lex + pesos).
      // O registry já declara os tamanhos; se falhar, a UI cai no modo
      // indeterminado com contagem de MB.
      let tamanhoTotal = 0;
      try {
        const registro = await (await fetch(REGISTRO)).json();
        tamanhoTotal = Object.values(registro?.pten ?? {})
          .reduce((soma, arquivo) => soma + (arquivo.size || 0), 0);
      } catch { /* total desconhecido: barra indeterminada */ }
      const baixadosPorArquivo = new Map();
      const agregar = (evento) => {
        if (evento.status !== 'download' || !evento.arquivo) return progresso(evento);
        baixadosPorArquivo.set(evento.arquivo, evento.baixados);
        const baixados = [...baixadosPorArquivo.values()].reduce((soma, v) => soma + v, 0);
        progresso({ status: 'download', baixados, total: tamanhoTotal });
      };
      class BackingComCache extends TranslatorBacking {
        fetch(url, checksum, extra) {
          return carregarArquivoModelo(url, {
            cache, progresso: agregar,
            baixar: () => baixarEmFluxo(this, url, checksum, extra, agregar),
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
