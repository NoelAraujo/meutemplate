// filepath: web/src/app/colaboracao-awareness.ts
// ============================================================================
// COLABORAÇÃO — cursor local publicado no awareness e cursores remotos.
//
// Recebe o estado da colaboração por parâmetro (tipagem estrutural) para os
// testes Node exercitarem as posições relativas com um awareness falso, sem
// WebRTC nem o estado de UI do navegador.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import type { ColaText } from '../../vendor/cola/cola.mjs';
import type { CursorRemoto, SelecaoLocal } from '../editar.ts';
import { textoDe as textoCola } from '../cola/doc.ts';
import type { DocumentoYjs } from '../cola/doc.ts';
import type { SessaoCola } from './estado.ts';

type EstadoDaColaboracao = typeof import('./estado.ts').estado;

/** O mínimo que awareness e cursores leem/escrevem no estado compartilhado. */
export type ContextoDaAwareness = Pick<EstadoDaColaboracao,
  'salaColaborativa' | 'diagnosticoCursorPublicacao' | 'editor'
>;

export function codificarPosicaoCursor(texto: ColaText, indice: number) {
  const posicao = Y.createRelativePositionFromTypeIndex(texto, indice, 0);
  return btoa(String.fromCharCode(...Y.encodeRelativePosition(posicao)));
}

export function decodificarPosicaoCursor(texto: ColaText, codificada: string, doc: DocumentoYjs) {
  try {
    const bytes = Uint8Array.from(atob(codificada), (caractere) => caractere.charCodeAt(0));
    const relativa = Y.decodeRelativePosition(bytes);
    const absoluta = Y.createAbsolutePositionFromRelativePosition(relativa, doc);
    return absoluta?.type === texto ? absoluta.index : null;
  } catch {
    return null;
  }
}

export function criarAwarenessColaborativa(contexto: ContextoDaAwareness) {
  function publicarCursorColaborativo(cursor: SelecaoLocal | null) {
    const sessao = contexto.salaColaborativa?.sessao;
    const editavel = !!contexto.salaColaborativa?.editavel;
    contexto.diagnosticoCursorPublicacao = { cursor, editavel, motivo: null };
    if (!editavel || !cursor) {
      contexto.diagnosticoCursorPublicacao.motivo = !editavel ? 'sala-nao-editavel' : 'selecao-fora-do-campo';
      sessao?.provider.awareness.setLocalStateField('cursor', null);
      return;
    }
    const texto = textoCola(sessao!.doc, cursor.id!, cursor.campo);
    if (!texto) {
      contexto.diagnosticoCursorPublicacao.motivo = 'texto-colaborativo-ausente';
      sessao!.provider.awareness.setLocalStateField('cursor', null);
      return;
    }
    const limitar = (indice: number) => Math.max(0, Math.min(texto.length, Math.trunc(indice)));
    sessao!.provider.awareness.setLocalStateField('cursor', {
      id: cursor.id,
      campo: cursor.campo,
      ancora: codificarPosicaoCursor(texto, limitar(cursor.ancora ?? 0)),
      cabeca: codificarPosicaoCursor(texto, limitar(cursor.cabeca ?? 0)),
    });
    contexto.diagnosticoCursorPublicacao = { ...contexto.diagnosticoCursorPublicacao, motivo: 'publicado', tamanhoTexto: texto.length };
  }

  function atualizarCursoresRemotos(sessao: SessaoCola) {
    if (contexto.salaColaborativa?.sessao !== sessao) return;
    const awareness = sessao.provider.awareness;
    const cursores: CursorRemoto[] = [];
    for (const [clientId, estadoRemoto] of awareness.getStates()) {
      if (clientId === awareness.clientID || !estadoRemoto?.cursor) continue;
      const cursor = estadoRemoto.cursor as { id: string; campo?: string; ancora: string; cabeca: string };
      const texto = textoCola(sessao.doc, cursor.id, cursor.campo);
      if (!texto) continue;
      const ancora = decodificarPosicaoCursor(texto, cursor.ancora, sessao.doc);
      const cabeca = decodificarPosicaoCursor(texto, cursor.cabeca, sessao.doc);
      if (ancora == null || cabeca == null) continue;
      const usuario = estadoRemoto.usuario || {};
      cursores.push({
        clientId,
        id: cursor.id,
        campo: cursor.campo,
        ancora,
        cabeca,
        nome: String(usuario.nome || `Editor ${clientId}`).slice(0, 40),
        cor: typeof usuario.cor === 'string' && /^hsl\([0-9.]+ 72% 40%\)$/.test(usuario.cor)
          ? usuario.cor : `hsl(${(clientId * 137.508) % 360} 72% 40%)`,
      });
    }
    contexto.editor?.mostrarCursoresRemotos(cursores);
  }

  return { publicarCursorColaborativo, atualizarCursoresRemotos };
}
