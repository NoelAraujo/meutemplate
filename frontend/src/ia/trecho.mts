/** Seleção pura de trechos para copiar para a IA. */
export interface BlocoDoTrecho {
  id: string;
  tipo: string;
}

export type SelecaoTrecho =
  | { tipo: 'documento' }
  | { tipo: 'capitulo' | 'secao'; id: string }
  | { tipo: 'blocos'; ids: readonly string[] };

/** Devolve ids na ordem do documento; capítulo/seção incluem o próprio título. */
export function selecionarTrecho(
  blocos: readonly BlocoDoTrecho[],
  selecao: SelecaoTrecho,
): string[] {
  garantirIdsUnicos(blocos);
  if (selecao.tipo === 'documento') return blocos.map(({ id }) => id);
  if (selecao.tipo === 'blocos') return selecionarBlocosContiguos(blocos, selecao.ids);

  const inicio = blocos.findIndex(({ id }) => id === selecao.id);
  if (inicio < 0) throw new Error(`O bloco ${selecao.id} não existe no documento.`);
  const tipoInicial = blocos[inicio].tipo;
  if (selecao.tipo === 'capitulo' && tipoInicial !== 'capitulo') {
    throw new Error(`O bloco ${selecao.id} não é um capítulo.`);
  }
  if (selecao.tipo === 'secao' && tipoInicial !== 'secao') {
    throw new Error(`O bloco ${selecao.id} não é uma seção.`);
  }

  const fim = blocos.findIndex((bloco, indice) => indice > inicio
    && (bloco.tipo === 'capitulo' || (selecao.tipo === 'secao' && bloco.tipo === 'secao')));
  return blocos.slice(inicio, fim < 0 ? undefined : fim).map(({ id }) => id);
}

function selecionarBlocosContiguos(
  blocos: readonly BlocoDoTrecho[],
  ids: readonly string[],
): string[] {
  if (!ids.length) throw new Error('Selecione ao menos um bloco.');
  if (new Set(ids).size !== ids.length) throw new Error('A seleção contém ids repetidos.');
  const indices = ids.map((id) => blocos.findIndex((bloco) => bloco.id === id));
  if (indices.some((indice) => indice < 0)) throw new Error('Um ou mais blocos selecionados não existem mais.');
  const menor = Math.min(...indices);
  const maior = Math.max(...indices);
  if (maior - menor + 1 !== ids.length) throw new Error('Selecione blocos contíguos.');
  return blocos.slice(menor, maior + 1).map(({ id }) => id);
}

function garantirIdsUnicos(blocos: readonly BlocoDoTrecho[]): void {
  const ids = new Set<string>();
  for (const { id } of blocos) {
    if (!id || ids.has(id)) throw new Error('O documento contém ids vazios ou duplicados.');
    ids.add(id);
  }
}
