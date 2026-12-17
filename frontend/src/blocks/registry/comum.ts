// filepath: web/src/blocks/registry/comum.ts
import { analisar, html } from '../../inline.ts';
import type { ContextoRender, Contador } from '../../inline.ts';
import { PADRAO_CREDITO } from '../prancha.mts';
import { TIPO_CAMPO, LINGUAGEM } from '../../constants.ts';
import { normalizarRotuloLatex } from '../../latex/rotulo.mts';

/** Bloco, como os renderizadores o recebem. */
export interface BlocoComum {
  id?: string;
  coluna?: string;
  dados?: Record<string, unknown>;
}

/** Marcação `_posTextual` de um bloco (apêndice/anexo). */
export interface PosTextual {
  id?: unknown;
  campo?: unknown;
  grupo?: unknown;
  letra?: unknown;
  tipoElemento?: unknown;
}

/** Contexto que os renderizadores de bloco recebem do paginador. */
export interface ContextoBloco {
  numeros?: { get(id?: string): unknown };
  /** O perfil do documento (`tg-ita`, `tese-ita`…): manda no que só existe nele. */
  perfil?: string;
  documento?: {
    estilo?: { id?: string } | null;
    metadadosAcademicos?: unknown;
    blocks?: BlocoComum[];
  } | null;
  refsCitadas?: unknown[];
  literal?: boolean;
  contadorNotas?: Contador;
  contadorLacunas?: Contador;
  /** Versão do professor: a lacuna mostra a resposta. */
  gabarito?: boolean;
  [chave: string]: unknown;
}

/** Definição de um tipo de bloco no registry. */
export interface DefinicaoBloco {
  label?: string;
  categoria?: string;
  /**
   * `false` tira o bloco da paleta sem tirá-lo do registry.
   *
   * Existe para o `objeto-3d`: ele é um tipo de verdade (tem `fatias`, `toTeX`
   * e inspetor), mas NÃO se cria à mão — nasce do modal de recursos de nuvem,
   * que é quem traz a geometria e o retrato. Sem esta marca, escondê-lo
   * custaria apagá-lo do registry (e o modal ficaria sem onde inserir) ou
   * deixá-lo com `categoria` inválida (e ele entraria na dívida congelada do
   * `paleta.test.mjs`, que só tolera o `indice`).
   */
  naPaleta?: boolean;
  dicaInline?: string;
  fields?: Array<Record<string, unknown>> | ((b: BlocoComum) => Array<Record<string, unknown>>);
  defaults?: Record<string, unknown>;
  colunaPadrao?: string;
  trocaColuna?: boolean;
  foraDaGrade?: boolean;
  foraDoFluxo?: boolean;
  espacos?: { antes: number; depois: number };
  precisaDepois?: number;
  fatias?: (b: BlocoComum, ctx: ContextoBloco) => unknown[];
  toTeX?: (b: BlocoComum, ctx: ContextoBloco) => string;
  resumo?: (b: BlocoComum, ctx: ContextoBloco) => unknown;
  [chave: string]: unknown;
}

export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
));

/** data-* que liga o pedaço desenhado ao bloco (realce e seleção). */
export function attr(b: BlocoComum, def: DefinicaoBloco): string {
  const posTextual = (b.dados?._posTextual ?? null) as PosTextual | null;
  const papel = typeof b.dados?._papel === 'string' ? b.dados._papel : '';
  return ` data-id="${b.id}" data-nome="${esc(def.label)}"`
    + (papel ? ` data-papel="${esc(papel)}"` : '')
    + (posTextual ? ` data-pos-textual-bloco="${esc(posTextual.id)}" data-pos-textual-campo="${esc(posTextual.campo)}"`
      + (posTextual.grupo ? ` data-pos-textual-grupo="${esc(posTextual.grupo)}"` : '')
      + (posTextual.letra ? ` data-pos-textual-letra="${esc(posTextual.letra)}"` : '')
      + (posTextual.tipoElemento ? ` data-pos-textual-tipo="${esc(posTextual.tipoElemento)}"` : '') : '');
}

/** Marca um elemento visual cujo label LaTeX pode ser editado diretamente. */
export function attrEtiqueta(b: BlocoComum, campo = 'etiqueta'): string {
  return ` data-label-editable data-label-field="${esc(campo)}"`;
}

/**
 * data-* de um trecho editável na própria folha. O `editar.js` acha o campo
 * por `data-id` + `data-campo` e converte o HTML de volta para marcação ao
 * sair do campo. `spellcheck=false` porque a folha é o livro, não um editor
 * de texto com rabiscos vermelhos.
 */
export function editavel(b: BlocoComum, campo: string): string {
  return ` data-id="${b.id}" data-campo="${campo}" contenteditable="true" spellcheck="false"`;
}

/**
 * Contexto de render de um campo. Leva:
 *   origem   { id, campo } — carimba cada equação com o dono dela;
 *   literal  preserva espaços e quebras como digitados;
 *   citacoes chave -> referência, para resolver `\cite{}`;
 *   rotulos  etiqueta -> { tipo, nome, numero }, para resolver `\ref{}`.
 */
export function meio(ctx: Record<string, unknown>, b: BlocoComum, campo: string): ContextoRender {
  return {
    origem: { id: b.id, campo },
    literal: !!ctx.literal,
    citacoes: ctx.citacoes as ContextoRender['citacoes'],
    // O estilo de chamada e o mapa de números vêm do perfil e atravessam o
    // registro de blocos até o renderizador inline. Sem eles aqui, a citação
    // saía em autor-data mesmo no perfil numérico — a lista de referências
    // ficava numerada e o texto não.
    numerosCitacao: ctx.numerosCitacao as ContextoRender['numerosCitacao'],
    estiloCitacao: ctx.estiloCitacao as ContextoRender['estiloCitacao'],
    rotulos: ctx.rotulos as ContextoRender['rotulos'],
    gabarito: ctx.gabarito !== false,
  };
}

/**
 * HTML a partir de um texto marcado (aplica a sintaxe de inline.ts).
 */
export function comMarcas({ texto, ctx, bloco, campo, contadorMat = null }: {
  texto: unknown;
  ctx: Record<string, unknown>;
  bloco: BlocoComum;
  campo: string;
  contadorMat?: Contador | null;
}): string {
  const { pedacos } = analisar(texto, (ctx.contadorNotas as Contador) ?? { prox: 1 }, contadorMat || { prox: 0 }, ctx.contadorLacunas as Contador | undefined);
  return html(pedacos, meio(ctx, bloco, campo));
}

/** O crédito padrão (`PADRAO_CREDITO`) e a normalização de prancha legada
 *  moram em `../prancha.mts` (módulo puro), porque a persistência também os
 *  usa ao migrar projetos — e ela precisa rodar no Node, sem DOM.
 */

/**
 * Crédito de um bloco.
 *
 * Vazio quer dizer SEM crédito (o travessão some) — é o que permite removê-lo.
 * Ausente é outra coisa: documento salvo antes de o campo existir, que fica com
 * o padrão do `.cls` ("Autoria Própria").
 */
export function creditoDe(b: BlocoComum): string {
  return b.dados?.credito === undefined ? PADRAO_CREDITO : String(b.dados.credito).trim();
}

/**
 * Crédito do cartão de código: "Programa N -- crédito", com o crédito vazio
 * significando "sem crédito". Mesma convenção da legenda.
 */
export function creditoDoPrograma(b: BlocoComum, ctx: Record<string, unknown>): string {
  const numeros = ctx.numeros as { get(id?: string): unknown } | undefined;
  const numero = esc(numeros?.get(b.id) || 'Programa');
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

/** Rejeita comandos e caracteres de controle antes de inserir uma etiqueta no TeX. */
export const normalizarEtiquetaLatex = normalizarRotuloLatex;

/** Controle comum de largura para qualquer imagem editável no inspetor. */
export const campoLarguraImagem = (label: string) => ({
  key: 'figuraLargura',
  label,
  tipo: 'faixa',
  min: 1,
  max: 100,
  passo: 1,
  dica: 'Ajuste pelo slider ou digite uma porcentagem. A imagem não será ampliada além do tamanho original.',
});

/** Linguagens do realce (o `language=` do listings). A MESMA lista no bloco
 *  Código e na célula de código da prancha: duas listas divergiriam. */
export const OPCOES_LINGUAGEM: Array<[string, string]> = [
  [LINGUAGEM.JULIA, 'Julia'], [LINGUAGEM.PYTHON, 'Python'], [LINGUAGEM.C, 'C'],
  [LINGUAGEM.SH, 'sh'], [LINGUAGEM.R, 'R'], [LINGUAGEM.MATLAB, 'Matlab'],
  [LINGUAGEM.SEM_REALCE, 'sem realce'],
];
