// filepath: web/src/zoom.mjs
// ============================================================================
// ENCAIXE DA FOLHA — a conta dos dois modos, sem DOM.
//
// O editor tem duas noções de "caber", e elas dão resultados diferentes em
// qualquer janela que não seja exatamente proporcional à folha:
//
//   largura   o que se está lendo ocupa TODA a largura útil — numa folha, a
//             folha; em revista, a ABERTURA (duas folhas + o vão). Numa janela
//             baixa, a página passa do fundo e o resto se lê rolando (é o modo
//             de trabalhar: a coluna de texto no maior tamanho legível);
//   página    UMA PÁGINA inteira aparece de uma vez, em qualquer modo de
//             exibição: o zoom é o MENOR entre o que cabe na largura e o que
//             cabe na altura de UMA folha.
//
// A diferença entre as duas referências de largura não é capricho: em revista a
// abertura é tão larga que a largura manda em quase toda janela, e um "página
// inteira" que mirasse a abertura daria exatamente o mesmo zoom do "largura" —
// o item do menu pareceria morto. Mirando uma folha, ele mostra a página toda
// (a companheira fica fora do quadro), que é o que o nome promete.
//
// As duas contas compartilham uma regra que vale a pena estar num lugar só: o
// zoom é TRUNCADO no milésimo, e não arredondado — a folha nunca pode ficar um
// fio mais larga que o espaço, porque o navegador abriria uma barra de rolagem
// horizontal por causa de 0,4px.
//
// Módulo puro de propósito: as duas contas têm teste de Node (`zoom.test.mjs`)
// e o `retrato-app.py --conferir-zoom` mede o resultado no navegador.
// ============================================================================

/** Limites do zoom: abaixo disso a folha não é legível; acima, é só lupa. */
export const ZOOM_MIN = 0.3;
export const ZOOM_MAX = 2;

/**
 * O alvo do ENCAIXE NA LARGURA, em px: uma folha, ou a abertura inteira em
 * revista. (O encaixe de página não usa isto: ele mira uma folha sempre.)
 * @param {{papelW: number, gap?: number, revista?: boolean}} medidas
 */
export function larguraDoAlvo({ papelW, gap = 0, revista = false }) {
  return revista ? 2 * papelW + gap : papelW;
}

/** Trunca no milésimo (ver a nota no topo) e prende nos limites. */
function aoLimite(proporcao, min, max) {
  return Math.min(max, Math.max(min, Math.floor(proporcao * 1000) / 1000));
}

/** `Math.max(1, …)` evita divisão por zero com a área escondida. */
const espaco = (valor) => Math.max(1, valor);

/**
 * Zoom para o alvo preencher a LARGURA útil.
 * @param {{largura: number, papelW: number, gap?: number, revista?: boolean,
 *          min?: number, max?: number}} medidas
 */
export function zoomDeLargura({ largura, papelW, gap = 0, revista = false,
  min = ZOOM_MIN, max = ZOOM_MAX }) {
  return aoLimite(espaco(largura) / larguraDoAlvo({ papelW, gap, revista }), min, max);
}

/**
 * Zoom para UMA PÁGINA INTEIRA caber: o menor entre o que cabe na largura e o
 * que cabe na altura de uma folha.
 *
 * Não olha para `revista` de propósito: em revista, o que se quer ver inteiro é
 * a página, não a abertura — e a altura de referência é a de UMA folha
 * (`--papel-h`), nunca a do livro empilhado, que não caberia nunca.
 *
 * @param {{largura: number, altura: number, papelW: number, papelH: number,
 *          min?: number, max?: number}} medidas
 */
export function zoomDePagina({ largura, altura, papelW, papelH,
  min = ZOOM_MIN, max = ZOOM_MAX }) {
  const porLargura = espaco(largura) / Math.max(1, papelW);
  const porAltura = espaco(altura) / Math.max(1, papelH);
  return aoLimite(Math.min(porLargura, porAltura), min, max);
}
