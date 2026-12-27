// filepath: frontend/src/app/folio-html.mts
// ============================================================================
// O FÓLIO, EM UM LUGAR SÓ.
//
// O desenho do fólio tem dois textos por página (`folio` = o de abertura, com
// o par "n-1–n"; `folioSimples` = o número próprio) e o CSS escolhe qual
// mostrar conforme o modo de exibição — trocar de modo não repagina. Este
// módulo existe porque o desenho era repetido no renderizador da folha
// (`app/folhas.ts`) e no adaptador do motor (`svelte/src/motor/adapterVanilla.ts`):
// duas cópias do mesmo HTML divergem com o tempo, e a que ficou para trás
// aparece como bug de numeração.
// ============================================================================

import { esc } from '../esc.ts';

/** O que o desenho precisa de uma página: os dois textos do fólio. */
export interface FolioDaPagina {
  folio?: string;
  folioSimples?: string;
  /** Livro Editorial: cabeçalho corrente, que convive com o fólio. */
  cabecalhoLivro?: { livro: string; secao: string; continuacao?: boolean };
}

/**
 * Marcação do fólio (régua + número). Os dois números vão no DOM; quem decide
 * qual aparece é o CSS (`.folio .numero .revista` × `.simples`).
 */
export function folioHTML(p: FolioDaPagina): string {
  const c = p.cabecalhoLivro;
  const cabecalho = c ? `<div class="ed-corrente" aria-hidden="true">`
    + `<span>${esc(c.secao)}${c.continuacao ? ' — continuação' : ''}</span><span>${esc(c.livro)}</span></div>` : '';
  return cabecalho + `<div class="folio" aria-hidden="true"><div class="regua"></div>`
    + `<div class="numero"><span class="revista">${esc(p.folio ?? '')}</span>`
    + `<span class="simples">${esc(p.folioSimples ?? '')}</span></div></div>`;
}
