const REGISTRO = new URL('../../vendor/bergamot/registry.json', import.meta.url).href;
const CACHE = 'tg-ita-bergamot-pten-v1';

export type ProgressoTraducaoBergamot =
  | { status: 'download'; arquivo?: string; baixados?: number; total?: number }
  | { status: 'translate' };

export interface OpcoesProgressoBergamot {
  progresso?: (evento: ProgressoTraducaoBergamot) => void;
}

export interface OpcoesCarregarArquivoModelo {
  cache?: Pick<Cache, 'match' | 'put'> | null;
  baixar: () => Promise<ArrayBuffer>;
  progresso?: (evento: ProgressoTraducaoBergamot) => void;
}

interface OpcoesBackingBergamot {
  registryUrl: string;
  downloadTimeout: number;
  pivotLanguage: string | null;
}

interface ExtraDownloadBergamot {
  signal?: AbortSignal;
}

interface RegistroArquivoBergamot {
  size?: number;
}

interface RegistroModelosBergamot {
  pten?: Record<string, RegistroArquivoBergamot | undefined>;
}

interface ResultadoTraducaoBergamot {
  target?: { text?: string };
}

export interface TradutorBergamot {
  worker: Promise<unknown>;
  translate(request: { from: 'pt'; to: 'en'; text: string; html: false }): Promise<ResultadoTraducaoBergamot>;
  delete(): Promise<void>;
}

interface BackingTradutorBergamot {
  downloadTimeout: number;
  hexToBase64(checksum: string): string;
  fetch(url: string, checksum: string | null | undefined, extra?: ExtraDownloadBergamot): Promise<ArrayBuffer>;
  getTranslationModel(languages: { from: 'pt'; to: 'en' }): Promise<unknown>;
}

interface BibliotecaBergamot {
  TranslatorBacking: new (options: OpcoesBackingBergamot) => BackingTradutorBergamot;
  LatencyOptimisedTranslator: new (
    options: OpcoesBackingBergamot,
    backing: BackingTradutorBergamot,
  ) => TradutorBergamot;
}

export interface OpcoesCriarTradutorBergamot {
  carregarBiblioteca?: () => Promise<BibliotecaBergamot>;
  abrirCache?: () => Promise<Cache | undefined> | Promise<Cache | null | undefined>;
}

export type FuncaoTraduzirBergamot = (texto: string, options?: OpcoesProgressoBergamot) => Promise<string>;

/** O cache é opcional: navegadores com storage restrito ainda podem traduzir. */
export async function carregarArquivoModelo(
  url: string,
  { cache, baixar, progresso = () => {} }: OpcoesCarregarArquivoModelo,
): Promise<ArrayBuffer> {
  let cached;
  try { cached = await cache?.match(url); } catch { /* usa o download */ }
  if (cached) return cached.arrayBuffer();
  progresso({ status: 'download' });
  const buffer = await baixar().catch((erro) => {
    console.error('[traducao-bergamot] falha ao baixar o arquivo do modelo:', url, erro);
    throw erro;
  });
  try { await cache?.put(url, new Response(buffer)); } catch { /* pesos continuam disponíveis em RAM */ }
  return buffer;
}

// Baixa em fluxo para alimentar a barra de progresso do inspetor. Mantém o
// timeout e a integridade (SRI) que o TranslatorBacking.fetch original aplica.
async function baixarEmFluxo(
  backing: Pick<BackingTradutorBergamot, 'downloadTimeout' | 'hexToBase64'>,
  url: string,
  checksum: string | null | undefined,
  extra: ExtraDownloadBergamot | null | undefined,
  progresso: (evento: ProgressoTraducaoBergamot) => void,
): Promise<ArrayBuffer> {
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
}: OpcoesCriarTradutorBergamot = {}): FuncaoTraduzirBergamot {
  let pendente;
  let fila: Promise<void> = Promise.resolve();
  async function executar(texto: string, { progresso = () => {} }: OpcoesProgressoBergamot = {}): Promise<string> {
    if (!String(texto ?? '').trim()) return '';
    pendente ||= (async () => {
      const { TranslatorBacking, LatencyOptimisedTranslator } = await carregarBiblioteca();
      let cache: Cache | null | undefined;
      try { cache = await abrirCache(); } catch { cache = null; }
      // A barra do inspetor precisa do total do modelo (vocab + lex + pesos).
      // O registry já declara os tamanhos; se falhar, a UI cai no modo
      // indeterminado com contagem de MB.
      let tamanhoTotal = 0;
      try {
        const registro: RegistroModelosBergamot = await (await fetch(REGISTRO)).json() as RegistroModelosBergamot;
        tamanhoTotal = Object.values(registro?.pten ?? {})
          .reduce((soma, arquivo) => soma + (arquivo?.size || 0), 0);
      } catch { /* total desconhecido: barra indeterminada */ }
      const baixadosPorArquivo = new Map<string, number>();
      const agregar = (evento: ProgressoTraducaoBergamot) => {
        if (evento.status !== 'download' || !evento.arquivo) return progresso(evento);
        baixadosPorArquivo.set(evento.arquivo, evento.baixados ?? 0);
        const baixados = [...baixadosPorArquivo.values()].reduce((soma, v) => soma + v, 0);
        progresso({ status: 'download', baixados, total: tamanhoTotal });
      };
      class BackingComCache extends TranslatorBacking {
        override fetch(url: string, checksum: string | null | undefined, extra?: ExtraDownloadBergamot) {
          return carregarArquivoModelo(url, {
            cache, progresso: agregar,
            baixar: () => baixarEmFluxo(this, url, checksum, extra, agregar),
          });
        }
      }
      const options: OpcoesBackingBergamot = { registryUrl: REGISTRO, downloadTimeout: 120000, pivotLanguage: null };
      const backing = new BackingComCache(options);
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
  return (texto: string, options?: OpcoesProgressoBergamot) => {
    const result = fila.then(() => executar(texto, options));
    fila = result.then(() => undefined, () => undefined);
    return result;
  };
}

export const traduzirComBergamot = criarTradutorBergamot();
