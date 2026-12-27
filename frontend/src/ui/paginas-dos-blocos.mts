// filepath: web/src/ui/paginas-dos-blocos.mts
// ============================================================================
// EM QUE PÁGINA CADA BLOCO CAI — funções puras, sem DOM.
//
// A lista de blocos da esquerda é agrupada por página (ui/listas.js). As
// páginas NÃO são do usuário: saem do paginador a cada desenho. Arrastar um
// bloco para o grupo de outra página só muda a ORDEM dele no livro; o
// paginador refaz as páginas em seguida.
// ============================================================================

/**
 * Item de coluna paginada: cada fatia guarda o id do bloco original (`f.id`;
 * as de palavras, em `f.base.id`).
 */
interface ItemPaginado {
  f?: {
    base?: { id?: string };
    id?: string;
  };
}

/** Coluna de uma página (`nota` ou `texto`), com os itens que couberam nela. */
interface ColunaPaginada {
  itens?: ItemPaginado[];
}

/** A forma da página que `src/paginar.js` devolve e que este módulo lê. */
export interface PaginaPaginada {
  numero?: number;
  capituloId?: string;
  nota?: ColunaPaginada | null;
  texto?: ColunaPaginada | null;
  prancha?: { origemId?: string } | null;
  /** Folha fixa de um projeto LaTeX: o bloco diz a página dele em `posLatex`, e as colunas ficam vazias. */
  htmlLatex?: string;
}

export interface GrupoDePagina {
  pagina: number | null;
  ids: string[];
}

/**
 * Mapa `id -> primeira pagina (1-based)` em que cada bloco aparece.
 *
 * Cada fatia guarda o id do bloco original (`f.id`; as de palavras, em
 * `f.base.id`). A primeira ocorrência numa página é a que vale: se o bloco
 * foi cortado, a primeira página é a que
 * tem o `<span data-id>` mais próximo do topo. Cobertura: colunas nota + texto,
 * todas as páginas, o cabeçalho de capítulo (`capituloId`) e as pranchas
 * (página inteira, sem colunas), que guardam o id em `prancha.origemId`. Com
 * `blocos`, entram também os das folhas fixas do LaTeX (`posLatex.pagina`, 0-based).
 */
export function idParaPaginas(
  paginas: readonly PaginaPaginada[] | null | undefined,
  blocos: readonly { id: string; dados?: Record<string, unknown> }[] = [],
): Map<string, number> {
  const mapa = new Map<string, number>();
  if (!Array.isArray(paginas)) return mapa;
  for (let i = 0; i < paginas.length; i += 1) {
    const p = paginas[i];
    const numero = p.numero || (i + 1);
    // O capítulo não é item de coluna: vira o cabeçalho da primeira página dele.
    if (p.capituloId && !mapa.has(p.capituloId)) mapa.set(p.capituloId, numero);
    for (const coluna of [p.nota, p.texto]) {
      if (!coluna) continue;
      for (const item of coluna.itens || []) {
        for (const id of item?.f?.membros ?? [item?.f?.base?.id ?? item?.f?.id]) {
          if (id && !mapa.has(id)) mapa.set(id, numero);
        }
      }
    }
    if (p.prancha && p.prancha.origemId) {
      if (!mapa.has(p.prancha.origemId)) mapa.set(p.prancha.origemId, numero);
    }
  }
  for (const { id, dados } of blocos) {
    const pagina = (dados?.posLatex as { pagina?: number } | undefined)?.pagina;
    const folha = pagina === undefined ? undefined : paginas[pagina];
    if (folha?.htmlLatex !== undefined && !mapa.has(id)) mapa.set(id, folha.numero || pagina! + 1);
  }
  return mapa;
}

/**
 * Agrupa os ids (na ordem do livro) em páginas consecutivas:
 * `[{ pagina, ids }]`, na mesma ordem dos ids.
 *
 * A página de um grupo só ANDA para a frente. Um bloco da coluna de notas pode
 * cair numa página anterior à do texto que vem antes dele (a coluna de notas
 * enche mais devagar); sem esta regra a lista teria "Página 3, Página 2,
 * Página 3". Um bloco sem página conhecida fica no grupo corrente.
 *
 * Sem mapa nenhum (paginação ainda não rodou ou falhou), sai um grupo só com
 * `pagina: null` — a lista continua usável, só sem cabeçalhos.
 */
export function agruparPorPagina(
  ids: readonly string[],
  mapa: ReadonlyMap<string, number> | null | undefined,
): GrupoDePagina[] {
  const grupos: GrupoDePagina[] = [];
  let corrente: number | null = null;
  for (const id of ids) {
    const n = mapa?.get(id);
    const pagina: number | null = n && (corrente === null || n > corrente) ? n : corrente;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.pagina === pagina) ultimo.ids.push(id);
    else grupos.push({ pagina, ids: [id] });
    corrente = pagina;
  }
  // Blocos sem página ANTES do primeiro que tem página entram nela.
  if (grupos.length > 1 && grupos[0].pagina === null) {
    const [semPagina, primeiro] = grupos.splice(0, 2);
    grupos.unshift({ pagina: primeiro.pagina, ids: [...semPagina.ids, ...primeiro.ids] });
  }
  return grupos;
}
