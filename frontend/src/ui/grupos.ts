// filepath: web/src/ui/grupos.js
// ============================================================================
// SEÇÕES DO INSPETOR — em que seção cada campo cai, e como as seções saem.
//
// Módulo PURO: recebe os itens já montados (`{ chave, html }`) e devolve o HTML
// das seções. Não conhece o registry, o DOM nem o state — por isso roda no Node
// (ver grupos.test.mjs).
//
// O agrupamento é pela CHAVE do campo, não pelo bloco: tipo novo no registry cai
// na seção certa sozinho, e nenhum bloco precisa declarar `grupo`.
//
// Seção dobrável só vale quando há mais de uma: um bloco de um campo só (Seção,
// Parágrafo) sai plano, sem cabeçalho — uma seção para um campo é ruído.
// ============================================================================

/** Identificadores das seções. A ordem de `ORDEM` é a ordem na tela. */
export const GRUPO = {
  CONTEUDO: 'conteudo',
  APARENCIA: 'aparencia',
  CREDITO: 'credito',
  REFERENCIA: 'referencia',
} as const;

export type IdGrupo = (typeof GRUPO)[keyof typeof GRUPO];

const NOME: Record<IdGrupo, string> = {
  [GRUPO.CONTEUDO]: 'Conteúdo',
  [GRUPO.APARENCIA]: 'Aparência',
  [GRUPO.CREDITO]: 'Crédito',
  [GRUPO.REFERENCIA]: 'Referência',
};

const ORDEM: readonly IdGrupo[] = [GRUPO.CONTEUDO, GRUPO.APARENCIA, GRUPO.CREDITO, GRUPO.REFERENCIA];

/**
 * Chave do campo -> seção. O que não está aqui é CONTEÚDO: o material do próprio
 * bloco (texto, código, tabela, imagem, legenda, linguagem...).
 */
const SECAO_DA_CHAVE: Record<string, IdGrupo> = {
  // como o bloco sai na página
  coluna: GRUPO.APARENCIA,
  quebra: GRUPO.APARENCIA,
  listrada: GRUPO.APARENCIA,
  tema: GRUPO.APARENCIA,
  raio: GRUPO.APARENCIA,
  figuraLargura: GRUPO.APARENCIA,
  // de quem é o material
  credito: GRUPO.CREDITO,
  creditoPrograma: GRUPO.CREDITO,
  // como o texto cita este bloco
  etiqueta: GRUPO.REFERENCIA,
};

/** Seções abertas quando o usuário ainda não mexeu em nada. */
export const GRUPOS_ABERTOS_PADRAO: IdGrupo[] = [GRUPO.CONTEUDO];

/** Um campo do inspetor, já com o HTML montado. */
export interface ItemCampo {
  chave: string;
  html: string;
}

/** Uma seção do inspetor, com os itens que caíram nela. */
export interface Secao {
  id: IdGrupo;
  nome: string;
  itens: ItemCampo[];
}

/** A seção de uma chave de campo. */
export function grupoDaChave(chave: string): IdGrupo {
  return SECAO_DA_CHAVE[chave] || GRUPO.CONTEUDO;
}

/**
 * Itens -> seções, na ordem de `ORDEM`, sem seção vazia.
 * A ordem DENTRO da seção é a ordem em que os itens chegaram.
 */
export function agrupar(itens: ItemCampo[]): Secao[] {
  return ORDEM
    .map((id) => ({ id, nome: NOME[id], itens: itens.filter((i) => grupoDaChave(i.chave) === id) }))
    .filter((secao) => secao.itens.length > 0);
}

/** Uma seção aberta? A primeira fica aberta quando nenhuma outra está. */
function estaAberta(secao: Secao, indice: number, abertos: Set<IdGrupo>): boolean {
  if (abertos.has(secao.id)) return true;
  return indice === 0 && !ORDEM.some((id) => abertos.has(id));
}

/** O HTML de uma seção dobrável. */
function secaoHTML(secao: Secao, aberta: boolean): string {
  return `<details class="grupo-campos" data-grupo="${secao.id}"${aberta ? ' open' : ''}>`
    + `<summary>${secao.nome}</summary>`
    + `<div class="grupo-corpo">${secao.itens.map((i) => i.html).join('')}</div>`
    + '</details>';
}

/**
 * O HTML do corpo do inspetor.
 *
 * @param itens os campos já montados
 * @param abertos seções abertas (o inspetor guarda isto
 *   entre redesenhos, senão cada troca de bloco fecharia tudo de novo)
 */
export function agruparEmSecoes(itens: ItemCampo[], abertos: Set<IdGrupo> | IdGrupo[] = GRUPOS_ABERTOS_PADRAO): string {
  const conjunto: Set<IdGrupo> = abertos instanceof Set ? abertos : new Set(abertos);
  const secoes = agrupar(itens);
  // Uma seção só não precisa de cabeçalho: o corpo sai direto.
  if (secoes.length <= 1) return secoes.flatMap((s) => s.itens.map((i) => i.html)).join('');
  return secoes
    .map((secao, i) => secaoHTML(secao, estaAberta(secao, i, conjunto)))
    .join('');
}

Object.freeze(GRUPO);
