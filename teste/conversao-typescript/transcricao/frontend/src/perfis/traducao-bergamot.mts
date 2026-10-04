const REGISTRO = new URL('../../vendor/bergamot/registry.json', import.meta.url).href;
const CACHE = 'tg-ita-bergamot-pten-v1';

/** O evento que alimenta a barra de progresso do inspetor. */
interface EventoProgresso {
  status: string;
  arquivo?: unknown;
  baixados?: number;
  total?: number;
}

export type AoProgresso = (evento: EventoProgresso) => void;

/** A superfície do `TranslatorBacking` que o download em fluxo usa. */
interface BackingFluxo {
  downloadTimeout?: number;
  hexToBase64(checksum: unknown): string;
}

/** O mínimo do Cache API que o carregador precisa (mocks de teste inclusive). */
interface CacheLike {
  match(url: string): Promise<Response | undefined>;
  put?(url: string, resposta: Response): Promise<unknown>;
}

/** O cache é opcional: navegadores com storage restrito ainda podem traduzir. */
export interface EventoProgressoBergamot extends EventoProgresso {}
export async function carregarArquivoModelo(url: string, { cache, baixar, progresso = () => {} }: { cache?: CacheLike | null; progresso?: AoProgresso; baixar: () => Promise<ArrayBuffer> }) {
  let cached;
  try { cached = await cache?.match(url); } catch { /* usa o download */ }
  if (cached) return cached.arrayBuffer();
  progresso({ status: 'download' });
  const buffer = await baixar().catch((erro) => {
    console.error('[traducao-bergamot] falha ao baixar o arquivo do modelo:', url, erro);
    throw erro;
  });
  try { await cache?.put?.(url, new Response(buffer)); } catch { /* pesos continuam disponíveis em RAM */ }
  return buffer;
}

// Baixa em fluxo para alimentar a barra de progresso do inspetor. Mantém o
// timeout e a integridade (SRI) que o TranslatorBacking.fetch original aplica.
async function baixarEmFluxo(backing: BackingFluxo, url: string | URL | RequestInfo, checksum: unknown, extra: { signal?: AbortSignal } | undefined, progresso: AoProgresso): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = backing.downloadTimeout ? setTimeout(abort, backing.downloadTimeout) : null;
  try {
    if (extra?.signal) extra.signal.addEventListener('abort', abort);
    const options: RequestInit = { credentials: 'omit', signal: controller.signal };
    if (checksum) options.integrity = `sha256-${backing.hexToBase64(checksum)}`;
    const resposta = await fetch(url, options);
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const total = Number(resposta.headers.get('content-length')) || 0;
    if (!resposta.body) return await resposta.arrayBuffer();
    const leitor = resposta.body.getReader();
    const partes: Uint8Array[] = [];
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
  // Especificador em variável (não literal) + @vite-ignore: o translator
  // precisa dos arquivos irmãos (worker + wasm) por URL em runtime; bundling
  // ou reescrita de asset os perderia. Em dev o resultado é /@fs/... (módulo
  // via fs.allow); no build e no serve.py é /vendor/bergamot/translator.js.
  // O catch registra a URL efetiva: o erro do import() dinâmico é genérico.
  carregarBiblioteca = () => {
    const especificador = '../../vendor/bergamot/translator.js';
    const url = new URL(especificador, import.meta.url).href;
    return import(/* @vite-ignore */ url).catch((erro) => {
      console.error('[traducao-bergamot] falha ao importar o tradutor de', url, erro);
      throw erro;
    });
  },
  abrirCache = () => globalThis.caches?.open(CACHE),
}: {
  carregarBiblioteca?: () => Promise<{
    TranslatorBacking: new (...args: any[]) => any;
    LatencyOptimisedTranslator: new (...args: any[]) => any;
  }>;
  abrirCache?: () => Promise<CacheLike | null | undefined>;
} = {}) {
  let pendente;
  let fila = Promise.resolve();
  async function executar(texto: unknown, { progresso = (_e: EventoProgresso) => {} }: { progresso?: AoProgresso } = {}): Promise<string> {
    if (!String(texto ?? '').trim()) return '';
    pendente ||= (async () => {
      const { TranslatorBacking, LatencyOptimisedTranslator } = await carregarBiblioteca();
      let cache: CacheLike | null | undefined;
      try { cache = await abrirCache(); } catch { cache = null; }
      // A barra do inspetor precisa do total do modelo (vocab + lex + pesos).
      // O registry já declara os tamanhos; se falhar, a UI cai no modo
      // indeterminado com contagem de MB.
      let tamanhoTotal = 0;
      try {
        const registro = await (await fetch(REGISTRO)).json();
        tamanhoTotal = Object.values((registro as { pten?: Record<string, { size?: number }> })?.pten ?? {})
          .reduce((soma, arquivo) => soma + (arquivo.size || 0), 0);
      } catch { /* total desconhecido: barra indeterminada */ }
      const baixadosPorArquivo = new Map<unknown, number>();
      const agregar = (evento: EventoProgresso) => {
        if (evento.status !== 'download' || !evento.arquivo) return progresso(evento);
        baixadosPorArquivo.set(evento.arquivo, evento.baixados ?? 0);
        const baixados = [...baixadosPorArquivo.values()].reduce((soma, v) => soma + v, 0);
        progresso({ status: 'download', baixados, total: tamanhoTotal });
      };
      class BackingComCache extends TranslatorBacking {
        fetch(url: string, checksum: unknown, extra: { signal?: AbortSignal }) {
          return carregarArquivoModelo(url, {
            cache, progresso: agregar,
            baixar: () => baixarEmFluxo(this as unknown as BackingFluxo, url, checksum, extra, agregar),
          });
        }
      }
      const options = { registryUrl: REGISTRO, downloadTimeout: 120000, pivotLanguage: null };
      const backing = new (BackingComCache as unknown as new (o: object) => { getTranslationModel(q: unknown): Promise<unknown> })(options);
      try {
        await backing.getTranslationModel({ from: 'pt', to: 'en' });
      } catch (erro) {
        console.error('[traducao-bergamot] falha ao carregar o modelo (registry ou download):', erro);
        throw erro;
      }
      const translator = new LatencyOptimisedTranslator(options, backing);
      try { await translator.worker; } catch (error) {
        console.error('[traducao-bergamot] falha ao iniciar o worker de tradução:', error);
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
  return (texto: unknown, options?: { progresso?: AoProgresso }) => {
    const result = fila.then(() => executar(texto, options));
    fila = result.then(() => undefined, () => undefined);
    return result;
  };
}

export const traduzirComBergamot = criarTradutorBergamot();
