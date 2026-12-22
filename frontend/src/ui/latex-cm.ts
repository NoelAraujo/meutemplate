/**
 * Editor de código do painel LaTeX, em CodeMirror 6 (o mesmo do Overleaf).
 *
 * O CodeMirror só desenha as linhas visíveis, mantém o realce incremental e
 * entrega cada alteração como intervalos exatos. O painel só precisa saber
 * "o usuário mudou o texto" e "o cursor andou"; trocas vindas da folha entram
 * com `definirTexto`, que altera só o trecho diferente e não conta como digitação.
 */
import { campoFaixas, definirFaixas, type DobraPilha, ordenarDobras, grupoTextual, type GrupoTextual, dobrarLatex, nivelTitulo } from './latex-dobras.mts';
import { reconhecerFonte } from '../bibliografia/resolver-fonte.mts';
import { contextoNoCursor, opcoesDoContexto, type CatalogoCompletar } from './latex-completar.mts';
import type { Faixa as FaixaDeBloco } from '../latex/faixas.mts';
import { Compartment, EditorSelection, EditorState, Prec, StateEffect, StateField, Transaction, type Extension, type StateCommand } from '@codemirror/state';
import {
  Decoration, type DecorationSet, EditorView, WidgetType,
  drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import {
  codeFolding, foldable, foldedRanges, foldEffect, foldService, unfoldEffect, HighlightStyle, StreamLanguage, bracketMatching, foldGutter, foldKeymap, syntaxHighlighting,
} from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { gotoLine, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { tags } from '@lezer/highlight';
import type { Lugar, Lugares } from '../latex/abas.mts';

import { definirProtegidas, externa, type FaixaProtegida, modeloGerado, protegido, protecao } from './latex-protecao.mts';
import { atualizarAvisos, marcadores } from './latex-marcadores.ts';
import type { Diagnostico } from './latex-diagnosticos.mts';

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

/** Comentário de linha do LaTeX, para `Ctrl+/` (o modo `stex` herdado não declara). */
const comentarioLatex = EditorState.languageData.of(() => [{ commentTokens: { line: '%' } }]);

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
  { key: 'Mod-/', run: toggleComment, preventDefault: true },
  { key: 'Mod-;', run: toggleComment, preventDefault: true },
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
  { tag: tags.typeName, color: 'var(--bib-tipo,#7c3aed)', fontWeight: '700' },
  { tag: tags.labelName, color: 'var(--editor-accent,#1d57b8)', fontWeight: '650' },
  { tag: tags.propertyName, color: 'var(--bib-campo,#0f766e)', fontWeight: '500' },
  { tag: tags.atom, color: 'color-mix(in srgb,var(--editor-accent,#5267d8) 42%,#8a4b2f)' },
  { tag: [tags.keyword, tags.number], color: 'color-mix(in srgb,#0c7a4b 72%,var(--editor-text,#241c19))' },
  { tag: tags.bracket, color: 'color-mix(in srgb,var(--editor-muted,#75685f) 78%,var(--editor-text,#241c19))' },
  { tag: tags.special(tags.variableName), color: 'var(--editor-accent,#5267d8)' },
]);

/** Tokenizer dedicado para arquivos `.bib` (tipo, chave, campo, valor, comentário). */
const modoBibtex = StreamLanguage.define<{ esperaChave: boolean; nivel: number }>({
  startState: () => ({ esperaChave: false, nivel: 0 }),
  token(stream, state) {
    if (stream.eatSpace()) return null;
    if (stream.peek() === '%') {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match(/^@[a-zA-Z]+/)) {
      state.esperaChave = true;
      return 'typeName';
    }
    const ch = stream.peek();
    if (ch === '{' || ch === '(') {
      stream.next();
      state.nivel += 1;
      return 'bracket';
    }
    if (ch === '}' || ch === ')') {
      stream.next();
      state.nivel = Math.max(0, state.nivel - 1);
      state.esperaChave = false;
      return 'bracket';
    }
    if (ch === ',' || ch === '=') {
      stream.next();
      state.esperaChave = false;
      return 'bracket';
    }
    if (state.esperaChave) {
      if (stream.match(/^[^,\s})]+/)) {
        state.esperaChave = false;
        return 'labelName';
      }
    }
    if (state.nivel === 1 && stream.match(/^[a-zA-Z][a-zA-Z0-9_-]*(?=\s*=)/)) {
      return 'propertyName';
    }
    if (stream.match(/^\d+(?:--\d+)?(?=\s*[,}])/) || stream.match(/^\d{4}(?=\s*[,}])/)) {
      return 'number';
    }
    if (!stream.match(/^[^@{}(),=%\s]+/)) stream.next();
    return null;
  },
});

/** Dobra cada entrada `@tipo{chave, ...}` do `.bib` até seu fechamento `}`. */
const dobrarBibtex = foldService.of((state, lineStart, lineEnd) => {
  const textoLinha = state.doc.sliceString(lineStart, lineEnd);
  if (!/^\s*@[a-zA-Z]+\s*[{(]/u.test(textoLinha)) return null;
  const linhaInicial = state.doc.lineAt(lineStart).number;
  let nivel = 0;
  let abriu = false;
  for (let n = linhaInicial; n <= state.doc.lines; n += 1) {
    const l = state.doc.line(n);
    for (let i = 0; i < l.text.length; i += 1) {
      const c = l.text[i];
      if (c === '\\') { i += 1; continue; }
      if (c === '%') break;
      if (c === '{' || c === '(') { nivel += 1; abriu = true; }
      else if (c === '}' || c === ')') {
        nivel -= 1;
        if (abriu && nivel <= 0) {
          return n > linhaInicial ? { from: lineEnd, to: l.to } : null;
        }
      }
    }
  }
  return null;
});

/** Widget inline exibido ao lado de `@tipo{chave,` com contagem de citações e cópia rápida. */
class BadgeCitacaoBib extends WidgetType {
  readonly chave: string;
  readonly qtd: number;
  constructor(chave: string, qtd: number) {
    super();
    this.chave = chave;
    this.qtd = qtd;
  }
  eq(outro: BadgeCitacaoBib): boolean {
    return outro.chave === this.chave && outro.qtd === this.qtd;
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-bib-meta';
    const selo = document.createElement('span');
    selo.className = this.qtd > 0 ? 'cm-bib-pill cm-bib-pill-ok' : 'cm-bib-pill cm-bib-pill-warn';
    selo.textContent = this.qtd > 0 ? `${this.qtd}× citada` : 'não citada';
    const copiar = document.createElement('button');
    copiar.type = 'button';
    copiar.className = 'cm-bib-copy';
    copiar.textContent = 'Copiar \\cite';
    copiar.title = `Copiar \\cite{${this.chave}}`;
    copiar.onmousedown = (e) => e.preventDefault();
    copiar.onclick = (e) => {
      e.stopPropagation();
      void navigator.clipboard?.writeText(`\\cite{${this.chave}}`).catch(() => undefined);
      copiar.textContent = 'Copiado ✓';
      window.setTimeout(() => { if (copiar.isConnected) copiar.textContent = 'Copiar \\cite'; }, 1200);
    };
    wrap.append(selo, copiar);
    return wrap;
  }
  ignoreEvent(): boolean { return true; }
}

const definirCitacoesBib = StateEffect.define<ReadonlyMap<string, number> | null>();

function construirBadgesBib(doc: EditorState['doc'], contagens: ReadonlyMap<string, number> | null): DecorationSet {
  if (!contagens) return Decoration.none;
  const widgets = [];
  for (let n = 1; n <= doc.lines; n += 1) {
    const linha = doc.line(n);
    const m = /^\s*@[a-zA-Z]+\s*[{(]\s*([^,\s})]+)\s*,?/u.exec(linha.text);
    if (!m) continue;
    const chave = m[1];
    widgets.push(Decoration.widget({
      widget: new BadgeCitacaoBib(chave, contagens.get(chave) ?? 0),
      side: 1,
    }).range(linha.to));
  }
  return Decoration.set(widgets, true);
}

const badgesBib = StateField.define<{ contagens: ReadonlyMap<string, number> | null; decos: DecorationSet }>({
  create: () => ({ contagens: null, decos: Decoration.none }),
  update(atual, tr) {
    let contagens = atual.contagens;
    let mudou = false;
    for (const ef of tr.effects) {
      if (ef.is(definirCitacoesBib)) { contagens = ef.value; mudou = true; }
    }
    if (!contagens) return mudou ? { contagens: null, decos: Decoration.none } : atual;
    if (mudou || tr.docChanged) {
      return { contagens, decos: construirBadgesBib(tr.state.doc, contagens) };
    }
    return atual;
  },
  provide: (campo) => EditorView.decorations.from(campo, (v) => v.decos),
});

const tema = EditorView.theme({
  '&': { height: '100%', color: 'var(--editor-text,#241c19)', backgroundColor: 'transparent', fontSize: '13px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace,"Cascadia Code","Source Code Pro",monospace', lineHeight: '19px', overflow: 'auto' },
  '.cm-content': { padding: '8px 0 28px', caretColor: 'var(--editor-text,#241c19)' },
  '.cm-line': { padding: '0 16px 0 6px' },
  '.cm-gutters': { color: 'var(--editor-muted)', border: 'none', backgroundColor: 'transparent' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 5px 0 10px' },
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
  '.cm-tooltip': {
    color: 'var(--editor-text,#241c19)', backgroundColor: 'var(--editor-panel,#f7f5f2)',
    border: '1px solid var(--editor-border,#e4ddd6)', borderRadius: '6px', boxShadow: '0 6px 24px rgb(22 32 52 / 14%)', overflow: 'hidden',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', maxHeight: '15em' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px', lineHeight: '1.5' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { color: 'var(--editor-text,#241c19)', backgroundColor: 'var(--editor-selected,#e4e8fb)' },
  '.cm-completionDetail': { marginLeft: '1em', fontStyle: 'normal', color: 'var(--editor-muted,#75685f)' },
  '.cm-panels': {
    color: 'var(--editor-text,#241c19)',
    backgroundColor: 'var(--editor-panel,#f7f5f2)',
    borderBottom: '1px solid var(--editor-border,#e4ddd6)',
    fontFamily: '"Hanken Grotesk","Segoe UI",system-ui,sans-serif',
    fontSize: '12px',
  },
  '.cm-panels-top': { borderBottom: '1px solid var(--editor-border,#e4ddd6)' },
  '.cm-panel.cm-search': {
    position: 'relative',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 38px 8px 10px',
    backgroundColor: 'transparent',
  },
  '.cm-panel.cm-search br': {
    flexBasis: '100%',
    height: '0',
    margin: '0',
  },
  '.cm-panels input, .cm-panels button': { font: 'inherit', fontSize: '12px' },
  '.cm-panel.cm-search .cm-textfield': {
    boxSizing: 'border-box',
    height: '26px',
    minWidth: '160px',
    maxWidth: '240px',
    flex: '1 1 170px',
    margin: '0',
    padding: '0 8px',
    color: 'var(--editor-text,#241c19)',
    backgroundColor: 'var(--editor-ribbon,#fff)',
    border: '1px solid var(--editor-border,#dce3ed)',
    borderRadius: '5px',
    outline: 'none',
  },
  '.cm-panel.cm-search .cm-textfield:focus': {
    borderColor: 'var(--editor-accent,#5267d8)',
    boxShadow: '0 0 0 2px color-mix(in srgb,var(--editor-accent,#5267d8) 18%,transparent)',
  },
  '.cm-panel.cm-search .cm-button': {
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '26px',
    minHeight: '26px',
    margin: '0',
    padding: '0 9px',
    color: 'var(--editor-text,#241c19)',
    backgroundImage: 'none',
    backgroundColor: 'var(--editor-ribbon,#fff)',
    border: '1px solid var(--editor-border,#dce3ed)',
    borderRadius: '5px',
    fontWeight: '500',
    lineHeight: '1',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  '.cm-panel.cm-search .cm-button:hover': {
    backgroundColor: 'var(--editor-selected,#e7ecf2)',
    borderColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 45%,var(--editor-border,#dce3ed))',
  },
  '.cm-panel.cm-search label': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    height: '26px',
    margin: '0',
    padding: '0 8px',
    border: '1px solid transparent',
    borderRadius: '5px',
    color: 'var(--editor-muted,#5c697a)',
    fontSize: '11.5px',
    lineHeight: '1',
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
  },
  '.cm-panel.cm-search label:hover': {
    color: 'var(--editor-text,#241c19)',
    backgroundColor: 'color-mix(in srgb,var(--editor-text,#241c19) 6%,transparent)',
  },
  '.cm-panel.cm-search label:has(input:checked)': {
    color: 'var(--editor-text,#241c19)',
    backgroundColor: 'var(--editor-selected,#e7ecf2)',
    borderColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 38%,transparent)',
  },
  '.cm-panel.cm-search input[type=checkbox]': {
    appearance: 'auto',
    width: '13px',
    height: '13px',
    minWidth: '13px',
    minHeight: '13px',
    margin: '0',
    padding: '0',
    border: '0',
    borderRadius: '3px',
    background: 'transparent',
    accentColor: 'var(--editor-accent,#5267d8)',
    cursor: 'pointer',
  },
  '.cm-panel.cm-search input[type=checkbox]::before, .cm-panel.cm-search input[type=checkbox]::after': {
    display: 'none',
  },
  '.cm-panel.cm-search button[name=close]': {
    position: 'absolute',
    top: '8px',
    right: '8px',
    display: 'grid',
    placeItems: 'center',
    width: '26px',
    height: '26px',
    minWidth: '26px',
    minHeight: '26px',
    margin: '0',
    padding: '0',
    border: '0',
    borderRadius: '5px',
    backgroundColor: 'transparent',
    color: 'var(--editor-muted,#5c697a)',
    fontSize: '16px',
    lineHeight: '1',
    cursor: 'pointer',
  },
  '.cm-panel.cm-search button[name=close]:hover': {
    backgroundColor: 'var(--editor-selected,#e7ecf2)',
    color: 'var(--editor-text,#241c19)',
  },
  '.cm-selecao-folha': {
    borderRadius: '2px', backgroundColor: 'color-mix(in srgb,var(--editor-accent,#5267d8) 32%,transparent)',
    boxShadow: '0 0 0 1px color-mix(in srgb,var(--editor-accent,#5267d8) 60%,transparent)',
  },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb,#f2b705 35%,transparent)' },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb,#f2b705 70%,transparent)' },
  '.cm-cursor': { borderLeftColor: 'var(--editor-text,#241c19)' },
  '.cm-bib-meta': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginLeft: '10px',
    fontFamily: '"Hanken Grotesk","Segoe UI",system-ui,sans-serif',
    verticalAlign: 'middle',
  },
  '.cm-bib-pill': {
    fontSize: '11px',
    fontWeight: '600',
    lineHeight: '1.35',
    padding: '1px 7px',
    borderRadius: '999px',
    border: '1px solid transparent',
  },
  '.cm-bib-pill-ok': {
    backgroundColor: 'color-mix(in srgb,#16a34a 12%,var(--editor-ribbon,#fff))',
    color: 'color-mix(in srgb,#15803d 88%,var(--editor-text,#241c19))',
    borderColor: 'color-mix(in srgb,#16a34a 30%,var(--editor-border,#dce3ed))',
  },
  '.cm-bib-pill-warn': {
    backgroundColor: 'color-mix(in srgb,#d97706 12%,var(--editor-ribbon,#fff))',
    color: 'color-mix(in srgb,#b45309 88%,var(--editor-text,#241c19))',
    borderColor: 'color-mix(in srgb,#d97706 32%,var(--editor-border,#dce3ed))',
  },
  '.cm-bib-copy': {
    fontFamily: 'inherit',
    fontSize: '11px',
    fontWeight: '500',
    lineHeight: '1',
    minHeight: '20px',
    padding: '2px 7px',
    borderRadius: '5px',
    border: '1px solid var(--editor-border,#dce3ed)',
    backgroundColor: 'var(--editor-panel,#f8fafc)',
    color: 'var(--editor-muted,#5c697a)',
    cursor: 'pointer',
  },
  '.cm-bib-copy:hover': {
    borderColor: 'var(--editor-accent,#5267d8)',
    color: 'var(--editor-accent,#5267d8)',
    backgroundColor: 'var(--editor-selected,#e7ecf2)',
  },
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
  dobrar(linhas: Map<number, boolean> | 'limpar'): void;
  aoDobrar(fn: (pos: number, fechada: boolean, grupo?: GrupoTextual, capitulo?: string) => void): void;
  linhasDobradas(): number[];
  sincronizarDobras(faixas: DobraPilha[]): void;
  ir(pos: number): void;
  aoSeguir(fn: (pos: number) => void): void;
  aoRolar(fn: (pos: number) => void): void;
  /** Abre outro arquivo, no cursor e na rolagem em que a pessoa o deixou. */
  diagnosticos(itens: Diagnostico[]): void;
  removerDiagnostico(d: Diagnostico): void;
  abrir(caminho: string, texto: string, faixas: readonly FaixaDeBloco[], gerado?: boolean, protegidas?: readonly FaixaProtegida[]): void;
  /** Onde a pessoa está em cada arquivo; `atual` é o nome de hoje do arquivo aberto. */
  lugares(atual: string): Lugares;
  definirLugares(lugares: Lugares): void;
  /** Onde cada bloco da folha está no texto, já com as edições feitas aqui. */
  faixas(): readonly FaixaDeBloco[];
  definirFaixas(faixas: readonly FaixaDeBloco[]): void;
  /** Citações, etiquetas e arquivos oferecidos enquanto se digita. */
  catalogo(fn: () => CatalogoCompletar): void;
  /** Troca o texto mexendo só no trecho que difere, que é destacado e devolvido se for pontual. Não dispara `aoMudar`. */
  definirTexto(novo: string, faixas?: readonly FaixaDeBloco[], protegidas?: readonly FaixaProtegida[]): { de: number; ate: number } | null;
  /** Destaca por instantes um trecho que a folha acabou de mudar. */
  destacarEdicao(trecho: { de: number; ate: number }): void;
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
  aoColarBibtex(fn: (texto: string, antesDoCursor: string) => string | null | Promise<string | null>): void;
  /** URL colada ou fechada com `}` dentro de `\cite{...}`: devolve `true` se assumiu a substituição. */
  aoCitarUrl(fn: (url: string, de: number, ate: number, antesDoCursor: string) => boolean): void;
  /** Substitui um intervalo no documento do editor como uma edição do usuário. */
  substituirTrecho(de: number, ate: number, texto: string): void;
  /** Atualiza os badges inline de contagem de citações quando um `.bib` está aberto. */
  definirContagemCitacoes(contagens: ReadonlyMap<string, number> | null): void;
  /** Comenta ou descomenta as linhas selecionadas (com `%`). */
  alternarComentario(): void;
}

export function criarEditorLatex(host: HTMLElement, aoMudar: (antes: EditorState, depois: EditorState) => void): EditorLatex {
  const linguagem = new Compartment();
  const lugares = new Map<string, Lugar>();
  let aberto = '';
  let catalogo = (): CatalogoCompletar => ({ citacoes: [], etiquetas: [] });
  const completar = (ctx: CompletionContext): CompletionResult | null => {
    const linha = ctx.state.doc.lineAt(ctx.pos);
    const achado = contextoNoCursor(linha.text, ctx.pos - linha.from);
    if (!achado || (achado.tipo === 'comando' && !achado.filtro && !ctx.explicit)) return null;
    const opcoes = opcoesDoContexto(achado, catalogo()).filter((opcao) => opcao.inserir);
    if (!opcoes.length) return null;
    return {
      from: linha.from + achado.inicio, filter: false,
      options: opcoes.map((opcao) => ({
        label: opcao.rotulo, detail: opcao.detalhe,
        apply: (v, _c, from, to) => v.dispatch({
          changes: { from, to, insert: opcao.inserir }, selection: { anchor: from + opcao.cursor }, userEvent: 'input.complete',
        }),
      })),
    };
  };
  let cacheDoc: unknown = null;
  let cacheTexto = '';
  let pilhas: DobraPilha[] = [];
  let mudouDobra: (pos: number, fechada: boolean, grupo?: GrupoTextual, capitulo?: string) => void = () => undefined;
  const extensoes: Extension[] = [
    protecao, ordenarDobras,
    codeFolding({
      preparePlaceholder: (estado, faixa) => {
        if (!faixa.from && faixa.to === estado.field(protegido)) return '🔒 Configurações do modelo · ' + estado.doc.lineAt(faixa.to).number;
        const inicio = estado.doc.lineAt(faixa.from);
        return estado.doc.lineAt(faixa.to).number - inicio.number + (faixa.from === inicio.from ? 1 : 0);
      },
      placeholderDOM(_view, abrir, linhas) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'cm-foldPlaceholder';
        botao.textContent = (typeof linhas === 'string' ? '' : '… ') + linhas + (linhas === 1 ? ' linha' : ' linhas');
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
    lineNumbers(), marcadores, EditorView.lineWrapping, campoFaixas, selecaoFolha, editados, badgesBib, highlightActiveLine(), highlightActiveLineGutter(), drawSelection(),
    closeBrackets(), bracketMatching(), foldGutter({ openText: '▾', closedText: '▸' }), dobrarLatex, dobrarBibtex, comentarioLatex,
    search({ top: true }), frasesPt, teclasLatex,
    autocompletion({ override: [completar], icons: false, maxRenderedOptions: 40 }),
    keymap.of([...completionKeymap, ...closeBracketsKeymap, ...searchKeymap, ...foldKeymap, ...defaultKeymap, indentWithTab]),
    linguagem.of(StreamLanguage.define(stex)), syntaxHighlighting(estiloLatex), tema,
    EditorState.tabSize.of(2),
    EditorView.contentAttributes.of({
      spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
      'aria-label': 'Código LaTeX do documento',
    }),
    EditorView.domEventHandlers({
      paste(evento, vista) {
        const texto = evento.clipboardData?.getData('text/plain') ?? '';
        const { from, to } = vista.state.selection.main;
        const antes = vista.state.doc.sliceString(Math.max(0, from - 300), from);
        if (/^\s*https?:\/\//iu.test(texto) && !reconhecerFonte(texto)) {
          if (citarUrl(texto.trim(), from, to, antes)) {
            evento.preventDefault();
            return true;
          }
        }
        const troca = colarBibtex(texto, antes);
        if (troca === null) return false;
        evento.preventDefault();
        const aplicar = (t: string) => vista.dispatch({ changes: { from, to, insert: t }, selection: { anchor: from + t.length }, userEvent: 'input.paste', scrollIntoView: true });
        if (typeof troca === 'string') aplicar(troca);
        else void troca.then(t => { if (t !== null && vista.state.doc.length >= to) aplicar(t); });
        return true;
      },
    }),
    EditorView.inputHandler.of((vista, from, to, insert) => {
      if (insert !== '}' || from !== to) return false;
      const antes = vista.state.doc.sliceString(Math.max(0, from - 500), from);
      const m = /\\(?:citeonline|cite)\{([^{}\\]*)$/u.exec(antes);
      if (!m) return false;
      const conteudo = m[1];
      const ultVirgula = conteudo.lastIndexOf(',');
      const bruto = conteudo.slice(ultVirgula + 1);
      const url = bruto.trim();
      if (!/^https?:\/\//iu.test(url)) return false;
      const espacosInicio = bruto.length - bruto.trimStart().length;
      const inicioUrl = from - bruto.length + espacosInicio;
      const antesDaUrl = vista.state.doc.sliceString(Math.max(0, inicioUrl - 300), inicioUrl);
      // Insere o `}` se ainda não houver um imediatamente após o cursor, e dispara a resolução da URL.
      const jaTemFecha = vista.state.doc.sliceString(from, from + 1) === '}';
      if (!jaTemFecha) {
        vista.dispatch({ changes: { from, to, insert: '}' }, selection: { anchor: from }, userEvent: 'input' });
      }
      if (citarUrl(url, inicioUrl, from, antesDaUrl)) return true;
      return !jaTemFecha;
    }),
    EditorView.updateListener.of((u) => {
      if (u.selectionSet && !u.docChanged && u.view.hasFocus) selecionou(u.state.selection.main.from, u.state.selection.main.to);
    }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && !u.transactions.some((t) => t.annotation(externa))) aoMudar(u.startState, u.state);
    }),
  ];
  let colarBibtex: (texto: string, antesDoCursor: string) => string | null | Promise<string | null> = () => null;
  let citarUrl: (url: string, de: number, ate: number, antesDoCursor: string) => boolean = () => false;
  let selecionou: (de: number, ate: number) => void = () => undefined;
  let timerMarca: ReturnType<typeof setTimeout> | undefined;
  const apagarMarcaDepois = (): void => {
    clearTimeout(timerMarca);
    timerMarca = setTimeout(() => view.dispatch({ effects: limparEditados.of(null), annotations: [externa.of(true)] }), MS_DA_MARCA);
  };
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

  const lugarAtual = (): Lugar => {
    const alto = view.scrollDOM.getBoundingClientRect().top;
    const bloco = view.lineBlockAtHeight(alto - view.documentTop);
    const topoDaLinha = view.coordsAtPos(bloco.from)?.top ?? view.documentTop + bloco.top;
    return { cursor: view.state.selection.main.head, topo: bloco.from, desvio: Math.round(alto - topoDaLinha) };
  };

  return {
    texto,
    lugares(atual) {
      // Painel fechado não tem medida: vale o último lugar conhecido.
      if (atual && view.scrollDOM.clientHeight) lugares.set(atual, lugarAtual());
      return Object.fromEntries(lugares);
    },
    definirLugares(novos) {
      lugares.clear();
      for (const [caminho, lugar] of Object.entries(novos)) lugares.set(caminho, lugar);
      aberto = '';
    },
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
    dobrar(linhas) {
      const estado = view.state;
      const efeitos: StateEffect<unknown>[] = [];
      if (linhas === 'limpar') {
        pilhas = [];
        for (const faixa of dobras(estado)) efeitos.push(unfoldEffect.of(faixa));
      } else {
        const atuais = new Map(dobras(estado).filter(f => !pilhas.some(p => p.from === f.from)).map(f => [estado.doc.lineAt(f.from).number, f]));
        for (const [n, fechar] of linhas) {
          if (n < 1 || n > estado.doc.lines) continue;
          const atual = atuais.get(n);
          const linha = estado.doc.line(n);
          const nova = !atual && fechar ? foldable(estado, linha.from, linha.to) : null;
          if (atual && !fechar) efeitos.push(unfoldEffect.of(atual));
          if (nova) efeitos.push(foldEffect.of(nova));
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
    faixas: () => view.state.field(campoFaixas),
    definirFaixas: (faixas) => view.dispatch({ effects: definirFaixas.of(faixas), annotations: externa.of(true) }),
    diagnosticos(itens) { view.dispatch({ effects: atualizarAvisos.of(itens) }); },
    removerDiagnostico(d) {
      const { state } = view;
      if (d.de < 0 || d.ate > state.doc.length || d.de >= d.ate) return;
      const linha = state.doc.lineAt(d.de);
      const to = linha.to === d.ate && linha.to < state.doc.length ? linha.to + 1 : d.ate;
      view.dispatch({ changes: { from: d.de, to }, userEvent: 'delete' });
    },
    abrir(caminho, novo, faixas, gerado = false, protegidas) {
      if (aberto) lugares.set(aberto, lugarAtual());
      aberto = caminho;
      const lugar = lugares.get(caminho);
      const ehBib = /\.bib$/iu.test(caminho);
      const extLinguagem = ehBib
        ? modoBibtex
        : /\.(?:tex|ltx|sty|cls|bst|bbx|cbx|clo|def|cfg|tikz|pgf)$/iu.test(caminho)
          ? StreamLanguage.define(stex)
          : [];
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: novo },
        selection: { anchor: Math.min(lugar?.cursor ?? 0, novo.length) },
        effects: [
          limparEditados.of(null),
          definirFaixas.of(faixas),
          modeloGerado.of(gerado),
          ...(protegidas ? [definirProtegidas.of(protegidas)] : []),
          linguagem.reconfigure(extLinguagem),
          ...(ehBib ? [] : [definirCitacoesBib.of(null)]),
        ],
        annotations: [externa.of(true), Transaction.addToHistory.of(false)],
      });
      // À parte: junto da troca, o CodeMirror limitaria o destino ao tamanho do texto anterior.
      view.dispatch({ effects: EditorView.scrollIntoView(Math.min(lugar?.topo ?? 0, novo.length), { y: 'start', yMargin: -(lugar?.desvio ?? 0) }), annotations: externa.of(true) });
    },
    definirTexto(novo, faixas, protegidas) {
      const antigo = texto();
      if (antigo === novo) {
        const effects: StateEffect<unknown>[] = [
          ...(faixas ? [definirFaixas.of(faixas)] : []),
          ...(protegidas ? [definirProtegidas.of(protegidas)] : []),
        ];
        if (effects.length) view.dispatch({ effects, annotations: externa.of(true) });
        return null;
      }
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
        effects: [
          ...(pontual ? [marcarEditado.of({ de, ate })] : []),
          ...(faixas ? [definirFaixas.of(faixas)] : []),
          ...(protegidas ? [definirProtegidas.of(protegidas)] : []),
        ],
        annotations: [externa.of(true), Transaction.addToHistory.of(false)],
      });
      if (!pontual) return null;
      apagarMarcaDepois();
      return { de, ate };
    },
    destacarEdicao({ de, ate }) {
      view.dispatch({ effects: marcarEditado.of({ de, ate: Math.min(ate, view.state.doc.length) }), annotations: externa.of(true) });
      apagarMarcaDepois();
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
    aoCitarUrl: (fn) => { citarUrl = fn; },
    substituirTrecho(de, ate, insert) {
      const max = view.state.doc.length;
      const a = Math.max(0, Math.min(de, max));
      const b = Math.max(a, Math.min(ate, max));
      view.dispatch({ changes: { from: a, to: b, insert }, selection: { anchor: a + insert.length }, userEvent: 'input', scrollIntoView: true });
    },
    catalogo: (fn) => { catalogo = fn; },
    definirContagemCitacoes: (contagens) => {
      view.dispatch({ effects: definirCitacoesBib.of(contagens), annotations: [externa.of(true)] });
    },
    alternarComentario() {
      toggleComment(view);
      view.focus();
    },
  };
}
