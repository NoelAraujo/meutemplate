// filepath: web/src/blocks/registry/comum.js
import { analisar, html } from '../../inline.ts';
import { PADRAO_CREDITO } from '../prancha.mts';
import { TIPO_CAMPO, LINGUAGEM } from '../../constants.ts';
import type { Referencia } from '../../bibliografia.ts';

// ---------------------------------------------------------------------------
// Tipos compartilhados do registry
// ---------------------------------------------------------------------------

/** Contador mutável que atravessa a render (`prox` é o próximo valor livre). */
export interface Contador { prox: number }

/**
 * Bloco do documento como o registry o enxerga. `dados` é heterogêneo por
 * definição — cada bloco declara o seu via `Bloco<{...}>` quando convém.
 */
export interface Bloco<Dados = Record<string, any>> {
  id: string;
  tipo?: string;
  dados: Dados;
  [chave: string]: any;
}

/**
 * Contexto que o paginador entrega a `def.fatias(b, ctx)`:
 *   numeros      id de bloco -> número escrito ("1.2", "Figura 3");
 *   contadorNotas próxima nota de rodapé;
 *   literal      preserva espaços e quebras como digitados;
 *   citacoes     chave -> referência, para resolver `\cite{}`;
 *   rotulos      etiqueta -> { tipo, nome, numero }, para resolver `\ref{}`;
 *   documento    o documento inteiro (estilo, blocos);
 *   refsCitadas  entradas bibliográficas efetivamente citadas.
 */
export interface CtxPaginacao {
  numeros: Map<string, string>;
  contadorNotas?: Contador;
  literal?: boolean;
  citacoes?: Map<string, any> | null;
  rotulos?: Map<string, any> | null;
  documento?: {
    estilo?: { id?: string };
    blocks?: readonly Bloco[];
    literal?: boolean;
    [chave: string]: any;
  };
  refsCitadas?: (Referencia & { id: string })[];
  [chave: string]: any;
}

const MAPA_ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => MAPA_ESC[c]);

/** data-* que liga o pedaço desenhado ao bloco (realce e seleção). */
export function attr(b: Bloco, def: { label: string; [chave: string]: any }) {
  const posTextual = b.dados?._posTextual;
  return ` data-id="${b.id}" data-nome="${esc(def.label)}"`
    + (posTextual ? ` data-pos-textual-bloco="${esc(posTextual.id)}" data-pos-textual-campo="${esc(posTextual.campo)}"`
      + (posTextual.grupo ? ` data-pos-textual-grupo="${esc(posTextual.grupo)}"` : '')
      + (posTextual.letra ? ` data-pos-textual-letra="${esc(posTextual.letra)}"` : '')
      + (posTextual.tipoElemento ? ` data-pos-textual-tipo="${esc(posTextual.tipoElemento)}"` : '') : '');
}

/**
 * data-* de um trecho editável na própria folha. O `editar.js` acha o campo
 * por `data-id` + `data-campo` e converte o HTML de volta para marcação ao
 * sair do campo. `spellcheck=false` porque a folha é o livro, não um editor
 * de texto com rabiscos vermelhos.
 */
export function editavel(b: { id: string }, campo: string) {
  return ` data-id="${b.id}" data-campo="${campo}" contenteditable="true" spellcheck="false"`;
}

/**
 * Contexto de render de um campo. Leva:
 *   origem   { id, campo } — carimba cada equação com o dono dela;
 *   literal  preserva espaços e quebras como digitados;
 *   citacoes chave -> referência, para resolver `\cite{}`;
 *   rotulos  etiqueta -> { tipo, nome, numero }, para resolver `\ref{}`.
 */
export function meio(ctx: Pick<CtxPaginacao, 'literal' | 'citacoes' | 'rotulos'>, b: { id: string }, campo: string) {
  return {
    origem: { id: b.id, campo },
    literal: !!ctx.literal,
    citacoes: ctx.citacoes,
    rotulos: ctx.rotulos,
  };
}

/**
 * HTML a partir de um texto marcado (aplica a sintaxe de inline.js).
 */
export function comMarcas({ texto, ctx, bloco, campo, contadorMat = null }: {
  texto: string;
  ctx: CtxPaginacao;
  bloco: Bloco;
  campo: string;
  contadorMat?: Contador | null;
}) {
  const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat || { prox: 0 });
  return html(pedacos, meio(ctx, bloco, campo));
}

/** O crédito padrão (`PADRAO_CREDITO`) e a normalização de prancha legada
 *  moram em `./prancha.mjs` (módulo puro), porque a persistência também os
 *  usa ao migrar projetos — e ela precisa rodar no Node, sem DOM.
 */

/**
 * Crédito de um bloco.
 *
 * Vazio quer dizer SEM crédito (o travessão some) — é o que permite removê-lo.
 * Ausente é outra coisa: documento salvo antes de o campo existir, que fica com
 * o padrão do `.cls` ("Autoria Própria").
 */
export function creditoDe(b: Bloco) {
  return b.dados.credito === undefined ? PADRAO_CREDITO : String(b.dados.credito).trim();
}

/**
 * Crédito do cartão de código: "Programa N -- crédito", com o crédito vazio
 * significando "sem crédito". Mesma convenção da legenda.
 */
export function creditoDoPrograma(b: Bloco, ctx: CtxPaginacao) {
  const numero = esc(ctx.numeros.get(b.id) || 'Programa');
  const credito = creditoDe(b);
  const dono = editavel(b, 'credito');
  const corpo = credito ? comMarcas({ texto: credito, ctx, bloco: b, campo: 'credito' }) : '';
  return `<div class="credito-programa"><span class="rotulo">${numero}</span>`
    + `<span class="travessao"> -- </span><span class="credito"${dono}>${corpo}</span></div>`;
}

/** Campo "Etiqueta" (o `\label{}` do LaTeX). Igual em figura, tabela e equação. */
export const CAMPO_ETIQUETA = {
  key: 'etiqueta', label: 'Etiqueta (LaTeX)', tipo: TIPO_CAMPO.TEXTO,
  dica: 'para \\ref{} no texto — ex.: fig:curva, tab:dados, eq:energia',
};

/** Linguagens do realce (o `language=` do listings). A MESMA lista no bloco
 *  Código e na célula de código da prancha: duas listas divergiriam. */
export const OPCOES_LINGUAGEM = [
  [LINGUAGEM.JULIA, 'Julia'], [LINGUAGEM.PYTHON, 'Python'], [LINGUAGEM.C, 'C'],
  [LINGUAGEM.SH, 'sh'], [LINGUAGEM.R, 'R'], [LINGUAGEM.MATLAB, 'Matlab'],
  [LINGUAGEM.SEM_REALCE, 'sem realce'],
];
