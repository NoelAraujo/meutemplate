// filepath: web/src/app/colaboracao-api.ts
// ============================================================================
// COLABORAÇÃO — API de teste publicada em `window.__artbookCollab`.
//
// É a superfície que os testes de navegador dirigem. A publicação acontece em
// um único lugar (aqui), uma única vez por fábrica, mantendo os mesmos métodos
// e campos do contrato anterior.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import * as st from '../state.ts';
import { idsNaOrdem as idsNaOrdemCola, textoDe as textoCola } from '../cola/doc.ts';
import { noModoColaborativo } from '../cola/modo.ts';

type EstadoDaColaboracao = typeof import('./estado.ts').estado;

/** O mínimo do estado de UI que a API de teste consulta. */
export type ContextoDaApi = Pick<EstadoDaColaboracao,
  'salaColaborativa' | 'diagnosticoCursorPublicacao' | 'atualizacoesTextoColaborativo'
  | 'identidadesTextoColaborativo' | 'proximaIdentidadeTexto' | 'editor'
>;

export interface DependenciasApiColaboracao {
  criarSalaColaborativa(): Promise<{ sala: string; link: string }>;
  entrarPeloConvite(): Promise<unknown>;
  sairDaSala(opcoes?: { limparUrl?: boolean }): Promise<void>;
  inserirBlocoEstrutural(tipo: string, indice: number): string | null;
  moverBlocoEstrutural(id: string, indice: number): boolean;
}

/** `performance.memory` é não padrão (Chromium); declarado localmente. */
interface PerformanceComMemoria extends Performance {
  memory?: { usedJSHeapSize?: number };
}

export function criarApiColaboracaoTeste(estado: ContextoDaApi, deps: DependenciasApiColaboracao) {
  const apiColaboracaoTeste = {
    criarSala: deps.criarSalaColaborativa,
    entrarNaSala: deps.entrarPeloConvite,
    sairDaSala: deps.sairDaSala,
    estado: () => ({
        ativo: noModoColaborativo(),
        editavel: !!estado.salaColaborativa?.editavel,
        diagnosticoSelecaoLocal: estado.editor?.diagnosticoSelecaoLocal() ?? null,
        diagnosticoCursorPublicacao: estado.diagnosticoCursorPublicacao,
        sala: estado.salaColaborativa?.sessao?.nome ?? null,
        pares: estado.salaColaborativa?.sessao?.pares() ?? 0,
        awareness: estado.salaColaborativa?.sessao
            ? [...estado.salaColaborativa.sessao.provider.awareness.getStates()].map(([clientId, estado]) => ({
                clientId, usuario: estado.usuario || null, cursor: estado.cursor || null,
            })) : [],
        paresFiguras: estado.salaColaborativa?.canalFiguras?.conexoes() ?? 0,
        limiteParticipantes: estado.salaColaborativa?.limiteParticipantes ?? null,
        hashesFiguras: estado.salaColaborativa?.canalFiguras
            ? [...estado.salaColaborativa.canalFiguras.referencias.keys()] : [],
        atualizacoesTexto: estado.atualizacoesTextoColaborativo,
    }),
    metricas: async () => {
        const sessao = estado.salaColaborativa?.sessao;
        if (!sessao)
            return null;
        const doc = sessao.doc;
        let bytesIndexedDBUpdates = null;
        let registrosIndexedDB = null;
        const db = sessao.persistencia?.db;
        if (db) {
            const tx = db.transaction(['updates'], 'readonly');
            const req = tx.objectStore('updates').getAll();
            const linhas = await new Promise<{ byteLength?: number; length?: number }[]>((resolve, reject) => {
                req.onsuccess = () => resolve(req.result as { byteLength?: number; length?: number }[]);
                req.onerror = () => reject(req.error);
                tx.onabort = () => reject(tx.error || new Error('Leitura IndexedDB cancelada'));
            });
            registrosIndexedDB = linhas.length;
            bytesIndexedDBUpdates = linhas.reduce((soma, item) => soma + (item?.byteLength ?? item?.length ?? 0), 0);
        }
        const storage = await navigator.storage?.estimate?.().catch(() => null);
        return {
            bytesUpdateYjs: Y.encodeStateAsUpdate(doc).byteLength,
            bytesStateVector: Y.encodeStateVector(doc).byteLength,
            structs: [...doc.store.clients.values()].reduce((soma, itens) => soma + itens.length, 0),
            clientesComStructs: doc.store.clients.size,
            bytesIndexedDBUpdates,
            registrosIndexedDB,
            heapJS: (performance as PerformanceComMemoria).memory?.usedJSHeapSize ?? null,
            storageUsoOrigem: storage?.usage ?? null,
            storageCotaOrigem: storage?.quota ?? null,
        };
    },
    identidadeTexto: (id: string) => {
        const texto = estado.salaColaborativa?.sessao
            ? textoCola(estado.salaColaborativa.sessao.doc, id, 'texto')
            : null;
        if (!texto)
            return null;
        if (!estado.identidadesTextoColaborativo.has(texto)) {
            estado.identidadesTextoColaborativo.set(texto, estado.proximaIdentidadeTexto++);
        }
        return estado.identidadesTextoColaborativo.get(texto);
    },
    textoCompartilhado: (id: string) => estado.salaColaborativa?.sessao
        ? textoCola(estado.salaColaborativa.sessao.doc, id, 'texto')?.toString() ?? null
        : null,
    textoLocal: (id: string) => String(st.blocoPorId(id)?.dados?.texto ?? ''),
    desconectar: () => estado.salaColaborativa?.sessao?.desconectar(),
    reconectar: () => estado.salaColaborativa?.sessao?.reconectar(),
    // Ferramentas focadas para validar operações estruturais entre editores.
    inserirBloco: deps.inserirBlocoEstrutural,
    moverBloco: deps.moverBlocoEstrutural,
    ordem: () => estado.salaColaborativa?.sessao
        ? idsNaOrdemCola(estado.salaColaborativa.sessao.doc)
        : st.doc.blocks.map((bloco) => bloco.id),
    ordemLocal: () => st.doc.blocks.map((bloco) => bloco.id),
  };
  return apiColaboracaoTeste;
}

/** Publica a API de teste no contrato global. Único ponto de escrita. */
export function publicarApiColaboracaoTeste(api: ReturnType<typeof criarApiColaboracaoTeste>): void {
  window.__artbookCollab = api;
}
