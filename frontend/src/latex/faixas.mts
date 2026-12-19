/**
 * Fronteiras dos blocos no código gerado, fora do texto.
 *
 * O `.tex` sai do gerador com `% meutemplate:bloco id=…` em volta de cada bloco. Quem edita
 * não vê isso: aqui os marcadores viram intervalos (`Faixa`), que o editor carrega junto com
 * as edições. O texto que aparece, se copia e se busca é LaTeX comum.
 */
import type { TrechoFonte } from '../ui/modo-latex.mts';

export interface Faixa { id: string; de: number; ate: number }

const ABRE = /^% meutemplate:bloco id=(\S+)\s*$/u;
const FECHA = /^% meutemplate:fim id=(\S+)\s*$/u;

/** Tira os marcadores e devolve o intervalo de cada bloco no texto limpo. */
export function separarMarcadores(marcado: string): { texto: string; faixas: Faixa[] } {
  const faixas: Faixa[] = [];
  const linhas: string[] = [];
  let tamanho = 0;
  let aberta: { id: string; de: number } | null = null;
  const fechar = (): void => {
    if (aberta && tamanho > aberta.de) faixas.push({ ...aberta, ate: tamanho - 1 });
    aberta = null;
  };
  for (const linha of marcado.split('\n')) {
    const abre = ABRE.exec(linha);
    if (abre) { fechar(); aberta = { id: abre[1], de: tamanho }; continue; }
    if (FECHA.test(linha)) { fechar(); continue; }
    linhas.push(linha);
    tamanho += linha.length + 1;
  }
  fechar();
  return { texto: linhas.join('\n'), faixas };
}

/** A faixa sob a posição; numa linha entre blocos, nenhuma. */
export function faixaEm(faixas: readonly Faixa[], pos: number): Faixa | null {
  let baixo = 0;
  let alto = faixas.length - 1;
  while (baixo <= alto) {
    const meio = (baixo + alto) >> 1;
    if (pos < faixas[meio].de) alto = meio - 1;
    else if (pos > faixas[meio].ate) baixo = meio + 1;
    else return faixas[meio];
  }
  return null;
}

/** A faixa sob a posição ou, entre blocos, a última que começa antes dela. */
export function faixaAte(faixas: readonly Faixa[], pos: number): Faixa | null {
  let achada: Faixa | null = null;
  for (const faixa of faixas) { if (faixa.de > pos) break; achada = faixa; }
  return achada;
}

const TITULO = /^\s*\\(?:chapterhead|subheading|mtoSubtitulo|mtoSemNumero|part|chapter|section|subsection|subsubsection)\b/u;
const AMBIENTE = /^\s*\\begin\s*\{([^{}]+)\}/u;
const DISPLAY = /^\s*\\\[/u;
/** Ambientes que o gerador escreve junto do texto do bloco, e não como bloco à parte. */
const INTERNOS = new Set(['document', 'comment', 'minipage', 'center', 'tabular', 'flushleft', 'flushright']);

interface Pedaco { de: number; ate: number }

/**
 * Parte um trecho onde começa ou termina título, ambiente ou `\[ \]`. Cada pedaço vira um
 * bloco; parágrafos de texto corrido continuam juntos.
 */
export function partirEstrutura(texto: string): Pedaco[] {
  const pedacos: Pedaco[] = [];
  let aberto: { de: number; ate: number; fecho: RegExp | null; fundo: number; titulo: boolean } | null = null;
  let pos = 0;
  const guardar = (): void => { if (aberto) pedacos.push({ de: aberto.de, ate: aberto.ate }); aberto = null; };
  for (const linha of texto.split('\n')) {
    const fim = pos + linha.length;
    if (aberto?.fecho) {
      aberto.ate = fim;
      for (const marca of linha.matchAll(aberto.fecho)) aberto.fundo += marca[1] === 'begin' ? 1 : -1;
      if (aberto.fundo <= 0) guardar();
    } else if (linha.trim()) {
      const ambiente = AMBIENTE.exec(linha)?.[1];
      const titulo = TITULO.test(linha);
      const estrutural = titulo || DISPLAY.test(linha) || (ambiente !== undefined && !INTERNOS.has(ambiente));
      // `\clearpage` e afins pertencem ao título que vem na linha seguinte.
      const soQuebra: boolean = !!aberto && /^(?:\s*\\(?:clearpage|cleardoublepage|newpage)\s*)+$/u.test(texto.slice(aberto.de, aberto.ate));
      if (aberto && ((estrutural && !soQuebra) || aberto.titulo)) guardar();
      if (!aberto) aberto = { de: pos + (linha.length - linha.trimStart().length), ate: fim, fecho: null, fundo: 0, titulo };
      aberto.ate = fim;
      aberto.titulo = titulo;
      if (estrutural && !titulo) {
        const nome = ambiente?.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
        const fecho: RegExp = nome ? new RegExp(`\\\\(begin|end)\\s*\\{${nome}\\}`, 'gu') : /\\\]/gu;
        let fundo = nome ? 0 : 1;
        for (const marca of linha.matchAll(fecho)) fundo += marca[1] === 'begin' ? 1 : -1;
        if (fundo > 0) { aberto.fecho = fecho; aberto.fundo = fundo; } else guardar();
      }
    }
    pos = fim + 1;
  }
  guardar();
  return pedacos;
}

const TEXTO_CORRIDO = (trecho: string): boolean => !TITULO.test(trecho) && !AMBIENTE.test(trecho) && !DISPLAY.test(trecho) && !/^\s*\\clear/u.test(trecho);

/**
 * Refaz as fronteiras depois de uma edição: texto novo entre blocos ganha faixa própria, um
 * bloco que passou a ter um título ou ambiente é dividido, e dois parágrafos que a pessoa
 * juntou viram um. Trechos que não mudaram ficam como estavam.
 */
export function refazerFaixas(
  texto: string, faixas: readonly Faixa[], base: ReadonlyMap<string, string>, entreBlocos: ReadonlySet<string>, novoId: () => string,
): Faixa[] {
  const inicio = /\\begin\s*\{document\}/u.exec(texto);
  const comeco = inicio ? inicio.index + inicio[0].length : 0;
  const final = texto.lastIndexOf('\\end{document}');
  const limite = inicio && final >= comeco ? final : texto.length;
  const saida: Faixa[] = [];
  const entrar = (faixa: Faixa): void => {
    const anterior = saida.at(-1);
    const entre = anterior ? texto.slice(anterior.ate, faixa.de) : '';
    if (anterior && !/\n\s*\n/u.test(entre) && !entre.trim()
      && (!entre.includes('\n') || (TEXTO_CORRIDO(texto.slice(anterior.de, anterior.ate)) && TEXTO_CORRIDO(texto.slice(faixa.de, faixa.ate))))) {
      anterior.ate = faixa.ate;
      return;
    }
    saida.push(faixa);
  };
  const novas = (de: number, ate: number): void => {
    // O que o gerador põe entre os blocos (`\gridend`, comentários) não é conteúdo.
    let grupo: Pedaco | null = null;
    const fechar = (): void => {
      if (grupo) for (const p of partirEstrutura(texto.slice(grupo.de, grupo.ate))) entrar({ id: novoId(), de: grupo.de + p.de, ate: grupo.de + p.ate });
      grupo = null;
    };
    let pos = de;
    for (const linha of texto.slice(de, ate).split('\n')) {
      const limpa = linha.trim();
      if (limpa && (entreBlocos.has(limpa) || limpa.startsWith('%'))) fechar();
      else if (limpa) { grupo ??= { de: pos, ate: pos }; grupo.ate = pos + linha.length; }
      pos += linha.length + 1;
    }
    fechar();
  };
  let cursor = comeco;
  for (const faixa of faixas) {
    if (faixa.ate <= faixa.de || !texto.slice(faixa.de, faixa.ate).trim()) continue;
    novas(cursor, Math.min(faixa.de, limite));
    const trecho = texto.slice(faixa.de, faixa.ate);
    const original = base.get(faixa.id);
    const pedacos = original === trecho.trim() ? [] : partirEstrutura(trecho);
    // Um bloco gerado já pode ter mais de uma parte (programa com título, figura com crédito).
    const partes = original === undefined ? 1 : Math.max(1, partirEstrutura(original).length);
    if (pedacos.length <= partes) entrar({ ...faixa });
    else pedacos.forEach((p, i) => entrar({ id: i ? novoId() : faixa.id, de: faixa.de + p.de, ate: faixa.de + p.ate }));
    cursor = Math.max(cursor, faixa.ate);
  }
  novas(cursor, limite);
  return saida;
}

export const trechosDasFaixas = (texto: string, faixas: readonly Faixa[]): TrechoFonte[] =>
  faixas.map(({ id, de, ate }) => ({ tipo: 'bloco', id, texto: texto.slice(de, ate).trim() }));

/** Linhas que o gerador escreveu fora dos blocos. */
export function linhasEntreBlocos(texto: string, faixas: readonly Faixa[]): Set<string> {
  const linhas = new Set<string>();
  let cursor = 0;
  for (const { de, ate } of [...faixas, { de: texto.length, ate: texto.length }]) {
    for (const linha of texto.slice(cursor, de).split('\n')) if (linha.trim()) linhas.add(linha.trim());
    cursor = ate;
  }
  return linhas;
}
