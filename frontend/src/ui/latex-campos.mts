import { escaparLaTeX } from '../inline.ts';

/** Vários campos compartilham um bloco e podem repetir a mesma palavra. */
export function trechoDoCampo(fonte: string, valor: string, inicio: number, fim: number) {
  let de = inicio;
  let ate = fim;
  if (de === ate) {
    while (de > 0 && /[\p{L}\p{N}]/u.test(valor[de - 1])) de--;
    while (ate < valor.length && /[\p{L}\p{N}]/u.test(valor[ate])) ate++;
  }
  const trecho = valor.slice(de, ate).trim();
  if (!trecho) return null;
  de += valor.slice(de, ate).indexOf(trecho);
  const prefixo = escaparLaTeX(valor.slice(0, de));
  const literal = escaparLaTeX(trecho);
  const campo = escaparLaTeX(valor);
  const pos = fonte.indexOf(campo);
  if (pos >= 0) return { de: pos + prefixo.length, ate: pos + prefixo.length + literal.length };

  // Alguns modelos separam nome e sobrenome ou removem o prefixo do curso.
  const padrao = literal.split(/\s+/u).map(p => p.replace(/[.*+?^{}$()|[\]\\]/gu, '\\$&')).join('(?:\\s+|\\}\\{)');
  const sufixo = escaparLaTeX(valor.slice(de + trecho.length));
  let melhor = null;
  let pontos = -1;
  for (const m of fonte.matchAll(new RegExp(padrao, 'giu'))) {
    const fim = m.index + m[0].length;
    let a = 0;
    let b = 0;
    while (a < Math.min(prefixo.length, 64) && prefixo.at(-1 - a) === fonte[m.index - 1 - a]) a++;
    while (b < Math.min(sufixo.length, 64) && sufixo[b] === fonte[fim + b]) b++;
    if (a + b <= pontos) continue;
    pontos = a + b;
    melhor = { de: m.index, ate: fim };
  }
  return melhor;
}
