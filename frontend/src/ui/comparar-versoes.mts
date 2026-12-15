// ============================================================================
// COMPARAR VERSÕES — lógica pura da prévia aluno × professor.
//
// O modo só MUDA O QUE A TELA MOSTRA: o documento salvo (`st.doc` e
// `m.material`) fica intacto. A outra versão nasce de uma cópia rasa do
// documento com only `metadadosAcademicos.material.versao` trocada; o paginador
// continua sendo o mesmo e decide o que entra pelos `material.mts`.
// ============================================================================

import {
  comMaterial,
  materialDoDocumento,
  normalizarMaterial,
  VERSAO_MATERIAL,
  type Material,
  type VersaoMaterial,
} from '../material.mts';

/** Rótulo de cada coluna — a mesma frase no menu e no topo da folha. */
export const ROTULO_VERSAO: Readonly<Record<VersaoMaterial, string>> = Object.freeze({
  [VERSAO_MATERIAL.ALUNO]: 'Aluno · campos em branco',
  [VERSAO_MATERIAL.PROFESSOR]: 'Professor · gabarito',
});

/** A versão oposta à que está sendo editada. */
export function outraVersao(versao: VersaoMaterial): VersaoMaterial {
  return versao === VERSAO_MATERIAL.ALUNO ? VERSAO_MATERIAL.PROFESSOR : VERSAO_MATERIAL.ALUNO;
}

/** A versão corrente que o paginador leria do documento. */
export function versaoDoDocumento(doc: { metadadosAcademicos?: unknown } | null | undefined): VersaoMaterial {
  return materialDoDocumento(doc?.metadadosAcademicos).versao;
}

export function rotuloDaVersao(versao: VersaoMaterial): string {
  return ROTULO_VERSAO[versao];
}

/**
 * Cópia rasa do documento com OUTRA versão do material, sem tocar no original.
 *
 * Os blocos são compartilhados de propósito: o paginador só lê `doc.blocks` e
 * filtra por `blocosVisiveis`; quem clona para mexer em medidas é o app, antes
 * de chamar `paginar`. O que não pode ser compartilhado é o cabeçalho — trocar
 * `m.material` no objeto original salvaria a outra versão no projeto.
 */
export function documentoDaVersao<T extends Record<string, unknown>>(
  doc: T,
  versao: VersaoMaterial,
): T & { metadadosAcademicos: Record<string, unknown> } {
  const material = materialDoDocumento(doc?.metadadosAcademicos);
  const trocado: Material = normalizarMaterial({ ...material, versao });
  return {
    ...doc,
    metadadosAcademicos: comMaterial(doc?.metadadosAcademicos, trocado),
  } as T & { metadadosAcademicos: Record<string, unknown> };
}

/** A cópia do documento mostrada na segunda coluna: sempre a versão oposta. */
export function documentoDaOutraVersao<T extends Record<string, unknown>>(
  doc: T,
): T & { metadadosAcademicos: Record<string, unknown> } {
  return documentoDaVersao(doc, outraVersao(versaoDoDocumento(doc)));
}

/**
 * Scroll proporcional entre duas colunas: a mesma fração da faixa rolável da
 * origem vira a mesma fração da faixa do destino. Faixa vazia (coluna que não
 * rola) manda a zero; valores fora da faixa são presos nela.
 */
export function rolagemProporcional(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  alvoScrollHeight: number,
  alvoClientHeight: number,
): number {
  const faixa = Math.max(0, scrollHeight - clientHeight);
  const faixaAlvo = Math.max(0, alvoScrollHeight - alvoClientHeight);
  if (faixaAlvo <= 0) return 0;
  const proporcao = faixa > 0 ? Math.min(1, Math.max(0, scrollTop / faixa)) : 0;
  return Math.round(proporcao * faixaAlvo);
}

/**
 * Escala da coluna na comparação: a folha nunca passa do zoom do editor nem
 * da largura disponível para a coluna. Assim as duas versões cabem lado a lado
 * sem rolagem horizontal, mesmo quando o zoom pedido é 100%.
 */
export function escalaDaComparacao(zoomEditor: number, larguraColuna: number, larguraFolha: number): number {
  if (!(larguraFolha > 0) || !(larguraColuna > 0)) return zoomEditor > 0 ? zoomEditor : 1;
  const base = zoomEditor > 0 ? zoomEditor : 1;
  return Math.min(base, larguraColuna / larguraFolha);
}

/** Preferência de sessão do interruptor ("sim" liga; todo o resto desliga). */
export function preferenciaArmazenada(valor: string | null | undefined): boolean {
  return valor === 'sim';
}

export function valorDaPreferencia(ativo: boolean): 'sim' | 'nao' {
  return ativo ? 'sim' : 'nao';
}
