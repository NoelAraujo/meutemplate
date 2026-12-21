import { Annotation, EditorState, StateEffect, StateField } from '@codemirror/state';
import { foldService } from '@codemirror/language';
import { paraLaTeX } from '../inline.ts';
import type { BlocoEstado } from '../state.ts';
import { fimModelo } from './latex-diagnosticos.mts';
import { CAMPOS_INICIAIS_EDITAVEIS } from './modo-latex.mts';

export interface FaixaProtegida {
  de: number;
  ate: number;
}

export interface FaixaBlocoModelo {
  id: string;
  de: number;
  ate: number;
}

export const externa = Annotation.define<boolean>();
export const modeloGerado = StateEffect.define<boolean>();
export const definirProtegidas = StateEffect.define<readonly FaixaProtegida[]>();

function normalizarFaixas(lista: readonly FaixaProtegida[], limite: number): FaixaProtegida[] {
  const ordenadas = lista
    .map((f) => ({ de: Math.max(0, Math.min(f.de, limite)), ate: Math.max(0, Math.min(f.ate, limite)) }))
    .filter((f) => f.de <= f.ate)
    .sort((a, b) => a.de - b.de || a.ate - b.ate);
  const saida: FaixaProtegida[] = [];
  for (const f of ordenadas) {
    const ultima = saida.at(-1);
    if (ultima && f.de <= ultima.ate + 1) ultima.ate = Math.max(ultima.ate, f.ate);
    else saida.push(f);
  }
  return saida;
}

function faixaFimDocumento(texto: string): FaixaProtegida | null {
  const m = /^[ \t]*\\end\{document\}[ \t]*$/mu.exec(texto);
  return m ? { de: m.index, ate: m.index + m[0].length } : null;
}

function faixasBasicas(texto: string): FaixaProtegida[] {
  const lista: FaixaProtegida[] = [];
  const fim = fimModelo(texto);
  if (fim) lista.push({ de: 0, ate: fim });
  const encerramento = faixaFimDocumento(texto);
  if (encerramento) lista.push(encerramento);
  return normalizarFaixas(lista, texto.length);
}

/**
 * Calcula todas as faixas gerenciadas pelo modelo num arquivo `.tex` gerado:
 * preâmbulo até `\begin{document}`, linhas fixas dos pré-textuais (tudo que
 * não contém campo editável reconhecido por `atualizarCampoInicial`) e `\end{document}`.
 */
export function faixasProtegidasDoModelo(
  texto: string,
  faixas: readonly FaixaBlocoModelo[],
  blocos: readonly Pick<BlocoEstado, 'id' | 'tipo' | 'dados'>[],
): FaixaProtegida[] {
  const lista = faixasBasicas(texto);
  const porId = new Map(blocos.map((b) => [b.id, b]));
  for (const faixa of faixas) {
    const bloco = porId.get(faixa.id);
    if (!bloco || !bloco.tipo.startsWith('pretextuais')) continue;
    const trecho = texto.slice(faixa.de, faixa.ate);
    const editaveis: FaixaProtegida[] = [];
    for (const campo of CAMPOS_INICIAIS_EDITAVEIS) {
      const valor = bloco.dados[campo];
      if (typeof valor !== 'string' || !valor.trim()) continue;
      const latex = paraLaTeX(valor.trim());
      if (!latex) continue;
      for (let i = trecho.indexOf(latex); i >= 0; i = trecho.indexOf(latex, i + latex.length)) {
        editaveis.push({ de: faixa.de + i, ate: faixa.de + i + latex.length });
      }
    }
    let pos = faixa.de;
    while (pos <= faixa.ate) {
      const quebra = texto.indexOf('\n', pos);
      const fimLinha = quebra < 0 || quebra > faixa.ate ? faixa.ate : quebra;
      const ehEditavel = editaveis.some((e) => pos <= e.ate && fimLinha >= e.de);
      if (!ehEditavel && (pos < fimLinha || fimLinha < faixa.ate)) {
        lista.push({ de: pos, ate: fimLinha });
      }
      if (quebra < 0 || quebra >= faixa.ate) break;
      pos = quebra + 1;
    }
  }
  return normalizarFaixas(lista, texto.length);
}

export function linhaProtegida(lista: readonly FaixaProtegida[], de: number, ate: number): boolean {
  return lista.some((f) => de <= f.ate && ate >= f.de);
}

export const protegido = StateField.define<number>({
  create: () => 0,
  update(fim, tr) {
    for (const e of tr.effects) if (e.is(modeloGerado)) return e.value ? fimModelo(tr.newDoc.toString()) : 0;
    return fim && tr.docChanged && tr.annotation(externa) ? fimModelo(tr.newDoc.toString()) : fim;
  },
});

export const faixasProtegidas = StateField.define<readonly FaixaProtegida[]>({
  create: () => [],
  update(atual, tr) {
    let proximo = atual;
    let definido = false;
    for (const e of tr.effects) {
      if (e.is(modeloGerado)) {
        proximo = e.value ? faixasBasicas(tr.newDoc.toString()) : [];
        definido = true;
      }
    }
    for (const e of tr.effects) {
      if (e.is(definirProtegidas)) {
        proximo = normalizarFaixas(e.value, tr.newDoc.length);
        definido = true;
      }
    }
    if (definido || !tr.docChanged) return proximo;
    if (tr.annotation(externa)) {
      return proximo.length ? faixasBasicas(tr.newDoc.toString()) : [];
    }
    return normalizarFaixas(
      proximo.map((f) => ({ de: tr.changes.mapPos(f.de, 1), ate: tr.changes.mapPos(f.ate, -1) })),
      tr.newDoc.length,
    );
  },
});

export const protecao = [
  protegido,
  faixasProtegidas,
  EditorState.changeFilter.of((tr) => {
    const lista = tr.startState.field(faixasProtegidas);
    if (!lista.length || tr.annotation(externa)) return true;
    let livre = true;
    tr.changes.iterChangedRanges((de, ate) => {
      if (lista.some((f) => de <= f.ate && ate >= f.de)) livre = false;
    });
    return livre;
  }),
  foldService.of((estado, de) => {
    const fim = estado.field(protegido);
    return de === 0 && fim ? { from: 0, to: fim } : null;
  }),
];
