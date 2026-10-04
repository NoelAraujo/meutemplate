// filepath: web/src/ui/paginas-dos-blocos.mjs
// ============================================================================
// EM QUE PÁGINA CADA BLOCO CAI — funções puras, sem DOM.
//
// A lista de blocos da esquerda é agrupada por página (ui/listas.js). As
// páginas NÃO são do usuário: saem do paginador a cada desenho. Arrastar um
// bloco para o grupo de outra página só muda a ORDEM dele no livro; o
// paginador refaz as páginas em seguida.
// ============================================================================

/**
 * Mapa `id -> primeira pagina (1-based)` em que cada bloco aparece.
 *
 * Cada fatia guarda o id do bloco original (`f.id`; as de palavras, em
 * `f.base.id`). A primeira ocorrência numa página é a que vale: se o bloco
 * foi cortado, a primeira página é a que
 * tem o `<span data-id>` mais próximo do topo. Cobertura: colunas nota + texto,
 * todas as páginas, o cabeçalho de capítulo (`capituloId`) e as pranchas
 * (página inteira, sem colunas), que guardam o id em `prancha.origemId`.
 *
 * @param {Array<object>} paginas saída de `src/paginar.js`
 * @returns {Map<string, number>}
 */
export function idParaPaginas(paginas: readonly {
  numero?: number;
  capituloId?: string;
  nota?: { itens?: { f?: { id?: string; base?: { id?: string } } }[] };
  texto?: { itens?: { f?: { id?: string; base?: { id?: string } } }[] };
  prancha?: { origemId?: string };
}[] | null) {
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
        const id = item?.f?.base?.id ?? item?.f?.id;
        if (id && !mapa.has(id)) mapa.set(id, numero);
      }
    }
    if (p.prancha?.origemId) {
      if (!mapa.has(p.prancha.origemId)) mapa.set(p.prancha.origemId, numero);
    }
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
 *
 * @param {string[]} ids
 * @param {Map<string, number>} mapa  de `idParaPaginas`
 * @returns {Array<{pagina: number|null, ids: string[]}>}
 */
export function agruparPorPagina(ids: string[], mapa: Map<string, number>) {
  const grupos: { pagina: number | null; ids: string[] }[] = [];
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
