import { extrairArquivosZip } from './zip.mts';
import { ErroCompilacao, ehCancelamento, type OpcoesErroCompilacao } from './falhas-compilacao.mts';
import { progressoDaMensagem, type ProgressoCompilacao } from './progresso-compilacao.mts';

export type { ProgressoCompilacao } from './progresso-compilacao.mts';

// Tamanhos Brotli arredondados. Biber só é carregado quando a bibliografia o exige.
const recursos = new Map<string, number>([
  ['mini/busytex.wasm', 10_900_000], ['mini/texlive-mini.data', 13_800_000],
  ['mini/texlive-mini.js', 360_000], ['mini/busytex.js', 70_000],
  ['biber.data', 10_600_000], ['biber.wasm', 2_800_000], ['biber.js', 230_000],
]);

const LIMITE_COMPILACAO_MS = 900_000;
const ESPERA_APOS_COMPILAR_MS = 5 * 60_000;
const LIMITE_CACHE_SERVICE_WORKER_MS = 4000;

export interface PaginaCompilada {
  lines: Array<Record<string, any>>;
  figures?: Array<Record<string, any>>;
  rules?: number[][];
}

export interface ResultadoCompilacaoNavegador {
  pages: PaginaCompilada[];
  medidas: Record<string, number>;
  fontes: Record<string, string>;
  cores: Record<string, string>;
  avisos: string[];
  entradas: Map<string, Uint8Array>;
}

export async function estimarDownloadLatex(): Promise<number> {
  let total = 0;
  let cache: Cache | undefined;
  try {
    const nome = (await caches.keys()).find(n => n.startsWith('meutemplate-tex-'));
    if (nome) cache = await caches.open(nome);
  } catch { /* O navegador pode impedir acesso ao armazenamento. */ }
  for (const [path, bytes] of recursos) {
    if (!await cache?.match('/busytex/' + path)) total += bytes;
  }
  return total;
}

function cancelamento(reason?: unknown): Error {
  if (ehCancelamento(reason)) return reason as Error;
  return new DOMException('Importação cancelada.', 'AbortError');
}

function verificarCancelamento(signal: AbortSignal): void {
  if (signal.aborted) throw cancelamento(signal.reason);
}

function mensagemDeErro(erro: unknown, padrao: string): string {
  const mensagem = erro && typeof erro === 'object'
    ? (erro as { message?: unknown }).message
    : undefined;
  return typeof mensagem === 'string' && mensagem.trim() ? mensagem : padrao;
}

function erroDeEtapa(erro: unknown, padrao: string, opcoes: OpcoesErroCompilacao): ErroCompilacao {
  return new ErroCompilacao(mensagemDeErro(erro, padrao), opcoes);
}

async function prepararCache(signal?: AbortSignal) {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // O cache é opcional: registro lento, bloqueado ou sem permissão não pode
  // prender a compilação (nem ignorar o cancelamento) por mais que alguns segundos.
  await new Promise<void>((resolve) => {
    let encerrado = false;
    let limite: ReturnType<typeof setTimeout>;
    const pronto = () => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(limite);
      sw.removeEventListener('controllerchange', pronto);
      signal?.removeEventListener('abort', pronto);
      resolve();
    };
    limite = setTimeout(pronto, LIMITE_CACHE_SERVICE_WORKER_MS);
    sw.addEventListener('controllerchange', pronto, { once: true });
    signal?.addEventListener('abort', pronto, { once: true });
    if (signal?.aborted) { pronto(); return; }
    void (async () => {
      try {
        const registro = await sw.getRegistration('/');
        if (encerrado) return;
        if (registro?.active && !registro.active.scriptURL.endsWith('/tex-cache.js')) { pronto(); return; }
        await sw.register('/tex-cache.js');
        if (encerrado) return;
        if (sw.controller) pronto();
      } catch {
        pronto();
      }
    })();
  });
}

interface SessaoCompilacao {
  chave: string;
  worker: Worker;
  ocupado: boolean;
  /** Rejeita a compilação em andamento, se houver. */
  interromper?: (erro: unknown) => void;
}

let sessao: SessaoCompilacao | undefined;
let espera: ReturnType<typeof setTimeout> | undefined;

function liberar(esperada?: SessaoCompilacao): void {
  if (esperada && sessao !== esperada) return;
  clearTimeout(espera);
  espera = undefined;
  if (!sessao) return;
  const { worker, interromper } = sessao;
  sessao = undefined;
  worker.onmessage = worker.onerror = worker.onmessageerror = null;
  worker.terminate();
  // Quem esperava a compilação em andamento recebe o cancelamento em vez de
  // ficar pendurado até o limite de tempo (e não pode derrubar uma sessão nova).
  interromper?.(cancelamento());
}

/**
 * Encerra o worker e a sessão de compilação (limpeza/testes; a página também o
 * faz ao sair). Se houver compilação em andamento, quem a aguarda recebe um
 * AbortError em vez de ficar pendurado.
 */
export function encerrarCompilacaoLatex(): void {
  liberar();
}

function validarResultado(dados: any): Omit<ResultadoCompilacaoNavegador, 'entradas'> {
  if (!dados || !Array.isArray(dados.pages)) {
    throw new ErroCompilacao('O compilador não retornou páginas.',
      { codigo: 'saida-invalida', fase: 'compilacao' });
  }
  if (!dados.pages.length) {
    throw new ErroCompilacao('O compilador não retornou nenhuma página.',
      { codigo: 'sem-paginas', fase: 'compilacao' });
  }
  const paginasValidas = dados.pages.every((pagina: any) => pagina && typeof pagina === 'object'
    && Array.isArray(pagina.lines));
  const derivadosValidos = dados.medidas && typeof dados.medidas === 'object' && !Array.isArray(dados.medidas)
    && dados.fontes && typeof dados.fontes === 'object' && !Array.isArray(dados.fontes)
    && dados.cores && typeof dados.cores === 'object' && !Array.isArray(dados.cores)
    && Array.isArray(dados.avisos);
  if (!paginasValidas || !derivadosValidos) {
    throw new ErroCompilacao('O compilador devolveu um resultado incompleto.',
      { codigo: 'saida-invalida', fase: 'compilacao' });
  }
  return dados;
}

export async function compilarNavegador(arquivo: File, main: string, signal: AbortSignal,
  progresso?: (progresso: ProgressoCompilacao) => void): Promise<ResultadoCompilacaoNavegador> {
  verificarCancelamento(signal);
  let entradas: Map<string, Uint8Array>;
  try {
    entradas = await extrairArquivosZip(new Uint8Array(await arquivo.arrayBuffer()), signal);
  } catch (erro) {
    if (ehCancelamento(erro)) throw erro;
    throw erroDeEtapa(erro, 'Não foi possível ler o ZIP do projeto.',
      { codigo: 'entrada', fase: 'entrada' });
  }
  verificarCancelamento(signal);
  if (!entradas.has(main)) {
    throw new ErroCompilacao('Arquivo principal não encontrado no ZIP: ' + main,
      { codigo: 'entrada', fase: 'entrada' });
  }
  const notificar = (andamento: ProgressoCompilacao) => {
    try { progresso?.(andamento); } catch { /* A interface não pode prender a compilação. */ }
  };
  notificar({ etapa: 'preparacao', fase: 'preparacao', texto: 'Verificando componentes locais…' });
  await prepararCache(signal);
  verificarCancelamento(signal);

  const chave = JSON.stringify([arquivo.name, main]);
  if (sessao?.ocupado) throw Error('Já existe uma compilação em andamento.');
  if (sessao?.chave !== chave) liberar();
  clearTimeout(espera);
  if (!sessao) {
    let worker: Worker;
    try {
      worker = new Worker('/busytex/compilar.js');
    } catch (erro) {
      throw erroDeEtapa(erro, 'Não foi possível carregar o compilador.',
        { codigo: 'motor', fase: 'compilacao' });
    }
    sessao = { chave, worker, ocupado: false };
  }
  const atual = sessao;
  const worker = atual.worker;
  atual.ocupado = true;
  try {
    return await new Promise<ResultadoCompilacaoNavegador>((resolve, reject) => {
      const limpar = () => {
        clearTimeout(limite);
        signal.removeEventListener('abort', abortar);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (atual.interromper === falhar) atual.interromper = undefined;
      };
      const falhar = (erro: unknown) => { limpar(); reject(erro); };
      const abortar = () => falhar(cancelamento(signal.reason));
      const limite = setTimeout(() => falhar(new ErroCompilacao('Tempo esgotado na compilação local.',
        { codigo: 'tempo', fase: 'compilacao' })), LIMITE_COMPILACAO_MS);
      atual.interromper = falhar;
      signal.addEventListener('abort', abortar, { once: true });
      worker.onerror = e => {
        // O erro de compilação já vira diálogo na interface. Sem cancelar o
        // evento, o navegador também o reporta como erro de página e acende o
        // banner global (o que faria a falha aparecer duas vezes).
        e.preventDefault?.();
        falhar(new ErroCompilacao(mensagemDeErro(e, 'Não foi possível carregar o compilador.'),
          { codigo: 'motor', fase: 'compilacao' }));
      };
      worker.onmessageerror = () => falhar(new ErroCompilacao('Falha ao ler o resultado do compilador.',
        { codigo: 'saida-invalida', fase: 'compilacao' }));
      worker.onmessage = ({ data }) => {
        const andamento = progressoDaMensagem(data);
        if (andamento) { notificar(andamento); return; }
        try {
          if (data?.erro) throw new ErroCompilacao(String(data.erro), { fase: 'compilacao' });
          const resultado = validarResultado(data);
          limpar();
          resolve({ ...resultado, entradas });
        } catch (erro) {
          falhar(erro);
        }
      };
      try {
        worker.postMessage({ main, files: Array.from(entradas, ([path, contents]) => ({ path, contents })) });
      } catch (erro) {
        falhar(erroDeEtapa(erro, 'Não foi possível enviar o projeto ao compilador.',
          { codigo: 'motor', fase: 'compilacao' }));
      }
    });
  } catch (erro) {
    liberar(atual);
    throw erro;
  } finally {
    atual.ocupado = false;
    if (sessao === atual) espera = setTimeout(() => liberar(), ESPERA_APOS_COMPILAR_MS);
  }
}
