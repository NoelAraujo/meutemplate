import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { foldEffect, foldService } from '@codemirror/language';
import { faixaEm, type Faixa } from '../latex/faixas.mts';

/** Onde cada bloco da folha está no texto. Acompanha as edições; o editor não desenha nada com isso. */
export const definirFaixas = StateEffect.define<readonly Faixa[]>();
export const campoFaixas = StateField.define<readonly Faixa[]>({
  create: () => [],
  update(atual, tr) {
    for (const efeito of tr.effects) if (efeito.is(definirFaixas)) return efeito.value;
    if (!tr.docChanged || !atual.length) return atual;
    return atual.map((f) => ({ id: f.id, de: tr.changes.mapPos(f.de, -1), ate: tr.changes.mapPos(f.ate, 1) })).filter((f) => f.ate > f.de);
  },
});

// Os comandos do teclado, o menu e a sincronização podem combinar dobras.
// Ordene as posições finais antes que o CodeMirror crie o conjunto de intervalos.
export const ordenarDobras = EditorState.transactionFilter.of(tr => {
  if (tr.effects.length < 2) return tr;
  const dobras = tr.effects.filter(efeito => efeito.is(foldEffect));
  if (!dobras.some((d, i) => i > 0 && d.value.from < dobras[i - 1].value.from)) return tr;
  dobras.sort((a, b) => a.value.from - b.value.from);
  let i = 0;
  const effects = tr.effects.map(efeito => efeito.is(foldEffect) ? dobras[i++] : efeito);
  return { ...tr, effects };
});

/**
 * Dobrar: `\begin{x}` … `\end{x}` (respeitando aninhamento do mesmo ambiente) e `\section`-like até o
 * próximo título de mesmo nível ou acima. Dobra de verdade só o miolo; as linhas do cabeçalho ficam.
 */
const NIVEIS = ['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph'];
const RE_BEGIN = /^\s*\\begin\{([^}]+)\}/u;
export function nivelTitulo(t: string): number {
  const m = /^\s*(?:\\mtoSemNumero\{\s*)?\\(part|chapterhead|chapter|section|subsection|subsubsection|paragraph|subheading|mtoSubtitulo)\*?\s*[{[](\d*)/u.exec(t);
  if (!m) return -1;
  if (m[1] === 'chapterhead') return 1;
  if (m[1] === 'subheading') return 2;
  if (m[1] === 'mtoSubtitulo') return Number(m[2]) || 3;
  return NIVEIS.indexOf(m[1]);
}

export type GrupoTextual = 'pretextuais' | 'postextuais';

export function grupoTextual(texto: string): GrupoTextual | undefined {
  if (/^%\s*=+\s*pré-textuais\b/iu.test(texto)) return 'pretextuais';
  if (/^%\s*=+\s*pós-textuais\b/iu.test(texto)) return 'postextuais';
}

export const dobrarLatex = foldService.of((estado, deLinha) => {
  const doc = estado.doc;
  const linha = doc.lineAt(deLinha);
  const grupo = grupoTextual(linha.text);
  if (grupo) {
    let fim = linha.number;
    const capa = grupo === 'pretextuais' ? faixaEm(estado.field(campoFaixas, false) ?? [], linha.from) : null;
    for (let n = linha.number + 1; n <= doc.lines; n++) {
      const t = doc.line(n).text;
      if (/^\s*\\end\{document\}/u.test(t) || grupoTextual(t)) break;
      if (capa && doc.line(n).from > capa.ate) break;
      if (t.trim()) fim = n;
    }
    return fim > linha.number ? { from: linha.to, to: doc.line(fim).to } : null;
  }
  const abre = RE_BEGIN.exec(linha.text);
  if (abre) {
    const nome = abre[1];
    let fundo = 0;
    for (let n = linha.number; n <= doc.lines; n += 1) {
      const t = doc.line(n).text;
      for (const m of t.matchAll(/\\(begin|end)\{([^}]+)\}/gu)) {
        if (m[2] !== nome) continue;
        fundo += m[1] === 'begin' ? 1 : -1;
        if (fundo === 0) {
          if (n === linha.number) return null;
          const anterior = doc.line(n - 1);
          return n - 1 > linha.number || anterior.length > 0 ? { from: linha.to, to: anterior.to } : null;
        }
      }
    }
    return null;
  }
  const nivel = nivelTitulo(linha.text);
  if (nivel < 0) return null;
  let ultima = linha.number;
  for (let n = linha.number + 1; n <= doc.lines; n += 1) {
    const t = doc.line(n).text;
    if (grupoTextual(t) || /^% Só entram na lista/u.test(t)) break;
    const outro = nivelTitulo(t);
    if (outro >= 0 && outro <= nivel) {
      if (/^\s*\\clearpage\s*$/u.test(doc.line(ultima).text)) ultima--;
      break;
    }
    if (/^\s*\\end\{document\}/u.test(t)) break;
    if (t.trim() !== '') ultima = n;
  }
  return ultima > linha.number ? { from: linha.to, to: doc.line(ultima).to } : null;
});

export interface DobraPilha {
  from: number;
  to: number;
  capitulo?: string;
  grupo?: GrupoTextual;
}

/** Só recolhe blocos que não aparecem em nenhuma parte da página visível. */
export function dobrasDaPilha(texto: string, blocos: readonly Faixa[], ocultos: ReadonlyMap<string, string>,
  pre: boolean, pos: boolean, referencias: boolean): DobraPilha[] {
  const dobras: DobraPilha[] = [];
  let grupo: GrupoTextual | undefined;
  let corte = -1;
  let primeiroPos = false;
  let limite = Infinity;
  let inicio = 0;
  const fechar = (ate: number): void => {
    if (grupo && corte >= 0 && ate > corte && (grupo === 'pretextuais' ? pre : pos)) dobras.push({ from: corte, to: ate, grupo });
    grupo = undefined;
  };
  for (const linha of texto.split('\n')) {
    const fim = inicio + linha.length;
    if (grupo && inicio > limite) fechar(limite);
    const cabecalho = grupoTextual(linha);
    if (cabecalho) {
      grupo = cabecalho;
      limite = grupo === 'pretextuais' ? faixaEm(blocos, inicio)?.ate ?? Infinity : Infinity;
      corte = grupo === 'postextuais' && referencias ? fim : -1;
      primeiroPos = false;
    } else if (grupo === 'pretextuais' && pre && corte < 0
      && /^\s*\\(?:maketitle|imprimircapa|clear(?:double)?page)\s*$/u.test(linha)) {
      corte = fim;
    } else if (grupo === 'postextuais' && !referencias && corte < 0
      && /^\\mto(?:apendice|anexo|glossario)\{/u.test(linha)) {
      if (primeiroPos) corte = inicio - 1;
      primeiroPos = true;
    }
    if (grupo && linha.startsWith('\\end{document}')) fechar(inicio - 1);
    else if (grupo && fim === texto.length) fechar(fim);
    inicio = fim + 1;
  }
  let anterior: DobraPilha | undefined;
  for (const { id, de, ate } of blocos) {
    const capitulo = ocultos.get(id);
    if (!capitulo || ate <= de) continue;
    if (anterior?.capitulo === capitulo && !texto.slice(anterior.to, de).trim()) anterior.to = ate;
    else dobras.push(anterior = { from: de, to: ate, capitulo });
  }
  return dobras.sort((a, b) => a.from - b.from);
}
