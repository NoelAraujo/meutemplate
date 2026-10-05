// filepath: web/src/ui/pasta-local.mts
// ============================================================================
// A PASTA DO COMPUTADOR — escolher, lembrar e pedir permissão.
//
// O lado "navegador" do armazém em pasta (armazem.mts):
//
// - escolher: `showDirectoryPicker`, só em Chrome/Edge. Sem ele, o editor
//   continua salvando no servidor, como sempre.
// - lembrar: o handle da pasta não cabe no localStorage (não é texto), mas
//   cabe no IndexedDB. Assim, ao recarregar, a pasta escolhida volta.
// - permissão: o navegador pode pedir de novo a cada sessão. Consultar
//   (`queryPermission`) não precisa de clique; pedir (`requestPermission`)
//   precisa — por isso o pedido só sai de um botão ou atalho da pessoa.
// ============================================================================

import type { PastaLocal } from './armazem.mts';

const BANCO = 'artbook-pasta-local';
const LOJA = 'handles';
const CHAVE = 'pasta-projetos';

/** Os métodos da API que ainda não estão no lib.dom do TypeScript. */
interface HandleComPermissao {
  queryPermission?(opcoes: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(opcoes: { mode: 'readwrite' }): Promise<PermissionState>;
}
type JanelaComSeletor = typeof globalThis & {
  showDirectoryPicker?(opcoes?: { id?: string; mode?: 'readwrite'; startIn?: string }): Promise<unknown>;
};

export type PastaEscolhida = PastaLocal & HandleComPermissao;

/** O navegador sabe escolher pasta? (Chrome e Edge, em página segura.) */
export function suportaPastaLocal(): boolean {
  return typeof (globalThis as JanelaComSeletor).showDirectoryPicker === 'function';
}

/** Abre o seletor de pasta. null se a pessoa cancelou. */
export async function escolherPastaLocal(): Promise<PastaEscolhida | null> {
  const seletor = (globalThis as JanelaComSeletor).showDirectoryPicker;
  if (!seletor) return null;
  try {
    // `id` faz o seletor reabrir na última pasta usada por este editor.
    return await seletor({ id: 'artbook-projetos', mode: 'readwrite', startIn: 'documents' }) as PastaEscolhida;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null;
    throw e;
  }
}

/**
 * A pasta tem permissão de escrita? Com `pedir`, abre o pedido do navegador —
 * só funciona dentro do clique da pessoa.
 */
export async function temPermissao(pasta: PastaEscolhida, pedir = false): Promise<boolean> {
  const opcoes = { mode: 'readwrite' } as const;
  try {
    if (await pasta.queryPermission?.(opcoes) === 'granted') return true;
    if (!pedir || !pasta.requestPermission) return false;
    return await pasta.requestPermission(opcoes) === 'granted';
  } catch {
    return false;
  }
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => { pedido.result.createObjectStore(LOJA); };
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

async function naLoja<T>(modo: IDBTransactionMode, acao: (loja: IDBObjectStore) => IDBRequest): Promise<T> {
  const banco = await abrirBanco();
  try {
    return await new Promise<T>((resolver, rejeitar) => {
      const pedido = acao(banco.transaction(LOJA, modo).objectStore(LOJA));
      pedido.onsuccess = () => resolver(pedido.result as T);
      pedido.onerror = () => rejeitar(pedido.error);
    });
  } finally {
    banco.close();
  }
}

/** Guarda a pasta escolhida (null esquece). Falhar aqui só faz não lembrar. */
export async function lembrarPasta(pasta: PastaEscolhida | null): Promise<void> {
  try {
    await naLoja('readwrite', (loja) => (pasta ? loja.put(pasta, CHAVE) : loja.delete(CHAVE)));
  } catch { /* sem IndexedDB (aba anônima, por exemplo): não reabre sozinho */ }
}

/** A pasta escolhida da última vez, ou null. */
export async function pastaLembrada(): Promise<PastaEscolhida | null> {
  if (!suportaPastaLocal() || typeof indexedDB === 'undefined') return null;
  try {
    return (await naLoja<PastaEscolhida | undefined>('readonly', (loja) => loja.get(CHAVE))) ?? null;
  } catch {
    return null;
  }
}
