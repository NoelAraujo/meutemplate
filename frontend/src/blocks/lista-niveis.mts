// Subitens de lista. O campo `itens` continua sendo uma linha por item; o nível
// é a quantidade de tabulações no começo da linha (0 a 3, os quatro níveis do
// `itemize`/`enumerate` do LaTeX).

export const NIVEL_MAXIMO = 3;

export interface ItemDeLista { nivel: number; texto: string }

export function lerItens(itens: unknown): ItemDeLista[] {
  return String(itens ?? '').split('\n').map((linha) => {
    const tabs = /^\t*/.exec(linha)![0].length;
    return { nivel: Math.min(tabs, NIVEL_MAXIMO), texto: linha.slice(tabs) };
  });
}

/** Nenhum item desce mais de um nível em relação ao anterior; o primeiro é 0. */
export function ajustarNiveis(itens: ItemDeLista[]): ItemDeLista[] {
  let anterior = -1;
  return itens.map((item) => {
    anterior = Math.max(0, Math.min(item.nivel, anterior + 1));
    return { nivel: anterior, texto: item.texto };
  });
}

export const escreverItens = (itens: ItemDeLista[]): string =>
  itens.map((item) => '\t'.repeat(item.nivel) + item.texto).join('\n');

/**
 * Tab (`delta` 1) ou Shift+Tab (-1) nos itens de `de` a `ate`. Ao recuar, os
 * subitens do último sobem junto, para não ficarem dois níveis abaixo do pai.
 */
export function mudarNivel(itens: ItemDeLista[], de: number, ate: number, delta: 1 | -1): ItemDeLista[] {
  const novos = ajustarNiveis(itens);
  let fim = ate;
  if (delta < 0) {
    const base = novos[ate]?.nivel ?? 0;
    while (base > 0 && fim + 1 < novos.length && novos[fim + 1].nivel > base) fim += 1;
  }
  for (let i = de; i <= fim && i < novos.length; i += 1) {
    novos[i].nivel = Math.max(0, Math.min(NIVEL_MAXIMO, novos[i].nivel + delta));
  }
  return ajustarNiveis(novos);
}

/** O número de cada item numa lista numerada: cada nível conta por si. */
export function numerarItens(niveis: number[]): number[] {
  const contadores: number[] = [];
  return niveis.map((nivel) => {
    contadores.length = nivel + 1;
    contadores[nivel] = (contadores[nivel] || 0) + 1;
    return contadores[nivel];
  });
}

/** Estilo do número em cada nível (atributo `type` do `<li>`). */
export function tipoDoNumero(nivel: number, alfabetica: boolean): string {
  return (alfabetica ? ['a', 'i', '1', 'A'] : ['1', 'a', 'i', 'A'])[nivel] ?? '1';
}
