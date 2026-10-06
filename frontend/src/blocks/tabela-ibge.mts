// Os sinais convencionais das normas tabulares do IBGE (1993), §4.8 — a ABNT
// NBR 14724:2024 §5.9 manda as tabelas seguirem o IBGE, então estes são os
// sinais que uma tabela acadêmica pode usar numa célula sem dado.
//
// Módulo PURO: nada de DOM, nada de projeto. Quem desenha é o bloco da tabela;
// aqui mora só o que a norma diz, para o editor poder conferir o que o autor
// escreveu — e para o teste poder citar a seção de cada sinal.

/** (sinal, significado, seção) na ordem do IBGE 1993 §4.8.1 a)–f). */
export const SINAIS_IBGE: ReadonlyArray<{ sinal: string; significado: string; secao: string }> = Object.freeze([
  { sinal: '–', significado: 'dado igual a zero NÃO resultante de arredondamento', secao: '4.8.1 a)' },
  { sinal: '...', significado: 'não se aplica', secao: '4.8.1 b)' },
  { sinal: '..', significado: 'dado não disponível', secao: '4.8.1 c)' },
  { sinal: 'X', significado: 'dado omitido para evitar individualização da informação', secao: '4.8.1 d)' },
  { sinal: '0', significado: 'zero resultante de arredondamento de valor originalmente positivo', secao: '4.8.1 e)' },
  { sinal: '-0', significado: 'zero resultante de arredondamento de valor originalmente negativo', secao: '4.8.1 f)' },
]);

/**
 * Os sinais ACEITOS numa célula, como texto exato. O traço aceita as duas
 * grafias (o IBGE escreve "`–` (ou `-`)"), e o zero aceita a casa decimal
 * ("0,0" / "-0,0"), que o IBGE cita junto.
 */
const ACEITOS = new Set(['–', '-', '...', '..', 'X', '0', '0,0', '-0', '-0,0']);

/** O sinal da célula, quando ela tem um; `null` quando é texto normal. */
export function sinalDaCelula(valor: unknown): string | null {
  const texto = String(valor ?? '').trim();
  return ACEITOS.has(texto) ? texto : null;
}

/** Os sinais IBGE presentes na tabela, sem repetição e na ordem em que aparecem. */
export function sinaisUsados(linhas: ReadonlyArray<ReadonlyArray<unknown>>): string[] {
  const vistos: string[] = [];
  // A primeira linha é o cabeçalho: não é célula de dado.
  for (const linha of linhas.slice(1)) {
    for (const celula of linha) {
      const sinal = sinalDaCelula(celula);
      if (sinal && !vistos.includes(sinal)) vistos.push(sinal);
    }
  }
  return vistos;
}

/**
 * As células de DADO que ficaram em branco. O IBGE não deixa a célula vazia: o
 * silêncio tem significado e é escrito com um dos sinais do §4.8.1.
 */
export function celulasVazias(
  linhas: ReadonlyArray<ReadonlyArray<unknown>>,
): Array<{ linha: number; coluna: number }> {
  const saida: Array<{ linha: number; coluna: number }> = [];
  linhas.slice(1).forEach((linha, i) => {
    linha.forEach((celula, j) => {
      if (!String(celula ?? '').trim()) saida.push({ linha: i + 1, coluna: j });
    });
  });
  return saida;
}

/**
 * §4.8.2: "quando houver sinais convencionais, eles devem ser apresentados em
 * **nota geral** com os respectivos significados". Devolve os sinais usados que
 * a nota NÃO explica — o editor avisa o autor com esta lista.
 */
export function sinaisNaoExplicados(
  linhas: ReadonlyArray<ReadonlyArray<unknown>>,
  nota: unknown,
): string[] {
  const texto = String(nota ?? '');
  return sinaisUsados(linhas).filter((sinal) => !texto.includes(sinal));
}
