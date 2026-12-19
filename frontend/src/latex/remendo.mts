/** Localiza uma mudança de texto dentro de um arquivo que o guarda escrito de outro jeito. */
const LETRA = /[\p{L}\p{N}]/u;
export const escaparRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
/** Espaço ou quebra simples; a linha em branco entre parágrafos só casa com outra linha em branco. */
const ESPACO = String.raw`(?:[^\S\n]|(?<!\n[^\S\n]*)\n(?![^\S\n]*\n))+`;
const flexivel = (s: string): string => s.split(/(\s+)/u)
  .map((parte, i) => (i % 2 ? (/\n\s*\n/u.test(parte) ? '\\s+' : ESPACO) : escaparRegex(parte))).join('');

/**
 * Onde está, dentro de `fonte`, o pedaço que difere entre `velho` e `novo`. Procura com o
 * contexto vizinho e o encolhe até achar; ambíguo mesmo sem contexto, desiste.
 */
export function remendo(fonte: string, velho: string, novo: string): { de: number; ate: number; texto: string } | null {
  if (!velho.trim() || velho === novo) return null;
  let p = 0;
  while (p < velho.length && p < novo.length && velho[p] === novo[p]) p += 1;
  let s = 0;
  while (s < velho.length - p && s < novo.length - p && velho[velho.length - 1 - s] === novo[novo.length - 1 - s]) s += 1;
  // Troca palavras inteiras: um pedaço de palavra apareceria em muitos lugares.
  while (p > 0 && LETRA.test(velho[p - 1])) p -= 1;
  while (s > 0 && LETRA.test(velho[velho.length - s])) s -= 1;
  const miolo = velho.slice(p, velho.length - s);
  const troca = novo.slice(p, novo.length - s);
  for (const largura of [80, 40, 20, 8, 0]) {
    const antes = velho.slice(Math.max(0, p - largura), p);
    const depois = velho.slice(velho.length - s, velho.length - s + largura);
    if (!miolo && !antes.trim() && !depois.trim()) return null;
    const achados = [...fonte.matchAll(new RegExp(`(${flexivel(antes)})(${flexivel(miolo)})${flexivel(depois)}`, 'gu'))];
    if (achados.length > 1) return null;
    if (achados.length) {
      const de = achados[0].index + achados[0][1].length;
      return { de, ate: de + achados[0][2].length, texto: troca };
    }
  }
  return null;
}
