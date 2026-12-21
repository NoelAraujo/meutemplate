import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, gutter, GutterMarker } from '@codemirror/view';
import type { Diagnostico } from './latex-diagnosticos.mts';
import { faixasProtegidas, linhaProtegida } from './latex-protecao.mts';

export const atualizarAvisos = StateEffect.define<Diagnostico[]>();
const avisos = StateField.define<Diagnostico[]>({
  create: () => [],
  update(lista, tr) {
    for (const e of tr.effects) if (e.is(atualizarAvisos)) return e.value;
    return tr.docChanged ? [] : lista;
  },
});
const icones = {
  revisar: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M12 11v2',
  aviso: 'M12 3 22 21H2Z M12 10v4 M12 17v.2',
  erro: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M9 9l6 6 M15 9l-6 6',
  protegido: 'M5 10h14v11H5Z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
};
class Simbolo extends GutterMarker {
  constructor(readonly tipo: keyof typeof icones, readonly titulo: string) { super(); }
  eq(outro: Simbolo) { return this.tipo === outro.tipo && this.titulo === outro.titulo; }
  toDOM() {
    const el = document.createElement('span');
    el.title = this.titulo;
    el.className = 'cm-sinal-' + this.tipo;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', this.titulo);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', icones[this.tipo]);
    svg.append(path);
    el.append(svg);
    return el;
  }
}
const titulo = 'Configuração protegida e atualizada pelo modelo.';
const cadeado = new Simbolo('protegido', titulo);
export const marcadores = [
  avisos,
  gutter({
    class: 'cm-diagnosticos',
    lineMarkerChange: u => u.startState.field(avisos) !== u.state.field(avisos)
      || u.startState.field(faixasProtegidas) !== u.state.field(faixasProtegidas),
    lineMarker(view, linha) {
      if (linhaProtegida(view.state.field(faixasProtegidas), linha.from, linha.to)) return cadeado;
      const d = view.state.field(avisos).find(a => a.de >= linha.from && a.de <= linha.to);
      return d ? new Simbolo(d.tipo, d.mensagem) : null;
    },
  }),
  EditorView.decorations.compute([faixasProtegidas, avisos], state => {
    const marcas = state.field(avisos).map(d => Decoration.mark({
      class: 'cm-latex-' + d.tipo, attributes: { title: d.mensagem },
    }).range(d.de, d.ate));
    for (const f of state.field(faixasProtegidas)) {
      if (f.de < f.ate) marcas.push(Decoration.mark({ class: 'cm-modelo', attributes: { title: titulo } }).range(f.de, f.ate));
    }
    return Decoration.set(marcas, true);
  }),
  EditorView.baseTheme({
    '.cm-modelo': { background: '#8882' },
    '.cm-latex-revisar': { opacity: '0.65' },
    '.cm-latex-aviso': {
      background: 'rgb(217 119 6 / 14%)',
      borderRadius: '3px',
      textDecoration: 'underline wavy #d97706',
      textUnderlineOffset: '2px',
    },
    '.cm-latex-erro': {
      background: 'rgb(220 38 38 / 14%)',
      borderRadius: '3px',
      textDecoration: 'underline wavy #dc2626',
      textUnderlineOffset: '2px',
    },
    '.cm-diagnosticos': { width: '16px' },
    '.cm-diagnosticos span': { display: 'grid', placeItems: 'center', height: '1lh', cursor: 'help', color: 'var(--editor-muted,#687890)' },
    '.cm-diagnosticos svg': { width: '14px', height: '14px', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round' },
    '.cm-diagnosticos .cm-sinal-aviso': { color: '#c48810' },
    '.cm-diagnosticos .cm-sinal-erro': { color: '#dc4444' },
  }),
];
