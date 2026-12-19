/**
 * Parte do documento (`\part`): um capítulo com `dados.parte`, a palavra impressa com o número
 * ("Parte", "Part"). Conta em romanos, fora da numeração dos capítulos. Vazio é ausência.
 */
export const palavraDaParte = (dados: Record<string, unknown> | undefined): string => String(dados?.parte ?? '').trim();

export function romano(n: number): string {
  const valores: Array<[number, string]> = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let resto = n;
  return valores.map(([valor, letra]) => {
    const vezes = Math.floor(resto / valor);
    resto -= vezes * valor;
    return letra.repeat(vezes);
  }).join('');
}

/** "Parte I"; vazio na parte sem número (`\part*`). */
export const rotuloDaParte = (dados: Record<string, unknown> | undefined, numero: string | undefined): string =>
  palavraDaParte(dados) && numero ? `${palavraDaParte(dados)} ${numero}` : '';
