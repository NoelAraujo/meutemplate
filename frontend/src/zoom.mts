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
export const ZOOM_MAX = 5;

export function zoomDigitado(texto: string): number | null {
  const partes = /^(\d+)\s*%?$/.exec(texto.trim());
  return partes ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(partes[1]) / 100)) : null;
}

/** Passos dos botões: 10 pontos até 200%; 50 acima, parando na transição. */
export function proximoZoom(zoom: number, direcao: 1 | -1): number {
  const passo = (direcao > 0 ? zoom >= 2 : zoom > 2) ? 0.5 : 0.1;
  const novo = Math.round((zoom + direcao * passo) * 1000) / 1000;
  if ((zoom < 2 && novo > 2) || (zoom > 2 && novo < 2)) return 2;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novo));
}

/** Medidas de referência da folha, em px de layout. */
export interface MedidasAlvo {
  papelW: number;
  gap?: number;
  revista?: boolean;
}

/**
 * O alvo do ENCAIXE NA LARGURA, em px: uma folha, ou a abertura inteira em
 * revista. (O encaixe de página não usa isto: ele mira uma folha sempre.)
 */
export function larguraDoAlvo({ papelW, gap = 0, revista = false }: MedidasAlvo): number {
  return revista ? 2 * papelW + gap : papelW;
}

/** Trunca no milésimo (ver a nota no topo) e prende nos limites. */
function aoLimite(proporcao: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.floor(proporcao * 1000) / 1000));
}

/** `Math.max(1, …)` evita divisão por zero com a área escondida. */
const espaco = (valor: number) => Math.max(1, valor);

export interface MedidasLargura extends MedidasAlvo {
  largura: number;
  min?: number;
  max?: number;
}

/**
 * Zoom para o alvo preencher a LARGURA útil.
 */
export function zoomDeLargura({ largura, papelW, gap = 0, revista = false, min = ZOOM_MIN, max = ZOOM_MAX }: MedidasLargura): number {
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
 */
export interface MedidasPagina {
  largura: number;
  altura: number;
  papelW: number;
  papelH: number;
  min?: number;
  max?: number;
}

export function zoomDePagina({ largura, altura, papelW, papelH, min = ZOOM_MIN, max = ZOOM_MAX }: MedidasPagina): number {
  const porLargura = espaco(largura) / Math.max(1, papelW);
  const porAltura = espaco(altura) / Math.max(1, papelH);
  return aoLimite(Math.min(porLargura, porAltura), min, max);
}

// ---------------------------------------------------------------------------
// A MEMÓRIA do zoom
// ---------------------------------------------------------------------------
// O zoom é do LEITOR, como a página em que ele parou (`artbook-leitura-v1`), e
// mora numa chave própria. Sem isto o F5 voltava sempre no encaixe padrão — com
// a folha em OUTRO tamanho, o que também estragava o retorno à posição de
// leitura, porque a área visível passava a cobrir outra parte da página.
//
// A forma guardada é `{ modo, zoom }`:
//   * `modo` 'largura'/'pagina' — o encaixe MANDA, e o número é recalculado do
//     tamanho da janela (guardar o número seria errado: a janela pode ter
//     mudado);
//   * `modo: null` — zoom LIVRE (o autor mexeu no +/−): vale o número.
export const CHAVE_ZOOM = 'artbook-zoom-v1';

/** Os modos de encaixe aceitos na memória. */
export type ModoEncaixe = 'largura' | 'pagina';
const MODOS: readonly ModoEncaixe[] = ['largura', 'pagina'];

/** A memória saneada do zoom: `valido: false` significa "sem memória". */
export interface ZoomMemoria {
  modo: ModoEncaixe | null;
  zoom: number | null;
  valido: boolean;
}

/**
 * A memória saneada a partir de qualquer entrada (objeto, JSON quebrado, valor
 * de outra versão). Sem memória válida, vale o padrão: encaixe na largura.
 */
export function normalizarZoomSalvo(bruto: unknown): ZoomMemoria {
  const objeto = typeof bruto === 'string' ? tentarJson(bruto) : bruto;
  if (!objeto || typeof objeto !== 'object') return { modo: null, zoom: null, valido: false };
  const registro = objeto as { modo?: unknown; zoom?: unknown };
  const numero = Number(registro.zoom);
  const zoom = Number.isFinite(numero) && numero > 0
    ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, numero)) : null;
  // `modo` ausente e `modo: null` são a MESMA coisa aqui: zoom livre. Quem não
  // tem memória nenhuma é o `valido: false` (aí vale o encaixe padrão).
  const modo = MODOS.find((m) => m === registro.modo) ?? null;
  if (!modo && zoom == null) return { modo: null, zoom: null, valido: false };
  return { modo, zoom, valido: true };
}

/** O que vai para o `localStorage`: `{ modo, zoom }`. */
export function zoomSalvo({ modo = null, zoom = 1 }: { modo?: unknown; zoom?: unknown } = {}): string {
  const numero = Number(zoom);
  return JSON.stringify({
    modo: MODOS.find((m) => m === modo) ?? null,
    zoom: Number.isFinite(numero) && numero > 0
      ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, numero)) : 1,
  });
}

function tentarJson(texto: string): unknown {
  try { return JSON.parse(texto); } catch { return null; }
}
