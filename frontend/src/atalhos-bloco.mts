// Regras da edição fluida que não dependem do DOM: o que um começo de linha
// quer dizer e como um texto colado se separa em blocos.

import { ajustarNiveis, escreverItens, lerItens } from './blocks/lista-niveis.mts';

/** Um bloco reconhecido. `texto` é o conteúdo sem a marca que o identificou. */
export interface BlocoReconhecido {
  tipo: 'paragrafo' | 'secao' | 'subsecao' | 'subsubsecao' | 'lista' | 'citacao' | 'codigo' | 'equacao';
  texto: string;
  /** Só em listas: `nao` é a numerada (mesmo valor do campo `marcada`). */
  marcada?: 'sim' | 'nao';
}

const TITULOS = ['secao', 'subsecao', 'subsubsecao'] as const;

/**
 * O atalho digitado antes do cursor, num parágrafo. `antes` é tudo o que está à
 * esquerda do cursor; `depois`, o que sobra à direita.
 */
export function reconhecerAtalho(antes: string, depois: string): Omit<BlocoReconhecido, 'texto'> | null {
  const inicio = antes.replace(/​/g, '').replace(/ /g, ' ');
  const titulo = /^(#{1,3}) $/.exec(inicio);
  if (titulo) return { tipo: TITULOS[titulo[1].length - 1] };
  if (/^[-*] $/.test(inicio)) return { tipo: 'lista', marcada: 'sim' };
  if (/^1[.)] $/.test(inicio)) return { tipo: 'lista', marcada: 'nao' };
  if (inicio === '> ') return { tipo: 'citacao' };
  // Código e equação nascem vazios: com texto à direita, não há conversão.
  if (depois.replace(/[\s​]/g, '')) return null;
  if (inicio === '```') return { tipo: 'codigo' };
  if (inicio === '$$') return { tipo: 'equacao' };
  return null;
}

/**
 * Separa um texto colado. Só marcas claras mudam o tipo (`#`, `-`, `1.`, `>`,
 * numeração de seção); linha em branco separa parágrafos e uma quebra solta
 * continua o mesmo parágrafo, como no texto copiado de um PDF.
 */
export function separarColado(texto: string): BlocoReconhecido[] {
  const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
  const blocos: BlocoReconhecido[] = [];
  // O bloco que ainda aceita linhas de continuação.
  let aberto: BlocoReconhecido | null = null;
  const recuos: number[] = [];
  const novo = (bloco: BlocoReconhecido, continua: boolean): void => {
    blocos.push(bloco);
    aberto = continua ? bloco : null;
  };
  const emBranco = (i: number): boolean => !(linhas[i] ?? '').trim();

  for (let i = 0; i < linhas.length; i += 1) {
    const linha = linhas[i].trim();
    if (!linha) { aberto = null; continue; }
    if (linha.startsWith('```')) {
      const codigo: string[] = [];
      while (++i < linhas.length && !linhas[i].trim().startsWith('```')) codigo.push(linhas[i]);
      novo({ tipo: 'codigo', texto: codigo.join('\n') }, false);
      continue;
    }
    let m = /^\$\$(.+)\$\$$/.exec(linha);
    if (m) { novo({ tipo: 'equacao', texto: m[1].trim() }, false); continue; }
    m = /^(#{1,3})\s+(.+)$/.exec(linha);
    if (m) { novo({ tipo: TITULOS[m[1].length - 1], texto: m[2] }, false); continue; }
    // "2.1 Método": numeração de dois ou três níveis. Com um nível só ("2
    // Método") exige a linha isolada, para não confundir com prosa.
    m = /^(\d{1,2}(?:\.\d{1,2}){0,2})\s+(\p{Lu}.{0,79})$/u.exec(linha);
    if (m && !/[.;:,!?]$/.test(linha) && (m[1].includes('.') || (emBranco(i - 1) && emBranco(i + 1)))) {
      novo({ tipo: TITULOS[m[1].split('.').length - 1], texto: m[2] }, false);
      continue;
    }
    const marcador = /^[-*•]\s+(.+)$/.exec(linha);
    const numero = /^\d{1,3}[.)]\s+(.+)$/.exec(linha);
    if (marcador || numero) {
      const marcada = marcador ? 'sim' : 'nao';
      // O recuo da linha colada vira subitem: vale a profundidade relativa,
      // qualquer que seja a largura usada (tab, 2 ou 4 espaços).
      const largura = /^[ \t]*/.exec(linhas[i])![0].replace(/\t/g, '    ').length;
      if (blocos[blocos.length - 1]?.tipo !== 'lista') recuos.length = 0;
      while (recuos.length && largura < recuos[recuos.length - 1]) recuos.pop();
      if (!recuos.length || largura > recuos[recuos.length - 1]) recuos.push(largura);
      const item = '\t'.repeat(recuos.length - 1) + (marcador ?? numero)![1];
      const anterior = blocos[blocos.length - 1];
      if (anterior?.tipo === 'lista' && anterior.marcada === marcada) {
        anterior.texto += `\n${item}`;
        aberto = anterior;
      } else novo({ tipo: 'lista', texto: item, marcada }, true);
      continue;
    }
    m = /^>\s?(.*)$/.exec(linha);
    if (m) {
      const anterior: BlocoReconhecido | null = aberto;
      if (anterior?.tipo === 'citacao') anterior.texto += ` ${m[1]}`;
      else novo({ tipo: 'citacao', texto: m[1] }, true);
      continue;
    }
    const corrente: BlocoReconhecido | null = aberto;
    if (corrente) corrente.texto += ` ${linha}`;
    else novo({ tipo: 'paragrafo', texto: linha }, true);
  }
  for (const bloco of blocos) {
    if (bloco.tipo === 'lista') bloco.texto = escreverItens(ajustarNiveis(lerItens(bloco.texto)));
  }
  return blocos;
}
