/**
 * Janela visível do painel LaTeX.
 *
 * O textarea guarda o arquivo inteiro. O realce e os números de linha só
 * existem para as linhas perto da rolagem. Sem quebra, cada linha tem 19px.
 * Com quebra, a altura é 19px vezes as fileiras monospace (tabulação de 2,
 * quebra no espaço e, se a palavra não cabe, no caractere). Os números
 * espelham `bancada.css` (13px/19px e o padding de 8px do código).
 */
import { htmlDoLatex } from './latex-realce.mts';

export const ALTURA_LINHA_PAINEL = 19;
export const PADDING_TOPO_PAINEL = 8;
/** Linhas extras acima e abaixo do que cabe na tela, para a rolagem não pintar a cada pixel. */
export const FOLGA_LINHAS_PAINEL = 80;

export interface JanelaLinhas {
  inicio: number;
  fim: number;
}

export interface PassoMarcador {
  /** Fim do marcador no texto. O cursor só o enxerga quando já passou daqui. */
  fim: number;
  id: string | null;
}

/** Índice do primeiro caractere de cada linha, mais um sentinela no fim do texto. */
export function iniciosDeLinha(texto: string): Uint32Array {
  let total = 1;
  for (let i = 0; i < texto.length; i += 1) if (texto.charCodeAt(i) === 10) total += 1;
  const inicios = new Uint32Array(total + 1);
  let linha = 1;
  for (let i = 0; i < texto.length; i += 1) {
    if (texto.charCodeAt(i) === 10) inicios[linha++] = i + 1;
  }
  inicios[total] = texto.length;
  return inicios;
}

/** Linha (a partir de 0) que contém o offset. */
export function linhaDoOffset(inicios: Uint32Array, offset: number): number {
  const ultima = inicios.length - 2;
  let lo = 0;
  let hi = ultima;
  while (lo < hi) {
    const meio = (lo + hi + 1) >> 1;
    if (inicios[meio] <= offset) lo = meio;
    else hi = meio - 1;
  }
  return lo;
}

export function janelaDeLinhas(scrollTop: number, altura: number, total: number, folga: number): JanelaLinhas {
  const linhas = Math.max(1, total);
  const inicioVisivel = Math.max(0, Math.floor(Math.max(0, scrollTop) / ALTURA_LINHA_PAINEL));
  const fimVisivel = Math.min(
    linhas,
    Math.max(inicioVisivel + 1, Math.ceil((Math.max(0, scrollTop) + Math.max(0, altura)) / ALTURA_LINHA_PAINEL)),
  );
  return {
    inicio: Math.max(0, inicioVisivel - folga),
    fim: Math.min(linhas, fimVisivel + folga),
  };
}

export function janelaCobre(pronta: JanelaLinhas, necessaria: JanelaLinhas): boolean {
  return pronta.inicio <= necessaria.inicio && pronta.fim >= necessaria.fim && pronta.fim > pronta.inicio;
}

/** Soma das alturas: `prefixo[i]` é o topo da linha `i`. */
export function prefixoDeAlturas(alturas: Uint16Array): Uint32Array {
  const prefixo = new Uint32Array(alturas.length + 1);
  for (let i = 0; i < alturas.length; i += 1) prefixo[i + 1] = prefixo[i] + alturas[i];
  return prefixo;
}

/** Soma `delta` px a partir da linha seguinte a `linha`. */
export function somarPrefixo(prefixo: Uint32Array, desde: number, delta: number): void {
  if (!delta) return;
  for (let i = desde; i < prefixo.length; i += 1) prefixo[i] += delta;
}

/** Janela pela altura acumulada. Com alturas iguais a 19px, coincide com `janelaDeLinhas`. */
export function janelaPorPrefixo(prefixo: Uint32Array, scrollTop: number, altura: number, folga: number): JanelaLinhas {
  const total = prefixo.length - 1;
  if (total <= 0) return { inicio: 0, fim: 0 };
  const topo = Math.max(0, scrollTop);
  let lo = 0;
  let hi = total - 1;
  while (lo < hi) {
    const meio = (lo + hi + 1) >> 1;
    if (prefixo[meio] <= topo) lo = meio;
    else hi = meio - 1;
  }
  const inicioVisivel = lo;
  const pixelFim = topo + Math.max(0, altura);
  lo = 0;
  hi = total;
  while (lo < hi) {
    const meio = (lo + hi) >> 1;
    if (prefixo[meio] < pixelFim) lo = meio + 1;
    else hi = meio;
  }
  const fimVisivel = Math.max(inicioVisivel + 1, Math.min(total, lo));
  return {
    inicio: Math.max(0, inicioVisivel - folga),
    fim: Math.min(total, fimVisivel + folga),
  };
}

const TABULACAO = 2;

function avancoTab(coluna: number): number {
  return TABULACAO - (coluna % TABULACAO);
}

/**
 * Fileira e coluna do cursor `ate` dentro de uma linha lógica.
 * A quebra é a do CSS `pre-wrap` + `overflow-wrap: anywhere` em fonte monospace.
 */
export function lugarNaLinha(texto: string, ate: number, colunas: number): { fileira: number; coluna: number } {
  if (colunas < 1) return { fileira: 0, coluna: 0 };
  const limite = Math.max(0, Math.min(ate, texto.length));
  let fileira = 0;
  let coluna = 0;
  let i = 0;
  while (i < texto.length) {
    if (texto[i] === ' ' || texto[i] === '\t') {
      const passo = texto[i] === ' ' ? 1 : avancoTab(coluna);
      if (coluna > 0 && coluna + passo > colunas) {
        if (i >= limite) return { fileira, coluna };
        fileira += 1;
        coluna = 0;
        continue;
      }
      if (i >= limite) return { fileira, coluna };
      coluna += passo;
      i += 1;
      continue;
    }
    let fim = i + 1;
    while (fim < texto.length && texto[fim] !== ' ' && texto[fim] !== '\t') fim += 1;
    const largura = fim - i;
    if (coluna > 0 && largura > colunas - coluna && largura <= colunas) {
      if (i >= limite) return { fileira, coluna };
      fileira += 1;
      coluna = 0;
      continue;
    }
    while (i < fim) {
      if (coluna >= colunas) {
        fileira += 1;
        coluna = 0;
      }
      const toma = Math.min(colunas - coluna, fim - i);
      if (limite < i + toma) {
        if (limite <= i) return { fileira, coluna };
        return { fileira, coluna: coluna + limite - i };
      }
      coluna += toma;
      i += toma;
    }
  }
  return { fileira, coluna };
}

/** Quantas fileiras de `colunas` a linha ocupa. Linha vazia ocupa uma. */
export function fileirasDaLinha(texto: string, colunas: number): number {
  return lugarNaLinha(texto, texto.length, colunas).fileira + 1;
}

export function textoDaLinha(texto: string, inicios: Uint32Array, linha: number): string {
  const de = inicios[linha] ?? 0;
  let ate = inicios[linha + 1] ?? de;
  if (ate > de && texto.charCodeAt(ate - 1) === 10) ate -= 1;
  return texto.slice(de, ate);
}

/**
 * Realce só das linhas `[inicio, fim)`. O resultado é o mesmo de `htmlDoLatex`
 * no trecho, porque o pintor não deixa um token atravessar a quebra de linha.
 */
export function htmlDaLinha(texto: string, inicios: Uint32Array, linha: number): string {
  const de = inicios[linha];
  let ate = inicios[linha + 1];
  if (ate > de && texto.charCodeAt(ate - 1) === 10) ate -= 1;
  return htmlDoLatex(texto.slice(de, ate));
}

export function htmlDasLinhas(texto: string, inicios: Uint32Array, inicio: number, fim: number): string {
  let saida = '';
  for (let i = inicio; i < fim; i += 1) {
    if (i > inicio) saida += '\n';
    saida += htmlDaLinha(texto, inicios, i);
  }
  return saida;
}

/** Move os inícios de linha depois de uma edição que não criou nem apagou quebra. */
export function deslocarInicios(inicios: Uint32Array, desde: number, delta: number, tamanho: number): void {
  for (let i = 0; i < inicios.length; i += 1) if (inicios[i] > desde) inicios[i] += delta;
  inicios[inicios.length - 1] = tamanho;
}

/**
 * Estado do bloco sob o cursor depois de cada marcador `% meutemplate:bloco/fim`.
 * A regra é a do painel: vale o último `bloco` que o cursor já passou, até um
 * `fim` que comece depois dele.
 */
export function indiceDeMarcadores(texto: string): PassoMarcador[] {
  const passos: PassoMarcador[] = [];
  let abreEm = -1;
  let abreId: string | null = null;
  let fechaEm = -1;
  for (const marca of texto.matchAll(/% meutemplate:(bloco|fim) id=(\S+)/gu)) {
    const inicio = marca.index ?? 0;
    if (marca[1] === 'bloco') {
      abreEm = inicio;
      abreId = marca[2];
    } else fechaEm = inicio;
    const fechado = abreId !== null && fechaEm > abreEm;
    passos.push({ fim: inicio + marca[0].length, id: fechado ? null : abreId });
  }
  return passos;
}

export function idNaPosicao(passos: readonly PassoMarcador[], cursor: number): string | null {
  let lo = 0;
  let hi = passos.length;
  while (lo < hi) {
    const meio = (lo + hi) >> 1;
    if (passos[meio].fim <= cursor) lo = meio + 1;
    else hi = meio;
  }
  return lo === 0 ? null : passos[lo - 1].id;
}
