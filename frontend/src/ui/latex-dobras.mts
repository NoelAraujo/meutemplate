import { EditorState } from '@codemirror/state';
import { foldEffect, foldService } from '@codemirror/language';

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

export const MARCADOR = /^% meutemplate:(?:bloco|fim) id=\S+\s*$/u;

/**
 * Dobrar: `\begin{x}` … `\end{x}` (respeitando aninhamento do mesmo ambiente) e `\section`-like até o
 * próximo título de mesmo nível ou acima. Dobra de verdade só o miolo; as linhas do cabeçalho ficam.
 */
const NIVEIS = ['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph'];
export const RE_BEGIN = /^\s*\\begin\{([^}]+)\}/u;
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
    for (let n = linha.number + 1; n <= doc.lines; n++) {
      const t = doc.line(n).text;
      if (/^\s*\\end\{document\}/u.test(t) || grupoTextual(t)) break;
      if (grupo === 'pretextuais' && MARCADOR.test(t)) break;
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
    if (t.trim() !== '' && !MARCADOR.test(t)) ultima = n;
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
export function dobrasDaPilha(texto: string, ocultos: ReadonlyMap<string, string>,
  pre: boolean, pos: boolean, referencias: boolean): DobraPilha[] {
  const faixas: DobraPilha[] = [];
  let inicio = 0;
  let bloco: { id: string; inicio: number } | undefined;
  let grupo: GrupoTextual | undefined;
  let corte = -1;
  let primeiroPos = false;
  for (const linha of texto.split('\n')) {
    const fim = inicio + linha.length;
    const marca = /^% meutemplate:(bloco|fim) id=(\S+)/u.exec(linha);
    const cabecalho = grupoTextual(linha);
    if (cabecalho) {
      grupo = cabecalho;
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
    if (grupo && ((grupo === 'pretextuais' && marca) || /^\\end\{document\}/u.test(linha) || fim === texto.length)) {
      const to = marca || linha.startsWith('\\end{document}') ? inicio - 1 : fim;
      if (corte >= 0 && to > corte && (grupo === 'pretextuais' ? pre : pos)) {
        faixas.push({ from: corte, to, grupo });
      }
      grupo = undefined;
    }
    if (marca?.[1] === 'bloco') bloco = { id: marca[2], inicio: fim + 1 };
    if (marca?.[1] === 'fim' && bloco?.id === marca[2]) {
      const capitulo = ocultos.get(bloco.id);
      if (capitulo && inicio - 1 > bloco.inicio) {
        const anterior = faixas.at(-1);
        if (anterior?.capitulo === capitulo && !texto.slice(anterior.to, bloco.inicio).replace(/^% meutemplate:.*$/gmu, '').trim()) {
          anterior.to = inicio - 1;
        } else faixas.push({ from: bloco.inicio, to: inicio - 1, capitulo });
      }
      bloco = undefined;
    }
    inicio = fim + 1;
  }
  return faixas;
}
