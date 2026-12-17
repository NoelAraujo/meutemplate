/**
 * Editor de código do painel LaTeX, em CodeMirror 6 (o mesmo do Overleaf).
 *
 * O CodeMirror só desenha as linhas visíveis, mantém o realce incremental e
 * entrega cada alteração como intervalos exatos. O painel só precisa saber
 * "o usuário mudou o texto" e "o cursor andou"; trocas vindas da folha entram
 * com `definirTexto`, que altera só o trecho diferente e não conta como digitação.
 */
import { Annotation, EditorState, StateEffect, StateField, Transaction, type Extension } from '@codemirror/state';
import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType,
  drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { tags } from '@lezer/highlight';

const externa = Annotation.define<boolean>();

/**
 * Trecho que acabou de mudar por causa da folha: ganha uma cor que some sozinha, para quem olha o
 * código ver ONDE a edição caiu. O que o próprio usuário digita aqui não é marcado.
 */
const marcarEditado = StateEffect.define<{ de: number; ate: number }>();
const limparEditados = StateEffect.define<null>();
const MARCA_EDITADA = Decoration.mark({ class: 'cm-recem-editado' });
const MS_DA_MARCA = 3200;

const editados = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(atual, tr) {
    let marcas = atual.map(tr.changes);
    for (const efeito of tr.effects) {
      if (efeito.is(limparEditados)) marcas = Decoration.none;
      else if (efeito.is(marcarEditado) && efeito.value.ate > efeito.value.de) {
        marcas = marcas.update({ add: [MARCA_EDITADA.range(efeito.value.de, efeito.value.ate)] });
      }
    }
    return marcas;
  },
  provide: (campo) => EditorView.decorations.from(campo),
});

/** Abre o trecho trocado até as bordas da palavra, para a cor cobrir a palavra e não um caractere solto. */
function ampliarAPalavra(texto: string, de: number, ate: number): [number, number] {
  const letra = /[\p{L}\p{N}\\]/u;
  let a = de;
  let b = ate;
  while (a > 0 && letra.test(texto[a - 1])) a -= 1;
  while (b < texto.length && letra.test(texto[b])) b += 1;
  return [a, b];
}

/**
 * O preâmbulo (do início até `\\begin{document}`) é do MODELO: documentclass, pacotes, contadores.
 * Editá-lo não muda a folha (o painel até avisa), então começa recolhido numa linha só; um clique abre.
 * O texto continua inteiro no documento — a exportação e o painel dependem dele.
 */
const alternarPreambulo = StateEffect.define<boolean>();

class PreambuloRecolhido extends WidgetType {
  constructor(private readonly linhas: number) { super(); }
  toDOM(view: EditorView): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cm-preambulo-recolhido';
    el.textContent = `▸ Preâmbulo do modelo (${this.linhas} linhas)`;
    el.title = "O modelo define o design; editar o preâmbulo não altera a folha. Clique para mostrar.";
    el.addEventListener('mousedown', (e) => e.preventDefault());
    el.addEventListener('click', () => view.dispatch({ effects: alternarPreambulo.of(true), annotations: [externa.of(true)] }));
    return el;
  }
  eq(outro: PreambuloRecolhido): boolean { return outro.linhas === this.linhas; }
  ignoreEvent(): boolean { return false; }
}

function trechoDoPreambulo(estado: EditorState): { fim: number; linhas: number } | null {
  const texto = estado.doc.sliceString(0, Math.min(estado.doc.length, 6000));
  if (!/^\s*(?:%[^\n]*\n\s*)*\\documentclass/u.test(texto)) return null;
  const inicio = /^[ \t]*\\begin\{document\}/mu.exec(texto);
  if (!inicio || inicio.index < 1) return null;
  const fim = inicio.index - 1; // até o quebra de linha antes de `\begin{document}`
  return { fim, linhas: estado.doc.lineAt(fim).number };
}

const preambulo = StateField.define<{ aberto: boolean; deco: DecorationSet }>({
  create: (estado) => ({ aberto: false, deco: calcularPreambulo(estado, false) }),
  update(atual, tr) {
    let aberto = atual.aberto;
    for (const efeito of tr.effects) if (efeito.is(alternarPreambulo)) aberto = efeito.value;
    if (!tr.docChanged && aberto === atual.aberto) return atual;
    return { aberto, deco: calcularPreambulo(tr.state, aberto) };
  },
  provide: (campo) => [
    EditorView.decorations.from(campo, (v) => v.deco),
    EditorView.atomicRanges.of((view) => view.state.field(campo).deco),
  ],
});

function calcularPreambulo(estado: EditorState, aberto: boolean): DecorationSet {
  const trecho = aberto ? null : trechoDoPreambulo(estado);
  if (!trecho || trecho.fim <= 0) return Decoration.none;
  return Decoration.set([Decoration.replace({ widget: new PreambuloRecolhido(trecho.linhas), block: true }).range(0, trecho.fim)]);
}

/**
 * As linhas `% meutemplate:bloco id=…` e `% meutemplate:fim id=…` são a costura entre a folha e o
 * código; quem escreve não precisa lê-las. Ficam no texto (o painel depende delas), mas aparecem
 * como um fio fino entre os blocos, sem número de linha, e o cursor passa por cima.
 */
const MARCADOR = /^% meutemplate:(?:bloco|fim) id=\S+\s*$/u;

class Fio extends WidgetType {
  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-fio-bloco';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  eq(): boolean { return true; }
  ignoreEvent(): boolean { return false; }
}
const fio = new Fio();

function marcadoresVisiveis(view: EditorView): DecorationSet {
  const construtor = new RangeSetBuilder<Decoration>();
  const { doc } = view.state;
  let ultima = -1;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const linha = doc.lineAt(pos);
      if (linha.number !== ultima && MARCADOR.test(linha.text)) {
        construtor.add(linha.from, linha.from, Decoration.line({ class: 'cm-linha-marcador' }));
        if (linha.to > linha.from) construtor.add(linha.from, linha.to, Decoration.replace({ widget: fio }));
      }
      ultima = linha.number;
      pos = linha.to + 1;
    }
  }
  return construtor.finish();
}

const escondeMarcadores = ViewPlugin.fromClass(class {
  decoracoes: DecorationSet;
  constructor(view: EditorView) { this.decoracoes = marcadoresVisiveis(view); }
  update(u: ViewUpdate): void {
    if (u.docChanged || u.viewportChanged) this.decoracoes = marcadoresVisiveis(u.view);
  }
}, {
  decorations: (v) => v.decoracoes,
  provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.decoracoes ?? Decoration.none),
});

const estiloLatex = HighlightStyle.define([
  { tag: tags.comment, color: 'var(--editor-muted,#75685f)', fontStyle: 'italic' },
  { tag: tags.tagName, color: 'var(--editor-accent,#5267d8)' },
  { tag: tags.atom, color: 'color-mix(in srgb,var(--editor-accent,#5267d8) 42%,#8a4b2f)' },
  { tag: [tags.keyword, tags.number], color: 'color-mix(in srgb,#0c7a4b 72%,var(--editor-text,#241c19))' },
  { tag: tags.bracket, color: 'color-mix(in srgb,var(--editor-text,#241c19) 72%,var(--editor-accent,#5267d8))' },
  { tag: tags.special(tags.variableName), color: 'var(--editor-accent,#5267d8)' },
]);

const tema = EditorView.theme({
  '&': { height: '100%', color: 'var(--editor-text,#241c19)', backgroundColor: 'transparent', fontSize: '13px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace,"Cascadia Code","Source Code Pro",monospace', lineHeight: '19px', overflow: 'auto' },
  '.cm-content': { padding: '8px 0 28px', caretColor: 'var(--editor-text,#241c19)' },
  // Linha longa quebra na largura do painel e a continuação recua, para a leitura não se perder.
  '.cm-line': { padding: '0 16px 0 28px', textIndent: '-16px' },
  // A linha do marcador tem altura natural (o CodeMirror mede o DOM; altura fixa desalinha o texto de baixo).
  '.cm-linha-marcador': { padding: '0 16px 0 12px', textIndent: '0', fontSize: '8px', lineHeight: '12px' },
  '.cm-fio-bloco': {
    display: 'inline-block', width: '100%', height: '0', verticalAlign: 'middle',
    borderTop: '1px dashed color-mix(in srgb,var(--editor-muted,#75685f) 38%,transparent)',
  },
  '.cm-gutters': {
    color: 'var(--editor-muted)', border: 'none',
    backgroundColor: 'color-mix(in srgb,var(--editor-panel,#f7f5f2) 80%,var(--editor-text,#241c19))',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px 0 10px' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 9%,transparent)' },
  '.cm-activeLineGutter': { color: 'var(--editor-text)', fontWeight: '650', backgroundColor: 'transparent' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 28%,transparent)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--editor-text,#241c19)' },
  '.cm-preambulo-recolhido': {
    display: 'block', width: 'calc(100% - 24px)', margin: '4px 12px', padding: '5px 10px', textAlign: 'left',
    font: 'inherit', fontSize: '12px', color: 'var(--editor-muted,#75685f)', cursor: 'pointer',
    background: 'color-mix(in srgb,var(--editor-text,#241c19) 5%,transparent)',
    border: '1px dashed color-mix(in srgb,var(--editor-muted,#75685f) 45%,transparent)', borderRadius: '6px',
  },
  '.cm-preambulo-recolhido:hover': { color: 'var(--editor-text,#241c19)' },
  '.cm-recem-editado': {
    borderRadius: '3px',
    backgroundColor: 'color-mix(in srgb,#f2b705 42%,transparent)',
    boxShadow: '0 0 0 1px color-mix(in srgb,#f2b705 55%,transparent)',
    animation: 'cm-recem-editado 3.2s ease-out forwards',
  },
  '@keyframes cm-recem-editado': {
    '0%, 55%': { backgroundColor: 'color-mix(in srgb,#f2b705 42%,transparent)' },
    '100%': { backgroundColor: 'transparent', boxShadow: '0 0 0 1px transparent' },
  },
});

export interface EditorLatex {
  texto(): string;
  /** Troca o texto mexendo só no trecho que difere. Não dispara `aoMudar`. */
  definirTexto(novo: string): void;
  cursor(): number;
  temFoco(): boolean;
  focar(): void;
  /** Leva a linha para perto do topo (um terço da altura). */
  rolarParaPosicao(pos: number): void;
  aoPerderFoco(fn: () => void): void;
  aoAndarCursor(fn: (mouse: boolean) => void): void;
}

export function criarEditorLatex(host: HTMLElement, aoMudar: () => void): EditorLatex {
  let cacheDoc: unknown = null;
  let cacheTexto = '';
  const extensoes: Extension[] = [
    lineNumbers({ formatNumber: (n, estado) => (n >= 1 && n <= estado.doc.lines && MARCADOR.test(estado.doc.line(n).text) ? '' : String(n)) }),
    EditorView.lineWrapping, preambulo, escondeMarcadores, editados, highlightActiveLine(), highlightActiveLineGutter(), drawSelection(),
    history(), keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
    StreamLanguage.define(stex), syntaxHighlighting(estiloLatex), tema,
    EditorState.tabSize.of(2),
    EditorView.contentAttributes.of({
      spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
      'aria-label': 'Código LaTeX do documento',
    }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && !u.transactions.some((t) => t.annotation(externa))) aoMudar();
    }),
  ];
  let timerMarca: ReturnType<typeof setTimeout> | undefined;
  const view = new EditorView({ state: EditorState.create({ doc: '', extensions: extensoes }), parent: host });
  let andou: (mouse: boolean) => void = () => undefined;
  let perdeu: () => void = () => undefined;
  const teclasDeCursor = /^(Arrow|Home$|End$|PageUp$|PageDown$)/u;
  view.contentDOM.addEventListener('mouseup', () => andou(true));
  view.contentDOM.addEventListener('keyup', (e) => { if (teclasDeCursor.test(e.key)) andou(false); });
  view.contentDOM.addEventListener('blur', () => perdeu());

  const texto = (): string => {
    const d = view.state.doc;
    if (d !== cacheDoc) { cacheDoc = d; cacheTexto = d.toString(); }
    return cacheTexto;
  };

  return {
    texto,
    definirTexto(novo) {
      const antigo = texto();
      if (antigo === novo) return;
      let p = 0;
      const max = Math.min(antigo.length, novo.length);
      while (p < max && antigo.charCodeAt(p) === novo.charCodeAt(p)) p += 1;
      let f = 0;
      while (f < max - p && antigo.charCodeAt(antigo.length - 1 - f) === novo.charCodeAt(novo.length - 1 - f)) f += 1;
      // Só destaca edição pontual: trocar o documento inteiro (abrir arquivo, importar) não é "o que mudou".
      const pontual = antigo.length > 0 && (novo.length - f - p) < 400 && (antigo.length - f - p) < 400;
      const [de, ate] = pontual ? ampliarAPalavra(novo, p, novo.length - f) : [0, 0];
      view.dispatch({
        changes: { from: p, to: antigo.length - f, insert: novo.slice(p, novo.length - f) },
        effects: pontual ? [marcarEditado.of({ de, ate })] : [],
        annotations: [externa.of(true), Transaction.addToHistory.of(false)],
      });
      if (pontual) {
        if (timerMarca) clearTimeout(timerMarca);
        timerMarca = setTimeout(() => view.dispatch({ effects: limparEditados.of(null), annotations: [externa.of(true)] }), MS_DA_MARCA);
      }
    },
    cursor: () => view.state.selection.main.head,
    temFoco: () => view.hasFocus,
    focar: () => view.focus(),
    rolarParaPosicao(pos) {
      view.dispatch({ effects: EditorView.scrollIntoView(Math.min(pos, view.state.doc.length), { y: 'start', yMargin: view.dom.clientHeight / 3 }) });
    },
    aoPerderFoco: (fn) => { perdeu = fn; },
    aoAndarCursor: (fn) => { andou = fn; },
  };
}
