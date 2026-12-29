// ============================================================================
// TIPOGRAFIA DA CAPA — fonte e tamanho escolhidos pelo autor.
//
// O tamanho é uma porcentagem do que o modelo define, e não um corpo em pt: a
// mesma capa serve ao A4 (título em 44 pt) e ao 14 × 21 cm (33 pt). Vazio é o
// modelo puro: nada sai no HTML nem no LaTeX.
// ============================================================================

import { FONTES_INLINE, fonteInline, selecaoDeFonteTeX, type FonteInlineId } from '../fontes-inline.mts';

export const TAMANHO_CAPA = { min: 50, max: 200, passo: 5, padrao: 100 } as const;

/** Campo do bloco → parte da capa. Selo, autoria e data andam juntos. */
export const ESCALAS_DA_CAPA = {
  tituloTamanho: 'titulo',
  subtituloTamanho: 'subtitulo',
  textosTamanho: 'textos',
} as const;
export type CampoDeEscala = keyof typeof ESCALAS_DA_CAPA;

/** O campo de tamanho que comanda um texto da capa. */
export function campoDeTamanhoDaCapa(texto: string | undefined): CampoDeEscala {
  if (texto === 'titulo') return 'tituloTamanho';
  return texto === 'subtitulo' ? 'subtituloTamanho' : 'textosTamanho';
}

type DadosDaCapa = Record<string, unknown> | undefined;

/** A escala (1 = modelo), presa aos limites do controle. */
export function escalaDaCapa(dados: DadosDaCapa, campo: CampoDeEscala): number {
  const n = Number(String(dados?.[campo] ?? '').replace('%', '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(TAMANHO_CAPA.max, Math.max(TAMANHO_CAPA.min, n)) / 100;
}

/** A fonte escolhida, ou null para a do modelo. Só ids conhecidos: nunca CSS do documento. */
function fonteDaCapa(dados: DadosDaCapa) {
  const fonte = fonteInline(dados?.fonte);
  return fonte?.familia ? fonte : null;
}

/** O `style` da capa: variáveis que o CSS dos modelos multiplica. */
export function estiloDaCapa(dados: DadosDaCapa): string {
  const vars: string[] = [];
  const fonte = fonteDaCapa(dados);
  // `--rose-sans` é a do Livro Editorial, que compõe o selo com ela direto.
  if (fonte) vars.push(`--nr-sans:'${fonte.familia}'`, `--rose-sans:'${fonte.familia}'`);
  for (const [campo, parte] of Object.entries(ESCALAS_DA_CAPA)) {
    const escala = escalaDaCapa(dados, campo as CampoDeEscala);
    if (escala !== 1) vars.push(`--capa-escala-${parte}:${escala}`);
  }
  return vars.join(';');
}

/** `\\fontsize` do corpo escalado, ou o comando do modelo quando não há escala. */
export function corpoDaCapaTeX(dados: DadosDaCapa, campo: CampoDeEscala, pt: number, entrelinha: number, doModelo: string): string {
  const escala = escalaDaCapa(dados, campo);
  if (escala === 1) return doModelo;
  const n = (v: number) => String(Number((v * escala).toFixed(2)));
  return `\\fontsize{${n(pt)}}{${n(entrelinha)}}\\selectfont`;
}

export function fonteDaCapaTeX(dados: DadosDaCapa): string {
  const fonte = fonteDaCapa(dados);
  return fonte ? selecaoDeFonteTeX(fonte.id as FonteInlineId) : '';
}

/** O título da capa que o editor escreve: na volta do código, ele é este, seja qual for o tamanho. */
export const TITULO_DA_CAPA_TEX = /\\raggedright\\bfseries\\fontsize\{/u;

/** Tira a troca de fonte do corpo da capa: o leitor de LaTeX a tomaria por texto. */
export function semFonteDaCapaTeX(corpo: string): string {
  return FONTES_INLINE.reduce((texto, { id, arquivo }) => (arquivo ? texto.replace(selecaoDeFonteTeX(id), '') : texto), corpo);
}

/** A tipografia escrita por `toTeX`, de volta aos campos do bloco. */
export function lerTipografiaDaCapaTeX(corpo: string): Record<string, string> {
  const dados: Record<string, string> = {};
  const fonte = FONTES_INLINE.find(({ id, arquivo }) => arquivo && corpo.includes(selecaoDeFonteTeX(id)));
  if (fonte) dados.fonte = fonte.id;
  const escala = (campo: CampoDeEscala, re: RegExp, pt: number) => {
    const lido = Number(re.exec(corpo)?.[1]);
    const exato = (lido / pt) * 100;
    // O `.tex` guarda centésimos de pt: 104,98% é o 105% de quem escolheu pelo controle.
    const porcento = Math.abs(exato - Math.round(exato)) < .06 ? Math.round(exato) : Number(exato.toFixed(2));
    if (lido && porcento !== 100 && porcento >= TAMANHO_CAPA.min && porcento <= TAMANHO_CAPA.max) dados[campo] = String(porcento);
  };
  escala('tituloTamanho', /\\raggedright\\bfseries\\fontsize\{([\d.]+)\}/u, 32);
  escala('subtituloTamanho', /^\{\\fontsize\{([\d.]+)\}/mu, 14.4);
  escala('textosTamanho', /\\color\{(?:mar|tinta)\}\{(?:\\bfseries)?\\fontsize\{([\d.]+)\}/u, 12);
  if (!dados.textosTamanho) escala('textosTamanho', /\\vspace\{3mm\}\{\\fontsize\{([\d.]+)\}/u, 10.95);
  return dados;
}
