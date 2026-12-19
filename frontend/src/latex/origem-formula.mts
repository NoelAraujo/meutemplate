/**
 * Origem de uma fórmula em linha no fonte: dada a linha (1-based) e a ordem (0-based) da fórmula
 * dentro dela, devolve o intervalo [de, ate) UTF-16 do conteúdo interno, sem `$` nem `\(`/`\)`.
 * Módulo puro. Na dúvida (`$$`, fórmula que não fecha na linha, ordem fora do alcance) devolve null.
 */
export interface IntervaloFormula { de: number; ate: number }

export function resolverOrigemFormula(texto: string, linha: number, mathOrd: number): IntervaloFormula | null {
  if (!Number.isInteger(linha) || linha < 1 || !Number.isInteger(mathOrd) || mathOrd < 0) return null;
  let ini = 0;
  for (let n = 1; n < linha; n++) {
    const q = texto.indexOf('\n', ini);
    if (q < 0) return null;
    ini = q + 1;
  }
  let fimLinha = texto.indexOf('\n', ini);
  if (fimLinha < 0) fimLinha = texto.length;
  const achadas: IntervaloFormula[] = [];
  for (let i = ini; i < fimLinha; i++) {
    const c = texto[i];
    if (c === '%') break;
    if (c === '\\') {
      if (texto[i + 1] === '(') {
        const f = texto.indexOf('\\)', i + 2);
        if (f < 0 || f >= fimLinha) return null;
        achadas.push({ de: i + 2, ate: f });
        i = f + 1;
      } else i++;
    } else if (c === '$') {
      if (texto[i + 1] === '$') return null;
      let f = i + 1;
      while (f < fimLinha && texto[f] !== '$') f += texto[f] === '\\' ? 2 : 1;
      if (f >= fimLinha) return null;
      achadas.push({ de: i + 1, ate: f });
      i = f;
    }
  }
  return achadas[mathOrd] ?? null;
}
