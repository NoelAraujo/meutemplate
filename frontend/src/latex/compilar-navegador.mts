import { extrairArquivosZip } from './zip.mts';
import { ErroCompilacao, ehCancelamento } from './falhas-compilacao.mts';

// Tamanhos Brotli arredondados. Biber só é carregado quando a bibliografia o exige.
const recursos = new Map([
  ['mini/busytex.wasm', 10_900_000], ['mini/texlive-mini.data', 13_800_000],
  ['mini/texlive-mini.js', 360_000], ['mini/busytex.js', 70_000],
  ['biber.data', 10_600_000], ['biber.wasm', 2_800_000], ['biber.js', 230_000],
]);

const LIMITE_COMPILACAO_MS = 900_000;
const ESPERA_APOS_COMPILAR_MS = 5 * 60_000;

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
    limite = setTimeout(pronto, 4000);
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

let sessao: { chave: string; worker: Worker; ocupado: boolean } | undefined;
let espera: ReturnType<typeof setTimeout> | undefined;
function liberar() {
  clearTimeout(espera);
  espera = undefined;
  if (!sessao) return;
  const { worker } = sessao;
  worker.onmessage = worker.onerror = worker.onmessageerror = null;
  worker.terminate();
  sessao = undefined;
}

/** Encerra o worker e a sessão de compilação (limpeza/testes; a página também o faz ao sair). */
export function encerrarCompilacaoLatex(): void {
  liberar();
}

export async function compilarNavegador(arquivo: File, main: string, signal: AbortSignal,
  progresso?: (texto: string) => void) {
  verificarCancelamento(signal);
  let entradas: Map<string, Uint8Array>;
  try {
    entradas = await extrairArquivosZip(new Uint8Array(await arquivo.arrayBuffer()), signal);
  } catch (erro) {
    if (ehCancelamento(erro)) throw erro;
    throw new ErroCompilacao((erro as Error)?.message || 'Não foi possível ler o ZIP do projeto.',
      { codigo: 'entrada', fase: 'entrada' });
  }
  verificarCancelamento(signal);
  if (!entradas.has(main)) {
    throw new ErroCompilacao('Arquivo principal não encontrado no ZIP: ' + main,
      { codigo: 'entrada', fase: 'entrada' });
  }
  progresso?.('Verificando componentes locais…');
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
      throw new ErroCompilacao((erro as Error)?.message || 'Não foi possível carregar o compilador.',
        { codigo: 'motor', fase: 'compilacao' });
    }
    sessao = { chave, worker, ocupado: false };
  }
  const atual = sessao;
  const worker = atual.worker;
  atual.ocupado = true;
  try {
    return await new Promise<any>((resolve, reject) => {
      const falhar = (erro: unknown) => { limpar(); reject(erro); };
      const abortar = () => falhar(cancelamento(signal.reason));
      const limite = setTimeout(() => falhar(new ErroCompilacao('Tempo esgotado na compilação local.',
        { codigo: 'tempo', fase: 'compilacao' })), LIMITE_COMPILACAO_MS);
      const limpar = () => {
        clearTimeout(limite);
        signal.removeEventListener('abort', abortar);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
      };
      signal.addEventListener('abort', abortar, { once: true });
      worker.onerror = e => {
        // O erro de compilação já vira diálogo na interface. Sem cancelar o
        // evento, o navegador também o reporta como erro de página e acende o
        // banner global (o que faria a falha aparecer duas vezes).
        e.preventDefault?.();
        falhar(new ErroCompilacao(e.message || 'Não foi possível carregar o compilador.',
          { codigo: 'motor', fase: 'compilacao' }));
      };
      worker.onmessageerror = () => falhar(new ErroCompilacao('Falha ao ler o resultado do compilador.',
        { codigo: 'saida-invalida', fase: 'compilacao' }));
      worker.onmessage = ({ data }) => {
        if (data?.progresso) { progresso?.(String(data.progresso)); return; }
        if (data?.erro) {
          falhar(new ErroCompilacao(String(data.erro), { fase: 'compilacao' }));
          return;
        }
        if (!data || !Array.isArray(data.pages)) {
          falhar(new ErroCompilacao('O compilador não retornou páginas.',
            { codigo: 'saida-invalida', fase: 'compilacao' }));
          return;
        }
        if (!data.pages.length) {
          falhar(new ErroCompilacao('O compilador não retornou nenhuma página.',
            { codigo: 'sem-paginas', fase: 'compilacao' }));
          return;
        }
        const paginasValidas = data.pages.every((pagina: any) => pagina && typeof pagina === 'object'
          && Array.isArray(pagina.lines));
        const derivadosValidos = data.medidas && typeof data.medidas === 'object' && !Array.isArray(data.medidas)
          && data.fontes && typeof data.fontes === 'object' && !Array.isArray(data.fontes)
          && data.cores && typeof data.cores === 'object' && !Array.isArray(data.cores)
          && Array.isArray(data.avisos);
        if (!paginasValidas || !derivadosValidos) {
          falhar(new ErroCompilacao('O compilador devolveu um resultado incompleto.',
            { codigo: 'saida-invalida', fase: 'compilacao' }));
          return;
        }
        limpar();
        resolve({ ...data, entradas });
      };
      try {
        worker.postMessage({ main, files: Array.from(entradas, ([path, contents]) => ({ path, contents })) });
      } catch (erro) {
        falhar(new ErroCompilacao((erro as Error)?.message || 'Não foi possível enviar o projeto ao compilador.',
          { codigo: 'motor', fase: 'compilacao' }));
      }
    });
  } catch (erro) {
    liberar();
    throw erro;
  } finally {
    atual.ocupado = false;
    if (sessao === atual) espera = setTimeout(liberar, ESPERA_APOS_COMPILAR_MS);
  }
}
