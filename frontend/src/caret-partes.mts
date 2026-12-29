// ============================================================================
// O CURSOR NUM TEXTO PARTIDO ENTRE FOLHAS.
//
// Um parágrafo que não cabe na folha é desenhado em várias partes, e o corte
// anda a cada repaginação. Guardar "parte 1, caractere 900" não basta: depois do
// desenho a parte 1 pode ter 700 e o cursor ficava preso no fim dela, com o que
// se digitasse entrando no meio da frase. A posição que sobrevive é a do TEXTO
// INTEIRO, contando o espaço de cada corte (que a folha não desenha).
// ============================================================================

/** Uma parte: quantos caracteres mostra e quantos o corte ANTES dela escondeu. */
export interface ParteDeTexto { tamanho: number; corte: number }

/** Da posição dentro de uma parte para a do texto inteiro. */
export function posicaoNoTodo(partes: readonly ParteDeTexto[], indice: number, offset: number): number {
  let total = offset;
  for (let i = 0; i < indice; i += 1) total += partes[i].tamanho + partes[i + 1].corte;
  return total;
}

/**
 * Da posição no texto inteiro para a parte de agora. Num corte sem espaço, o fim
 * de uma parte e o começo da seguinte são a mesma posição: `noInicio` diz de que
 * lado o cursor estava.
 */
export function parteDaPosicao(partes: readonly ParteDeTexto[], posicao: number, noInicio = false): { indice: number; offset: number } {
  let resto = posicao;
  for (let i = 0; i < partes.length - 1; i += 1) {
    const { tamanho } = partes[i];
    const { corte } = partes[i + 1];
    if (resto < tamanho || (resto === tamanho && !(noInicio && corte === 0))) return { indice: i, offset: resto };
    resto = Math.max(0, resto - tamanho - corte);
  }
  const ultima = Math.max(0, partes.length - 1);
  return { indice: ultima, offset: Math.min(resto, partes[ultima]?.tamanho ?? 0) };
}
