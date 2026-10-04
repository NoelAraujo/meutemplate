// filepath: web/src/ui/arvore-blocos.mts
// ============================================================================
// A ÁRVORE DA LISTA DE BLOCOS — capítulo → seção → página → blocos.
//
// Funções PURAS, sem DOM: recebem a ordem do livro (ids), uma função que diz
// qual id é cabeçalho de quê, e o mapa de páginas; devolvem os grupos prontos
// para desenhar. É o mesmo padrão de `paginas-dos-blocos.mts`, e pela mesma
// razão: a conta fica testável no Node, sem navegador.
//
// A página continua sendo do PAGINADOR (`agruparPorPagina`), não do autor.
// Arrastar um bloco só muda a ORDEM dele no livro; o próximo desenho refaz os
// grupos de página com a paginação nova.
//
// O capítulo e a seção, ao contrário, são blocos DE VERDADE do documento: o id
// do cabeçalho é o id do bloco, e a linha do cabeçalho é a linha dele (com
// seleção, arrasto e ações). Este módulo só decide onde cada um abre grupo.
// ============================================================================

import { agruparPorPagina, type GrupoDePagina } from './paginas-dos-blocos.mts';

/** O que um id é, do ponto de vista da árvore. */
export type NivelDoCabecalho = 'cap' | 'sec' | null;

/** Uma seção: o bloco que a abre e as páginas com o conteúdo dela. */
export interface SecaoDaArvore {
  /** Id do bloco de seção que abre o grupo. */
  id: string;
  paginas: GrupoDePagina[];
}

/** Um capítulo: o bloco que o abre, o conteúdo antes da 1ª seção e as seções. */
export interface CapituloDaArvore {
  /** Id do bloco de capítulo que abre o grupo. */
  id: string;
  /** Blocos do capítulo que vêm ANTES da primeira seção dele. */
  avulsas: GrupoDePagina[];
  secoes: SecaoDaArvore[];
}

export interface ArvoreDaLista {
  /** O que vem antes do primeiro capítulo: páginas soltas, sem cabeçalho. */
  soltos: GrupoDePagina[];
  /** Seções que vieram antes de qualquer capítulo (documento sem capítulo). */
  secoesSoltas: SecaoDaArvore[];
  capitulos: CapituloDaArvore[];
}

/**
 * Monta a árvore a partir da ordem do livro.
 *
 * Um bloco que não é cabeçalho cai na seção corrente — ou, se ainda não houve
 * seção, no capítulo corrente — ou, se ainda não houve capítulo, em `soltos`.
 * As páginas são calculadas por grupo FECHADO (nunca atravessam um cabeçalho),
 * que é o que faz "Página 12" de um capítulo não se misturar com o seguinte.
 */
export function montarArvore(
  ids: readonly string[],
  nivelDe: (id: string) => NivelDoCabecalho,
  paginas: ReadonlyMap<string, number> | null | undefined,
): ArvoreDaLista {
  const arvore: ArvoreDaLista = { soltos: [], secoesSoltas: [], capitulos: [] };
  let capitulo: CapituloDaArvore | null = null;
  let secao: SecaoDaArvore | null = null;
  let pendentes: string[] = [];

  /** Fecha o grupo de páginas corrente no destino que estiver aberto. */
  const fecharPaginas = (): void => {
    if (!pendentes.length) return;
    const grupos = agruparPorPagina(pendentes, paginas);
    if (secao) secao.paginas.push(...grupos);
    else if (capitulo) capitulo.avulsas.push(...grupos);
    else arvore.soltos.push(...grupos);
    pendentes = [];
  };

  for (const id of ids) {
    const nivel = nivelDe(id);
    if (nivel === 'cap') {
      fecharPaginas();
      capitulo = { id, avulsas: [], secoes: [] };
      arvore.capitulos.push(capitulo);
      secao = null;
      continue;
    }
    if (nivel === 'sec') {
      fecharPaginas();
      secao = { id, paginas: [] };
      if (capitulo) capitulo.secoes.push(secao);
      else arvore.secoesSoltas.push(secao);
      continue;
    }
    pendentes.push(id);
  }
  fecharPaginas();
  return arvore;
}

/**
 * Todos os ids de bloco que a árvore cobre, na ordem do livro. Serve para quem
 * precisa conferir que nenhum bloco ficou de fora do desenho.
 */
export function idsDaArvore(arvore: ArvoreDaLista): string[] {
  const ids: string[] = [];
  const dasPaginas = (grupos: readonly GrupoDePagina[]): void => {
    for (const g of grupos) ids.push(...g.ids);
  };
  dasPaginas(arvore.soltos);
  for (const secao of arvore.secoesSoltas) {
    ids.push(secao.id);
    dasPaginas(secao.paginas);
  }
  for (const cap of arvore.capitulos) {
    ids.push(cap.id);
    dasPaginas(cap.avulsas);
    for (const secao of cap.secoes) {
      ids.push(secao.id);
      dasPaginas(secao.paginas);
    }
  }
  return ids;
}
