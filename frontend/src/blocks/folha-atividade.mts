// filepath: web/src/blocks/folha-atividade.mts
// ============================================================================
// FOLHA DE ATIVIDADE — modelo puro da página inteira de exercícios.
//
// O bloco `folha` guarda só o cabeçalho (título, subtítulo, modelo). O CONTEÚDO
// são os blocos comuns que vêm DEPOIS dele no documento, até o próximo `folha`
// ou `capitulo` — mesma ideia de `_grupo`/`_papel` do `material.mts`: os blocos
// continuam sendo os tipos de sempre, com IDs e edição normais.
//
// Módulo PURO (sem DOM): o agrupamento, o modelo e a área escolhida por
// `d._area` são testáveis no Node e usados pelo paginador e pelo renderizador.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';

/** Identificadores dos modelos. O id vai para o documento salvo. */
export const MODELO_FOLHA = {
  CAIXAS: 'caixas',
  COLUNAS: 'colunas',
  LEITURA: 'leitura',
  INVESTIGACAO: 'investigacao',
  MISTA: 'mista',
} as const;

export type ModeloFolhaId = (typeof MODELO_FOLHA)[keyof typeof MODELO_FOLHA];

/** Áreas de um modelo: a letra é a mesma de `d._area`. */
export const AREAS_FOLHA = ['a', 'b', 'c', 'd'] as const;
export type AreaFolha = (typeof AREAS_FOLHA)[number];

export interface AreaDoModelo {
  id: AreaFolha;
  rotulo: string;
}

export interface ModeloFolha {
  id: string;
  rotulo: string;
  descricao: string;
  areas: readonly AreaDoModelo[];
}

/**
 * Os modelos na ordem em que o inspetor os mostra.
 *
 * Cada modelo declara as áreas que possui — é a letra de `d._area`. O primeiro
 * modelo (`caixas`) é a rede para documento antigo ou id desconhecido.
 */
export const MODELOS_FOLHA: readonly ModeloFolha[] = Object.freeze([
  Object.freeze({
    id: MODELO_FOLHA.CAIXAS,
    rotulo: 'Caixas',
    descricao: 'Uma área única de largura total, com o conteúdo empilhado.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Conteúdo' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.COLUNAS,
    rotulo: 'Duas colunas',
    descricao: 'Duas colunas de mesma largura, com o conteúdo em duas áreas independentes.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Esquerda' }),
      Object.freeze({ id: 'b', rotulo: 'Direita' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.LEITURA,
    rotulo: 'Texto + atividades',
    descricao: 'Texto de leitura à esquerda, com a nota de fonte ao fim, e atividades à direita.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Texto' }),
      Object.freeze({ id: 'b', rotulo: 'Atividades' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.INVESTIGACAO,
    rotulo: 'Quadro de investigação',
    descricao: 'Matriz 2×2 para hipótese, procedimento, registro e conclusão.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Hipótese' }),
      Object.freeze({ id: 'b', rotulo: 'Procedimento' }),
      Object.freeze({ id: 'c', rotulo: 'Registro' }),
      Object.freeze({ id: 'd', rotulo: 'Conclusão' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.MISTA,
    rotulo: 'Página mista',
    descricao: 'Topo em duas colunas (texto e esquema) e uma área de largura total abaixo.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Texto e lacunas' }),
      Object.freeze({ id: 'b', rotulo: 'Esquema ou figura' }),
      Object.freeze({ id: 'c', rotulo: 'Largura total' }),
    ]),
  }),
]);

export const PAPEIS_FOLHA = {
  BRANCO: 'branco',
  PAUTADO: 'pautado',
  QUADRICULADO: 'quadriculado',
} as const;
export type PapelFolha = (typeof PAPEIS_FOLHA)[keyof typeof PAPEIS_FOLHA];

export const DENSIDADES_FOLHA = {
  NORMAL: 'normal',
  COMPACTA: 'compacta',
} as const;
export type DensidadeFolha = (typeof DENSIDADES_FOLHA)[keyof typeof DENSIDADES_FOLHA];

/** O modelo pelo id, com `caixas` como rede: documento antigo não quebra. */
export function modeloDaFolha(id: unknown): ModeloFolha {
  return MODELOS_FOLHA.find((modelo) => modelo.id === id) || MODELOS_FOLHA[0];
}

/** O papel válido ou o branco padrão. */
export function papelDaFolha(valor: unknown): PapelFolha {
  return valor === PAPEIS_FOLHA.PAUTADO || valor === PAPEIS_FOLHA.QUADRICULADO
    ? valor : PAPEIS_FOLHA.BRANCO;
}

/** A densidade válida ou a normal padrão. */
export function densidadeDaFolha(valor: unknown): DensidadeFolha {
  return valor === DENSIDADES_FOLHA.COMPACTA ? DENSIDADES_FOLHA.COMPACTA : DENSIDADES_FOLHA.NORMAL;
}

/** Textos de estado da folha. Ficam aqui (módulo puro) para teste e renderizador não divergirem. */
export const TEXTO_AREA_VAZIA = 'Área vazia — insira blocos aqui';
export const TEXTO_ESTADO_FOLHA = {
  UMA_PAGINA: '1 página',
  TRANSBORDOU: 'Conteúdo maior que a página',
} as const;

/** O indicador do rodapé diz se a folha cabe numa página ou estourou. */
export function textoEstadoDaFolha(estourou: boolean): string {
  return estourou ? TEXTO_ESTADO_FOLHA.TRANSBORDOU : TEXTO_ESTADO_FOLHA.UMA_PAGINA;
}

/**
 * Rótulo acessível da folha inteira. O título pode vir com marcação inline
 * (`*itálico*`, `{{lacuna}}`); quem chama passa o texto simples, para o leitor
 * de tela não ouvir os asteriscos da fonte.
 */
export function rotuloAcessivelDaFolha(titulo: unknown): string {
  const limpo = String(titulo ?? '').trim();
  return limpo ? `Folha de atividade: ${limpo}` : 'Folha de atividade';
}

/** Rótulo acessível de uma área do modelo (ex.: "Área: Hipótese"). */
export function rotuloAcessivelDaArea(rotulo: string): string {
  return `Área: ${rotulo}`;
}

/** Folga de subpixel ao comparar alturas medidas no DOM (px). */
export const TOLERANCIA_TRANSBORDO_PX = 0.5;

/**
 * O conteúdo estourou o espaço disponível da folha?
 *
 * Fica aqui (módulo puro) para o teste decidir com alturas simuladas: o
 * renderizador mede de verdade no `#medidor` e passa as duas alturas em px.
 * Sem medição confiável (`NaN`), não avisa. A tolerância evita o falso
 * positivo de arredondamento de meio pixel do navegador.
 */
export function transbordou(alturaConteudo: number, alturaDisponivel: number): boolean {
  if (!Number.isFinite(alturaConteudo) || !Number.isFinite(alturaDisponivel)) return false;
  return alturaConteudo > alturaDisponivel + TOLERANCIA_TRANSBORDO_PX;
}

export interface BlocoComFolha {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** O bloco abre/termina o conteúdo de uma folha? Só `folha` e `capitulo`. */
export function ehLimiteDaFolha(bloco: BlocoComFolha | null | undefined): boolean {
  return bloco?.tipo === TIPO_BLOCO.FOLHA || bloco?.tipo === TIPO_BLOCO.CAPITULO;
}

/**
 * A área escolhida por `d._area` para um bloco de conteúdo.
 *
 * `_area` fora da lista ou área que o modelo não tem cai na área padrão (a
 * primeira do modelo) — o bloco nunca some por causa de uma marcação antiga.
 */
export function areaDoBloco(bloco: BlocoComFolha | null | undefined, modelo: ModeloFolha): AreaFolha {
  const escolhida = bloco?.dados?._area;
  if (typeof escolhida === 'string') {
    const valida = modelo.areas.find((area) => area.id === escolhida);
    if (valida) return valida.id;
  }
  return modelo.areas[0]?.id ?? 'a';
}

/**
 * Os blocos que são o CONTEÚDO da folha em `indiceFolha`: os seguintes, em
 * ordem, até (sem incluir) o próximo `folha` ou `capitulo`, ou o fim do
 * documento. Devolve o intervalo meio-aberto `[inicio, fim)` e a lista.
 */
export function conteudoDepoisDaFolha<T extends BlocoComFolha>(
  blocos: readonly T[], indiceFolha: number,
): { inicio: number; fim: number; blocos: T[] } {
  const inicio = Math.max(0, indiceFolha + 1);
  let fim = inicio;
  while (fim < blocos.length && !ehLimiteDaFolha(blocos[fim])) fim += 1;
  return { inicio, fim, blocos: blocos.slice(inicio, fim) };
}


/** Opções do ambiente LaTeX `folhaatividade` (chave=valor, sem espaço). */
export function opcoesTeXDaFolha(d: Record<string, unknown> | undefined): string {
  return [
    `modelo=${modeloDaFolha(d?.modelo).id}`,
    `densidade=${densidadeDaFolha(d?.densidade)}`,
    `papel=${papelDaFolha(d?.papel)}`,
    `cabecalho=${d?.cabecalho === false ? 'false' : 'true'}`,
  ].join(',');
}

/** Um bloco de conteúdo com o TeX que os `toTeX` dos filhos já geraram. */
export interface ItemTeXDaFolha {
  bloco: BlocoComFolha;
  tex: string;
}

/**
 * Reparte o TeX dos blocos de conteúdo pelas áreas do modelo, na ordem das
 * áreas e preservando a ordem do documento dentro de cada área. É a mesma
 * regra de `areaDoBloco` do paginador; item sem TeX (referência, índice) não
 * vira espaço em branco.
 */
export function agruparTeXDaFolha(
  itens: readonly ItemTeXDaFolha[], modelo: ModeloFolha,
): Array<{ area: AreaFolha; tex: string[] }> {
  const porArea = new Map<AreaFolha, string[]>();
  for (const area of modelo.areas) porArea.set(area.id, []);
  for (const item of itens) {
    const area = areaDoBloco(item.bloco, modelo);
    const destino = porArea.get(area) || porArea.get(modelo.areas[0]?.id ?? 'a');
    const tex = String(item.tex ?? '').trim();
    if (tex) destino!.push(tex);
  }
  return modelo.areas.map((area) => ({ area: area.id, tex: porArea.get(area.id) ?? [] }));
}
