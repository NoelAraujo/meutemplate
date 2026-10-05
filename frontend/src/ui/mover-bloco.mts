// ============================================================================
// MOVER UM BLOCO PARA ANTES OU DEPOIS DE OUTRO — o "soltar" do arrasto na folha
// (celular: segurar o bloco e levá-lo a qualquer página).
//
// Puro: recebe a lista de blocos e devolve a nova, sem tocar no estado. As
// páginas são do paginador, então "levar para a página 7" é só mudar a ordem do
// bloco no livro; o próximo desenho o põe lá.
//
// Apêndice/anexo: o bloco adota a marcação `_posTextual` do vizinho em que foi
// solto (ou a perde, se cair no corpo do texto) — o mesmo que acontece quando
// ele é arrastado para o grupo de uma página pós-textual na lista lateral. O
// bloco que É o marcador do apêndice (`marcador`) leva a própria marcação.
// ============================================================================

export interface BlocoMovel {
  id: string;
  dados: Record<string, unknown>;
}

type Marcacao = Record<string, unknown> | undefined;

const CAMPOS_POS_TEXTUAIS = ['id', 'campo', 'grupo', 'letra', 'tipoElemento'] as const;

/**
 * A nova ordem com `id` logo antes (ou depois, com `depois`) de `alvo`.
 * Devolve `null` quando não há o que fazer: um dos dois não existe, o alvo é o
 * próprio bloco, ou ele já está nesse lugar.
 */
export function moverBlocoPara<B extends BlocoMovel>(
  blocos: readonly B[], id: string, alvo: string, depois: boolean,
): B[] | null {
  if (id === alvo) return null;
  const origem = blocos.findIndex((b) => b.id === id);
  if (origem < 0 || !blocos.some((b) => b.id === alvo)) return null;

  const resto = blocos.filter((b) => b.id !== id);
  const indiceAlvo = resto.findIndex((b) => b.id === alvo);
  const destino = depois ? indiceAlvo + 1 : indiceAlvo;

  const movido = blocos[origem];
  const vizinho = resto[indiceAlvo];
  const novo = comPosTextualDe(movido, vizinho);
  if (destino === origem && novo === movido) return null;

  resto.splice(destino, 0, novo);
  return resto;
}

/** O bloco com a marcação pós-textual do vizinho (uma CÓPIA, se mudou). */
function comPosTextualDe<B extends BlocoMovel>(bloco: B, vizinho: B): B {
  const atual = bloco.dados?._posTextual as Marcacao;
  if (atual?.marcador) return bloco;
  const doVizinho = vizinho.dados?._posTextual as Marcacao;
  const desejado = doVizinho
    ? Object.fromEntries(CAMPOS_POS_TEXTUAIS.filter((c) => c in doVizinho).map((c) => [c, doVizinho[c]]))
    : undefined;
  if (mesmaMarcacao(atual, desejado)) return bloco;
  const dados = { ...bloco.dados };
  if (desejado) dados._posTextual = desejado;
  else delete dados._posTextual;
  return { ...bloco, dados };
}

function mesmaMarcacao(a: Marcacao, b: Marcacao): boolean {
  if (!a || !b) return !a && !b;
  return CAMPOS_POS_TEXTUAIS.every((c) => a[c] === b[c]);
}
