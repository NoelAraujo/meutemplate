// filepath: web/src/blocks/registry/paleta.ts

export const ordemDaPaleta: string[] = ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'paragrafo', 'lista', 'codigo', 'equacao',
  'tabela', 'figura', 'prancha', 'nota-lateral', 'citacao', 'referencia', 'indice'];

export interface CategoriaPaleta {
  id: string;
  nome: string;
}

export interface CategoriaAgrupada extends CategoriaPaleta {
  tipos: string[];
}

/**
 * Categorias do menu lateral. A ordem aqui é a ordem das seções na paleta.
 *
 * `referencia` fica separada de propósito: não é bloco do fluxo do livro — é
 * uma entrada de bibliografia, que o paginador usa para montar a página de
 * Referências no fim. Misturá-la com parágrafo e figura faz parecer que ela
 * cai no meio do texto, e ela não cai.
 */
export const CATEGORIAS: CategoriaPaleta[] = [
  { id: 'abertura',   nome: 'Abertura' },
  { id: 'texto',      nome: 'Texto principal' },
  { id: 'ilustracao', nome: 'Figuras, tabelas e código' },
  { id: 'aparte',     nome: 'Apartes na margem' },
  { id: 'prancha',    nome: 'Pranchas (página inteira)' },
  { id: 'referencia', nome: 'Referências' },
];

/** A paleta agrupada, na ordem das categorias (categoria sem bloco sai fora). */
export function agruparPorCategoria(blocks: Record<string, { categoria?: string }>): CategoriaAgrupada[] {
  return CATEGORIAS
    .map((cat) => ({
      ...cat,
      tipos: ordemDaPaleta.filter((t) => blocks[t] && blocks[t].categoria === cat.id),
    }))
    .filter((cat) => cat.tipos.length > 0);
}
