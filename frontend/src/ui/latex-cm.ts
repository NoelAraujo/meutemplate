/**
 * Editor de código do painel LaTeX, em CodeMirror 6 (o mesmo do Overleaf).
 *
 * O CodeMirror só desenha as linhas visíveis, mantém o realce incremental e
 * entrega cada alteração como intervalos exatos. O painel só precisa saber
 * "o usuário mudou o texto" e "o cursor andou"; trocas vindas da folha entram
 * com `definirTexto`, que altera só o trecho diferente e não conta como digitação.
 */
import { type DobraPilha, ordenarDobras, grupoTextual, type GrupoTextual, dobrarLatex, MARCADOR, nivelTitulo, RE_BEGIN } from './latex-dobras.mts';
import { Annotation, EditorSelection, EditorState, Prec, StateEffect, StateField, Transaction, type Extension, type StateCommand } from '@codemirror/state';
import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType,
  drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import {
  codeFolding, foldable, foldedRanges, foldEffect, unfoldEffect, HighlightStyle, StreamLanguage, bracketMatching, foldGutter, foldKeymap, syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { gotoLine, openSearchPanel, search, searchKeymap } from '@codemirror/search';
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

/** Trecho do código que corresponde ao texto selecionado na folha. Some quando a seleção da folha some. */
const marcarSelecaoFolha = StateEffect.define<{ de: number; ate: number } | null>();
const MARCA_SELECAO = Decoration.mark({ class: 'cm-selecao-folha' });
const selecaoFolha = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(atual, tr) {
    let marcas = atual.map(tr.changes);
    for (const efeito of tr.effects) {
      if (!efeito.is(marcarSelecaoFolha)) continue;
      const v = efeito.value;
      marcas = v && v.ate > v.de ? Decoration.set([MARCA_SELECAO.range(v.de, v.ate)]) : Decoration.none;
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

/** Comentário de linha do LaTeX, para `Ctrl+/` (o modo `stex` herdado não declara). */
const comentarioLatex = EditorState.languageData.of(() => [{ commentTokens: { line: '%' } }]);

export type TipoDobra = 'capitulos' | 'secoes' | 'ambientes' | 'tudo' | 'expandir';
type Faixa = { from: number; to: number };
function dobras(estado: EditorState): Faixa[] {
  const faixas: Faixa[] = [];
  foldedRanges(estado).between(0, estado.doc.length, (from, to) => { faixas.push({ from, to }); });
  return faixas;
}

/** `\begin{x}` + Enter fecha com `\end{x}` e deixa o cursor no miolo, recuado. */
const fecharAmbiente: StateCommand = ({ state, dispatch }) => {
  if (state.selection.ranges.length !== 1 || !state.selection.main.empty) return false;
  const pos = state.selection.main.head;
  const linha = state.doc.lineAt(pos);
  if (pos !== linha.to) return false;
  const m = /^(\s*)\\begin\{([^}]+)\}(?:\[[^\]]*\])?(?:\{[^}]*\})*\s*$/u.exec(linha.text);
  if (!m || m[2] === 'document') return false;
  // Já fechado logo abaixo (ou o documento acabaria com dois `\end`)? Deixa o Enter normal.
  for (let n = linha.number + 1; n <= Math.min(state.doc.lines, linha.number + 40); n += 1) {
    const t = state.doc.line(n).text;
    if (t.trim() === '') continue;
    if (new RegExp(`^\\s*\\\\end\\{${m[2].replace(/[*]/gu, '\\*')}\\}`, 'u').test(t)) return false;
    break;
  }
  const recuo = m[1];
  const miolo = `\n${recuo}  `;
  dispatch(state.update({
    changes: { from: pos, insert: `${miolo}\n${recuo}\\end{${m[2]}}` },
    selection: { anchor: pos + miolo.length },
    scrollIntoView: true, userEvent: 'input',
  }));
  return true;
};

/** Embrulha a seleção em `\cmd{…}`; sem seleção, abre `\cmd{}` com o cursor dentro. */
function embrulhar(comando: string): StateCommand {
  return ({ state, dispatch }) => {
    const abre = `\\${comando}{`;
    dispatch(state.update(state.changeByRange((r) => {
      if (r.empty) return { changes: { from: r.from, insert: `${abre}}` }, range: EditorSelection.cursor(r.from + abre.length) };
      return {
        changes: [{ from: r.from, insert: abre }, { from: r.to, insert: '}' }],
        range: EditorSelection.range(r.from + abre.length, r.to + abre.length),
      };
    }), { scrollIntoView: true, userEvent: 'input' }));
    return true;
  };
}

const teclasLatex = Prec.high(keymap.of([
  { key: 'Enter', run: fecharAmbiente },
  { key: 'Mod-b', run: embrulhar('textbf'), preventDefault: true },
  { key: 'Mod-i', run: embrulhar('emph'), preventDefault: true },
  { key: 'Mod-/', run: toggleComment },
  { key: 'Mod-h', run: openSearchPanel, preventDefault: true },
  { key: 'Mod-g', run: gotoLine, preventDefault: true },
]));

const frasesPt = EditorState.phrases.of({
  Find: 'Buscar', Replace: 'Substituir', next: 'próximo', previous: 'anterior', all: 'todos',
  'match case': 'maiúsc./minúsc.', regexp: 'regex', 'by word': 'palavra inteira', replace: 'substituir',
  'replace all': 'substituir tudo', close: 'fechar', 'current match': 'ocorrência atual', 'on line': 'na linha',
  'replaced match on line $': 'substituída ocorrência na linha $', 'replaced $ matches': '$ ocorrências substituídas',
  'Go to line': 'Ir para a linha', go: 'ir',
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
  '.cm-matchingBracket': {
    backgroundColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 22%,transparent)',
    outline: '1px solid color-mix(in srgb,var(--editor-accent,#5267d8) 55%,transparent)',
  },
  '.cm-nonmatchingBracket': {
    backgroundColor: 'color-mix(in srgb,#d33 28%,transparent)', outline: '1px solid color-mix(in srgb,#d33 65%,transparent)',
  },
  '.cm-foldGutter .cm-gutterElement': { padding: '0 4px', cursor: 'pointer', color: 'var(--editor-muted,#75685f)' },
  '.cm-foldPlaceholder': {
    margin: '0 4px', padding: '0 6px', border: '1px solid color-mix(in srgb,var(--editor-muted,#75685f) 45%,transparent)',
    borderRadius: '4px', color: 'var(--editor-muted,#75685f)', backgroundColor: 'transparent',
  },
  '.cm-panels': {
    color: 'var(--editor-text,#241c19)', backgroundColor: 'color-mix(in srgb,var(--editor-panel,#f7f5f2) 88%,var(--editor-text,#241c19))',
    borderBottom: '1px solid color-mix(in srgb,var(--editor-muted,#75685f) 30%,transparent)', fontSize: '12px',
  },
  '.cm-panels input, .cm-panels button': { font: 'inherit', fontSize: '12px' },
  '.cm-textfield': {
    color: 'var(--editor-text,#241c19)', backgroundColor: 'transparent',
    border: '1px solid color-mix(in srgb,var(--editor-muted,#75685f) 45%,transparent)', borderRadius: '4px', padding: '2px 6px',
  },
  '.cm-button': {
    color: 'var(--editor-text,#241c19)', backgroundImage: 'none', backgroundColor: 'transparent',
    border: '1px solid color-mix(in srgb,var(--editor-muted,#75685f) 45%,transparent)', borderRadius: '4px', cursor: 'pointer',
  },
  '.cm-selecao-folha': {
    borderRadius: '2px', backgroundColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 32%,transparent)',
    boxShadow: '0 0 0 1px color-mix(in srgb,var(--editor-accent,#5267d8) 60%,transparent)',
  },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb,#f2b705 35%,transparent)' },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb,#f2b705 70%,transparent)' },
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
  dobrar(modo: TipoDobra | Map<number, boolean> | 'limpar'): void;
  aoDobrar(fn: (pos: number, fechada: boolean, grupo?: GrupoTextual, capitulo?: string) => void): void;
  linhasDobradas(): number[];
  sincronizarDobras(faixas: DobraPilha[]): void;
  ir(pos: number): void;
  aoSeguir(fn: (pos: number) => void): void;
  aoRolar(fn: (pos: number) => void): void;
  /** Troca o texto mexendo só no trecho que difere. Não dispara `aoMudar`. */
  definirTexto(novo: string): void;
  cursor(): number;
  temFoco(): boolean;
  focar(): void;
  /** Leva a linha para perto do topo (um terço da altura). */
  rolarParaPosicao(pos: number): void;
  /** Destaca (e traz à vista) o trecho que a folha selecionou; `null` limpa. Não é seleção do usuário. */
  destacarSelecao(trecho: { de: number; ate: number } | null): void;
  /** O usuário selecionou (ou desselecionou) texto no código: `de === ate` quando não há seleção. */
  aoSelecionar(fn: (de: number, ate: number) => void): void;
  aoPerderFoco(fn: () => void): void;
  aoAndarCursor(fn: (mouse: boolean) => void): void;
  /** BibTeX colado: devolve o texto que entra no lugar (as chaves) ou `null` para colar como veio. */
  aoColarBibtex(fn: (texto: string, antesDoCursor: string) => string | null): void;
}

export function criarEditorLatex(host: HTMLElement, aoMudar: (antes: EditorState, depois: EditorState) => void): EditorLatex {
  let cacheDoc: unknown = null;
  let cacheTexto = '';
  let pilhas: DobraPilha[] = [];
  let mudouDobra: (pos: number, fechada: boolean, grupo?: GrupoTextual, capitulo?: string) => void = () => undefined;
  const extensoes: Extension[] = [
    ordenarDobras,
    codeFolding({
      preparePlaceholder: (estado, faixa) => {
        const inicio = estado.doc.lineAt(faixa.from);
        return estado.doc.lineAt(faixa.to).number - inicio.number + (faixa.from === inicio.from ? 1 : 0);
      },
      placeholderDOM(_view, abrir, linhas) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'cm-foldPlaceholder';
        botao.textContent = '… ' + linhas + (linhas === 1 ? ' linha' : ' linhas');
        botao.title = 'Expandir trecho';
        botao.onclick = abrir;
        return botao;
      },
    }),
    EditorView.updateListener.of(u => {
      if (u.docChanged) {
        pilhas = pilhas.map(f => ({ ...f, from: u.changes.mapPos(f.from, 1), to: u.changes.mapPos(f.to, -1) }));
        return;
      }
      if (foldedRanges(u.startState) === foldedRanges(u.state)
        || u.transactions.some(t => t.annotation(externa))) return;
      const antes = new Set(dobras(u.startState).map(f => f.from));
      const depois = new Set(dobras(u.state).map(f => f.from));
      for (const pos of new Set([...antes, ...depois])) {
        if (antes.has(pos) === depois.has(pos)) continue;
        const pilha = pilhas.find(f => f.from === pos);
        if (pilha && !depois.has(pos)) {
          mudouDobra(pos, false, pilha.grupo, pilha.capitulo);
          continue;
        }
        const titulo = u.state.doc.lineAt(pos).text;
        const grupo = grupoTextual(titulo);
        if (grupo || nivelTitulo(titulo) === 1) mudouDobra(pos, depois.has(pos), grupo);
      }
    }),
    lineNumbers({ formatNumber: (n, estado) => (n >= 1 && n <= estado.doc.lines && MARCADOR.test(estado.doc.line(n).text) ? '' : String(n)) }),
    EditorView.lineWrapping, selecaoFolha, preambulo, escondeMarcadores, editados, highlightActiveLine(), highlightActiveLineGutter(), drawSelection(),
    closeBrackets(), bracketMatching(), foldGutter({ openText: '▾', closedText: '▸' }), dobrarLatex, comentarioLatex,
    search({ top: true }), frasesPt, teclasLatex,
    keymap.of([...closeBracketsKeymap, ...searchKeymap, ...foldKeymap, ...defaultKeymap, indentWithTab]),
    StreamLanguage.define(stex), syntaxHighlighting(estiloLatex), tema,
    EditorState.tabSize.of(2),
    EditorView.contentAttributes.of({
      spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
      'aria-label': 'Código LaTeX do documento',
    }),
    EditorView.domEventHandlers({
      paste(evento, vista) {
        const texto = evento.clipboardData?.getData('text/plain') ?? '';
        if (!/^\s*@/u.test(texto)) return false;
        const { from, to } = vista.state.selection.main;
        const troca = colarBibtex(texto, vista.state.doc.sliceString(Math.max(0, from - 300), from));
        if (troca === null) return false;
        evento.preventDefault();
        vista.dispatch({ changes: { from, to, insert: troca }, selection: { anchor: from + troca.length }, userEvent: 'input.paste', scrollIntoView: true });
        return true;
      },
    }),
    EditorView.updateListener.of((u) => {
      if (u.selectionSet && !u.docChanged && u.view.hasFocus) selecionou(u.state.selection.main.from, u.state.selection.main.to);
    }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && !u.transactions.some((t) => t.annotation(externa))) aoMudar(u.startState, u.state);
    }),
  ];
  let colarBibtex: (texto: string, antesDoCursor: string) => string | null = () => null;
  let selecionou: (de: number, ate: number) => void = () => undefined;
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
    aoDobrar(fn) { mudouDobra = fn; },
    sincronizarDobras(faixas) {
      const atuais = dobras(view.state);
      const efeitos: StateEffect<unknown>[] = [];
      const contem = (lista: Faixa[], alvo: Faixa) => lista.some(f => f.from === alvo.from && f.to === alvo.to);
      for (const atual of atuais) {
        if (contem(pilhas, atual) && !contem(faixas, atual)) efeitos.push(unfoldEffect.of(atual));
      }
      for (const faixa of faixas) {
        if (!contem(atuais, faixa)) efeitos.push(foldEffect.of(faixa));
      }
      pilhas = faixas;
      if (efeitos.length) view.dispatch({ effects: efeitos, annotations: externa.of(true) });
    },
    linhasDobradas: () => dobras(view.state).filter(f => !pilhas.some(p => p.from === f.from)).map(f => view.state.doc.lineAt(f.from).number),
    dobrar(modo) {
      const estado = view.state;
      const doc = estado.doc;
      const atuais = new Map(dobras(estado).filter(f => !pilhas.some(p => p.from === f.from)).map(f => [doc.lineAt(f.from).number, f]));
      const efeitos: StateEffect<unknown>[] = [];
      const parcial = modo instanceof Map;
      const aplicar = (n: number, fechar: boolean) => {
        if (n < 1 || n > doc.lines) return;
        const atual = atuais.get(n);
        if (atual && !fechar) efeitos.push(unfoldEffect.of(atual));
        if (!atual && fechar) {
          const linha = doc.line(n);
          const faixa = foldable(estado, linha.from, linha.to);
          if (faixa) efeitos.push(foldEffect.of(faixa));
        }
      };
      if (modo === 'limpar' || modo === 'expandir') {
        pilhas = [];
        for (const faixa of dobras(estado)) efeitos.push(unfoldEffect.of(faixa));
        efeitos.push(alternarPreambulo.of(modo === 'expandir'));
      } else if (parcial) {
        for (const [n, fechar] of modo) aplicar(n, fechar);
      } else {
        if (modo === 'tudo') efeitos.push(alternarPreambulo.of(false));
        for (let n = 1; n <= doc.lines; n++) {
          const t = doc.line(n).text;
          if (grupoTextual(t)) {
            if (modo === 'tudo') aplicar(n, true);
            continue;
          }
          const nivel = nivelTitulo(t);
          const ambiente = RE_BEGIN.exec(t)?.[1];
          const fechar = modo === 'tudo' || (modo === 'capitulos' && nivel === 1)
            || (modo === 'secoes' && nivel >= 2) || (modo === 'ambientes' && ambiente);
          aplicar(n, !!fechar && (nivel >= 0 || (!!ambiente && ambiente !== 'document')));
        }
      }
      // Ações em lote já sincronizam a folha uma única vez pelo painel.
      if (efeitos.length) view.dispatch({ effects: efeitos, annotations: externa.of(true) });
    },
    ir(pos) {
      const anchor = Math.min(pos, view.state.doc.length);
      const effects: StateEffect<unknown>[] = [EditorView.scrollIntoView(anchor, { y: 'center' })];
      for (const faixa of dobras(view.state)) {
        if (faixa.from <= anchor && anchor <= faixa.to) effects.push(unfoldEffect.of(faixa));
      }
      if (anchor < (trechoDoPreambulo(view.state)?.fim ?? 0)) effects.push(alternarPreambulo.of(true));
      view.dispatch({ selection: { anchor }, effects });
      view.focus();
    },
    aoSeguir(fn) {
      view.contentDOM.addEventListener('mousedown', e => {
        if (e.button || !(e.ctrlKey || e.metaKey)) return;
        const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
        if (pos === null) return;
        e.preventDefault();
        e.stopPropagation();
        fn(pos);
      }, true);
    },
    aoRolar(fn) {
      const el = view.scrollDOM;
      el.addEventListener('scroll', () => {
        const y = el.getBoundingClientRect().top + el.clientHeight / 3 - view.documentTop;
        fn(view.lineBlockAtHeight(y).from);
      });
    },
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
      // Só rola se a linha não está à vista; então a leva para o meio (não para o topo) e só quando preciso.
      const alvo = Math.min(pos, view.state.doc.length);
      const c = view.coordsAtPos(alvo);
      const caixa = view.scrollDOM.getBoundingClientRect();
      const margem = 28;
      if (c && c.top >= caixa.top + margem && c.bottom <= caixa.bottom - margem) return;
      view.dispatch({ effects: EditorView.scrollIntoView(alvo, { y: 'center' }) });
    },
    destacarSelecao(trecho) {
      const max = view.state.doc.length;
      const t = trecho ? { de: Math.min(trecho.de, max), ate: Math.min(trecho.ate, max) } : null;
      const effects: StateEffect<unknown>[] = [marcarSelecaoFolha.of(t)];
      if (t) {
        for (const faixa of dobras(view.state)) {
          if (faixa.from < t.ate && t.de < faixa.to) effects.push(unfoldEffect.of(faixa));
        }
        effects.push(EditorView.scrollIntoView(t.de, { y: 'nearest', yMargin: 40 }));
      }
      view.dispatch({ effects, annotations: externa.of(true) });
    },
    aoSelecionar: (fn) => { selecionou = fn; },
    aoPerderFoco: (fn) => { perdeu = fn; },
    aoAndarCursor: (fn) => { andou = fn; },
    aoColarBibtex: (fn) => { colarBibtex = fn; },
  };
}
