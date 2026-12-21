import { Annotation, EditorState, StateEffect, StateField } from '@codemirror/state';
import { foldService } from '@codemirror/language';
import { fimModelo } from './latex-diagnosticos.mts';

export const externa = Annotation.define<boolean>();
export const modeloGerado = StateEffect.define<boolean>();
export const protegido = StateField.define<number>({
  create: () => 0,
  update(fim, tr) {
    for (const e of tr.effects) if (e.is(modeloGerado)) return e.value ? fimModelo(tr.newDoc.toString()) : 0;
    return fim && tr.docChanged && tr.annotation(externa) ? fimModelo(tr.newDoc.toString()) : fim;
  },
});

export const protecao = [
  protegido,
  EditorState.changeFilter.of(tr => {
    const fim = tr.startState.field(protegido);
    if (!fim || tr.annotation(externa)) return true;
    let livre = true;
    tr.changes.iterChangedRanges(de => { if (de < fim) livre = false; });
    return livre;
  }),
  foldService.of((estado, de) => {
    const fim = estado.field(protegido);
    return de === 0 && fim ? { from: 0, to: fim } : null;
  }),
];
