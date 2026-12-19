// filepath: web/src/app/colaboracao-ime.ts
// ============================================================================
// COLABORAÇÃO — composição IME/acento sobre o Y.Text.
//
// As âncoras relativas são criadas no início da composição e resolvidas no
// fim, para que edições remotas recebidas no meio da digitação não percam a
// intenção local. O módulo recebe o estado e a hidratação por parâmetro para
// ser testável com Y.Doc real e transporte simulado.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import { ORIGEM_LOCAL, textoDe as textoCola } from '../cola/doc.ts';
import { deltaDeTexto } from '../cola/ponte.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import type { SessaoCola } from './estado.ts';

type EstadoDaColaboracao = typeof import('./estado.ts').estado;

/** O mínimo da colaboração que a composição lê/escreve. */
export type ContextoDaComposicao = Pick<EstadoDaColaboracao,
  'salaColaborativa' | 'atualizacoesTextoColaborativo'
>;

/** Estado de uma composição IME em curso: o texto-base e as âncoras relativas
 *  que sobrevivem aos updates remotos recebidos durante a digitação. */
export interface ComposicaoColaborativa {
  id: string;
  campo: string | undefined;
  base: string;
  remocaoOriginal: number;
  inicio: unknown;
  fim: unknown;
}

export interface DependenciasIme {
  hidratarEstadoColaborativo(sessao: SessaoCola): Promise<boolean>;
}

/** O editor devolve o token opaco que `iniciarComposicaoColaborativa` criou. */
export function ehComposicaoColaborativa(valor: unknown): valor is ComposicaoColaborativa {
  return typeof valor === 'object' && valor !== null
    && 'id' in valor && 'campo' in valor && 'base' in valor && 'remocaoOriginal' in valor;
}

export function criarImeColaborativo(contexto: ContextoDaComposicao, { hidratarEstadoColaborativo }: DependenciasIme) {
  function iniciarComposicaoColaborativa(id: string, campo: string | undefined, _valor: string, inicio: number, fim: number): ComposicaoColaborativa | null {
    if (!contexto.salaColaborativa?.editavel) return null;
    const ytext = textoCola(contexto.salaColaborativa.sessao!.doc, id, campo);
    if (!ytext || inicio > ytext.length || fim > ytext.length) return null;
    return {
      id,
      campo,
      base: ytext.toString(),
      remocaoOriginal: fim - inicio,
      inicio: Y.createRelativePositionFromTypeIndex(ytext, inicio, -1),
      fim: Y.createRelativePositionFromTypeIndex(ytext, fim, -1),
    };
  }

  function finalizarComposicaoColaborativa(composicao: unknown, id: string, campo: string | undefined, valor: string) {
    if (!ehComposicaoColaborativa(composicao)) return false;
    if (!contexto.salaColaborativa?.editavel || composicao.id !== id || composicao.campo !== campo) return false;
    const sessao = contexto.salaColaborativa.sessao!;
    const ytext = textoCola(sessao.doc, id, campo);
    if (!ytext) return false;
    const delta = deltaDeTexto(composicao.base, valor);
    if (delta.remover === 0 && delta.inserir === '') return true;
    // As posições relativas preservam a intenção do cursor ao longo de updates
    // recebidos durante a composição. Assoc=-1 ancora no caractere anterior:
    // uma inserção remota simultânea no mesmo limite fica depois do texto local.
    // Se o usuário iniciou a composição sobre seleção, a substituição local
    // remove o intervalo mapeado inteiro; inserts remotos que surgiram DENTRO
    // dessa seleção durante a composição seguem a política local-wins.
    const inicio = Y.createAbsolutePositionFromRelativePosition(composicao.inicio, sessao.doc);
    const fim = Y.createAbsolutePositionFromRelativePosition(composicao.fim, sessao.doc);
    if (!inicio || !fim || inicio.type !== ytext || fim.type !== ytext || fim.index < inicio.index) {
      console.warn('[cola] posição IME deixou de existir; composição não aplicada', { id, campo });
      return false;
    }
    if (delta.remover !== composicao.remocaoOriginal) {
      console.warn('[cola] delta IME divergiu da seleção capturada; composição não aplicada', {
        id, campo, delta, intervalo: [inicio.index, fim.index],
      });
      return false;
    }
    ytext.doc?.transact(() => {
      if (fim.index > inicio.index) ytext.delete(inicio.index, fim.index - inicio.index);
      if (delta.inserir) ytext.insert(inicio.index, delta.inserir);
    }, ORIGEM_LOCAL);
    contexto.atualizacoesTextoColaborativo += Number(fim.index > inicio.index) + Number(delta.inserir.length > 0);
    void hidratarEstadoColaborativo(sessao).catch((erro) => {
      registrarDiagnostico('cola', 'falha-hidratacao-composicao', {
        mensagem: String(erro?.message || erro).slice(0, 180),
      });
    });
    return true;
  }

  return { iniciarComposicaoColaborativa, finalizarComposicaoColaborativa };
}
