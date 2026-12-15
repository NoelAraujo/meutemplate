// filepath: web/src/blocks/registry/paleta.ts
//
// DUAS listas precisam concordar para um bloco aparecer na paleta: esta ordem
// e a `categoria` que o próprio bloco declara (agrupada por CATEGORIAS). Bloco
// registrado no `registry.ts` e ausente daqui fica INVISÍVEL — sem erro, sem
// aviso no console. Já aconteceu com `objeto-3d`.
//
// `paleta.test.mjs` trava a regra: todo bloco sem `perfis`, sem `naPaleta:
// false` e com categoria válida tem de estar nesta lista.
//
// `objeto-3d` esteve aqui e saiu de propósito: ele não se cria à mão (o bloco
// nasce do modal de recursos de nuvem, que traz a geometria junto). O tipo
// continua no registry e no `catalogo.mts` — só não tem botão.

export const ordemDaPaleta: string[] = ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'paragrafo', 'lista', 'codigo', 'equacao',
  'tabela', 'cronograma', 'linha-do-tempo', 'diagrama-cuda', 'figura', 'espaco-resposta', 'questao', 'folha', 'prancha', 'nota-lateral', 'citacao', 'referencia', 'indice'];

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
  { id: 'exercicios', nome: 'Exercícios' },
  { id: 'ilustracao', nome: 'Figuras, tabelas e código' },
  { id: 'aparte',     nome: 'Apartes na margem' },
  { id: 'prancha',    nome: 'Pranchas (página inteira)' },
  { id: 'referencia', nome: 'Referências' },
];

/** A paleta agrupada, na ordem das categorias (categoria sem bloco sai fora). */
export function agruparPorCategoria(
  blocks: Record<string, { categoria?: string; naPaleta?: boolean }>,
  perfil?: string,
): CategoriaAgrupada[] {
  return CATEGORIAS
    .map((cat) => ({
      ...cat,
      tipos: ordemDaPaleta.filter((t) => blocks[t]
        && (t === 'prancha' && perfil && perfil !== 'artbook' ? 'ilustracao' : blocks[t].categoria) === cat.id
        && blocks[t].naPaleta !== false),
    }))
    .filter((cat) => cat.tipos.length > 0);
}
