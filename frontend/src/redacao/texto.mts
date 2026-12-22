/** Utilidades de texto compartilhadas pela análise de redação (sem DOM). */

/**
 * Troca LaTeX inline por espaços do mesmo tamanho, preservando os offsets:
 * `$math$`, `\(..\)`, `\cmd{arg}` de citação/referência (cite, ref, label…),
 * outros comandos `\nome` e chaves soltas.
 */
export function mascararLatex(texto: string): string {
  const branco = (s: string) => s.replace(/[^\n]/g, ' ');
  return texto
    .replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, branco)
    .replace(/\\(?:[a-zA-Z]*cite[a-zA-Z]*|[a-zA-Z]*ref|label|url|href|footnote)\*?(?:\[[^\]]*\])*\{[^}]*\}/g, branco)
    .replace(/\\[a-zA-Z]+\*?/g, branco)
    .replace(/[{}]/g, ' ');
}

export interface Trecho { texto: string; inicio: number; fim: number }

/** Parágrafos separados por linha em branco (offsets no texto original). */
export function separarParagrafos(texto: string): Trecho[] {
  const saida: Trecho[] = [];
  const re = /\S[\s\S]*?(?=\n\s*\n|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const t = m[0].replace(/\s+$/, '');
    saida.push({ texto: t, inicio: m.index, fim: m.index + t.length });
  }
  return saida;
}

const ABREV = new Set(['dr', 'dra', 'prof', 'profa', 'sr', 'sra', 'fig', 'tab', 'eq', 'p', 'pp', 'cap', 'cf', 'ex', 'etc', 'al', 'vol', 'v', 'n', 'ed', 'apud', 'obs']);

/** Frases de um trecho (já mascarado), com offsets relativos ao `base`. */
export function separarFrases(texto: string, base = 0): Trecho[] {
  const saida: Trecho[] = [];
  let ini = 0;
  const re = /[.!?…]+(?=\s|$)/g;
  let m: RegExpExecArray | null;
  const fechar = (fim: number) => {
    const bruto = texto.slice(ini, fim);
    const lead = bruto.length - bruto.trimStart().length;
    const t = bruto.trim();
    if (t) saida.push({ texto: t, inicio: base + ini + lead, fim: base + ini + lead + t.length });
  };
  while ((m = re.exec(texto))) {
    const antes = texto.slice(ini, m.index);
    const ult = (antes.match(/([\p{L}]+)$/u)?.[1] ?? '').toLowerCase();
    if (m[0] === '.' && (ABREV.has(ult) || /^\p{L}$/u.test(ult))) continue;
    fechar(m.index + m[0].length);
    ini = m.index + m[0].length;
  }
  fechar(texto.length);
  return saida;
}

const RE_PALAVRA = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

export function palavras(texto: string, base = 0): Trecho[] {
  return [...texto.matchAll(RE_PALAVRA)].map((m) => ({ texto: m[0], inicio: base + m.index!, fim: base + m.index! + m[0].length }));
}

export function contarPalavras(texto: string): number {
  return palavras(texto).length;
}
