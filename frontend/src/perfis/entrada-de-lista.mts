// ============================================================================
// O TEXTO DE UMA ENTRADA DE SUMÁRIO OU DE LISTA (figuras, tabelas).
//
// Título e legenda são campos com marcação: `*Background*`, `$v_i$`,
// `\citeonline{silva}`. As folhas pré-textuais os escapavam crus, então a lista
// de figuras mostrava o comando no lugar da equação e da citação. Aqui a entrada
// passa pelo mesmo render do corpo — sem as notas de rodapé, que não se repetem
// fora da folha em que foram escritas.
// ============================================================================
import { analisar, html } from '../inline.ts';
import type { ContextoRender } from '../inline.ts';

/** Marcação de um título ou legenda → HTML da entrada. */
export type RenderizarEntrada = (texto: string) => string;

export function renderizadorDeEntrada(ctx: ContextoRender = {}): RenderizarEntrada {
  const { citacoes, numerosCitacao, estiloCitacao, rotulos } = ctx;
  return (texto) => {
    const { pedacos } = analisar(texto);
    return html(pedacos.filter((pedaco) => pedaco.fn == null), { origem: null, citacoes, numerosCitacao, estiloCitacao, rotulos });
  };
}
