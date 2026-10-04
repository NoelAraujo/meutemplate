// filepath: web/src/blocks/registry/comum.js
import { analisar, html } from '../../inline.js';
import { PADRAO_CREDITO } from '../prancha.mjs';
import { TIPO_CAMPO, LINGUAGEM } from '../../constants.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
));

/** data-* que liga o pedaço desenhado ao bloco (realce e seleção). */
export function attr(b, def) {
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
export function editavel(b, campo) {
  return ` data-id="${b.id}" data-campo="${campo}" contenteditable="true" spellcheck="false"`;
}

/**
 * Contexto de render de um campo. Leva:
 *   origem   { id, campo } — carimba cada equação com o dono dela;
 *   literal  preserva espaços e quebras como digitados;
 *   citacoes chave -> referência, para resolver `\cite{}`;
 *   rotulos  etiqueta -> { tipo, nome, numero }, para resolver `\ref{}`.
 */
export function meio(ctx, b, campo) {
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
export function comMarcas({ texto, ctx, bloco, campo, contadorMat = null }) {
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
export function creditoDe(b) {
  return b.dados.credito === undefined ? PADRAO_CREDITO : String(b.dados.credito).trim();
}

/**
 * Crédito do cartão de código: "Programa N -- crédito", com o crédito vazio
 * significando "sem crédito". Mesma convenção da legenda.
 */
export function creditoDoPrograma(b, ctx) {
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
