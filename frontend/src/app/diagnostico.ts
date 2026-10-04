// filepath: web/src/app/diagnostico.ts
// ============================================================================
// DIAGNÓSTICO E STATUS DA BANCADA.
//
// O aviso de erro da barra (`mostrarErro`), a linha de status (`status`) e a
// instrumentação de inserção (`diagnosticarInsercao`). São folhas do grafo: não
// chamam o orquestrador, então não precisam de fábrica nem de contexto.
// ============================================================================

import { elBanner, elPaleta, elStatus } from './dom.ts';
import { estado } from './estado.ts';
import * as st from '../state.ts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { noModoColaborativo } from '../cola/modo.ts';

/** Acende o banner de erro e registra no console. */
export function mostrarErro(msg: string): void {
  if (elBanner) elBanner.hidden = false;
  if (elStatus) { elStatus.textContent = 'erro'; elStatus.className = 'status status-erro'; elStatus.title = msg; }
  console.error('[artbook]', msg);
}

/** A linha de status no topo (o `classe` vira `status-<classe>`). */
export function status(texto: string, classe: string, titulo = ''): void {
  if (!elStatus) return;
  elStatus.textContent = texto;
  elStatus.className = `status status-${classe}`;
  elStatus.title = titulo;
}

/**
 * Aviso de layout do navegador, não falha do editor: o `ResizeObserver loop`
 * acontece quando algo muda de tamanho dentro do próprio callback do observer.
 * Vai para o console como aviso e NÃO acende o banner de erro.
 */
export const ehAvisoDeLayout = (msg: string) => /ResizeObserver loop/i.test(String(msg || ''));

/** Instrumentação de inserção: quem inseriu, onde e em que estado estava a tela. */
export function diagnosticarInsercao(evento: string, dados: Record<string, unknown> = {}): void {
  registrarDiagnostico('insercao', evento, {
    editor: document.documentElement.dataset.editorSvelte === 'sim' ? 'svelte' : 'vanilla',
    colaborativo: noModoColaborativo(),
    editavel: !noModoColaborativo() || !!estado.salaColaborativa?.editavel,
    paletaInerte: elPaleta.inert,
    paletaConectada: elPaleta.isConnected,
    quantidade: st.doc.blocks.length,
    selecionado: st.selecao,
    ...dados,
  });
}
