// filepath: web/src/paginar/regras-capitulos.mts
// ============================================================================
// REGRAS PURAS DA MONTAGEM DE CAPÍTULOS: o que conta como conteúdo, como cada
// estilo lista a referência, quem imprime em frente e verso, quais perfis são
// acadêmicos e os interruptores do perfil. Sem DOM, sem registry e sem fatias.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import { entradaABNT } from '../bibliografia.ts';
import type { Referencia } from '../bibliografia.ts';
import { entradaVancouver } from '../bibliografia-vancouver.mts';
import { chamadaEhNumerica, entradaEhVancouver } from '../perfis/estilo-citacao.mts';
import type { EstiloCitacao } from '../perfis/estilo-citacao.mts';
import { ehMetadadoRevisao } from '../revisoes/conteudo.mts';
import type { DocumentoDeCapitulo, ReferenciaCitada } from './capitulos-tipos.mts';

/** O mínimo que as regras leem de um bloco (o registry usa um tipo mais frouxo). */
export interface BlocoDeConteudo {
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** Os cinco blocos que representam os elementos pré-textuais do trabalho. */
const TIPOS_PRETEXTUAIS = new Set<string>([
  TIPO_BLOCO.PRETEXTUAIS_FAPESP,
  TIPO_BLOCO.PRETEXTUAIS_ITA,
  TIPO_BLOCO.PRETEXTUAIS_UNIP,
  TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
  TIPO_BLOCO.PRETEXTUAIS_USP_IFSC,
]);

export function ehBlocoPretextual(b: { tipo?: string } | null | undefined): boolean {
  return typeof b?.tipo === 'string' && TIPOS_PRETEXTUAIS.has(b.tipo);
}

/** O texto puro de um campo (título de seção, título do índice). */
export function texto(valor: unknown): string {
  return String(valor ?? '').replace(/\s+/gu, ' ').trim();
}

export function blocoTemConteudo(b: BlocoDeConteudo | null | undefined): boolean {
  if (!b || !b.dados) return false;
  if (ehBlocoPretextual(b)) return false;
  return Object.entries(b.dados).some(([k, v]) => {
    if (k === '_posTextual' || ehMetadadoRevisao(k)) return false;
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return false;
    if (typeof v === 'object') {
      if (v instanceof Date) return true;
      if (Object.keys(v).length === 0) return false;
    }
    return true;
  });
}

export function documentoTemConteudo(doc: { blocks?: readonly BlocoDeConteudo[] } | null | undefined): boolean {
  return (doc?.blocks || []).some(blocoTemConteudo);
}

/**
 * A linha da lista de Referências, no formato do estilo do perfil.
 *
 * São QUATRO formatos:
 *   - autor-data (ITA, UNIP, Artbook) — sem número, com o autor no formato ABNT;
 *   - numérico NLM/Vancouver (UNIFESP) — "1. SILVA A. Título." (norma 5.3);
 *   - numérico com colchetes (autorais, à escolha; `abntex2-num`) — "[1] SILVA, Ana. Título.";
 *   - numérico ABNT (USP/IFSC, `abntex2-num-USPSC`) — "1 SILVA, Ana. Título.",
 *     que é o que o exemplo oficial da biblioteca imprime (medido na p.39).
 *
 * Está exportada porque a DISTINÇÃO entre os dois numéricos é justamente a que
 * se perde fácil: os dois mostram número na chamada e só a entrada difere.
 */
export function linhaDaReferencia(
  r: ReferenciaCitada | Referencia,
  numero: number,
  estiloCitacao: EstiloCitacao | null | undefined,
): string {
  if (entradaEhVancouver(estiloCitacao)) return `${numero}. ${entradaVancouver(r)}`;
  if (estiloCitacao === 'numerico-colchetes') return `[${numero}] ${entradaABNT(r)}`;
  if (chamadaEhNumerica(estiloCitacao)) return `${numero} ${entradaABNT(r)}`;
  return entradaABNT(r);
}

/**
 * O trabalho é impresso em FRENTE E VERSO?
 *
 * Quem responde é o interruptor `frenteVerso` do bloco pré-textual. Ligado, o
 * paginador põe cada elemento pré-textual e cada seção primária no ANVERSO,
 * inserindo a folha em branco de paridade que faltar — é o que o manual da UNIP
 * exige ("TODA SEÇÃO PRIMÁRIA DEVE SER INICIADA NO ANVERSO DA FOLHA, PÁGINA
 * ÍMPAR" e "ELEMENTOS PRÉ-TEXTUAIS ... NO ANVERSO, COM EXCEÇÃO DA FICHA
 * CATALOGRÁFICA"), e o que a NBR 14724:2024 §5.2.2 admite ("nova página ou
 * página ímpar, no frente/verso"). Desligado, cada um começa em página nova e
 * nenhuma folha em branco é inserida.
 *
 * O PADRÃO vem da instituição (catálogo): a UNIP nasce LIGADA porque o manual
 * dela exige; o TG ITA, a Tese ITA e a UNIFESP nascem desligados, porque os
 * modelos deles são só frente.
 */
export function frenteVersoAtivo(doc: { blocks?: readonly BlocoDeConteudo[] } | null | undefined): boolean {
  const bloco = (doc?.blocks || []).find((b) => ehBlocoPretextual(b));
  return bloco?.dados?.frenteVerso === true;
}

/**
 * Os perfis ACADÊMICOS: os que montam folhas pré-textuais e, por isso, têm
 * páginas pós-textuais (referências obrigatória, listas, apêndices).
 *
 * A lista é explícita de propósito — o Artbook é editorial, não é trabalho
 * acadêmico —, mas ela NÃO pode ficar para trás quando um perfil novo entra: o
 * `paginar.perfis-academicos.test.mjs` cobra que todo perfil de composição
 * `uma-coluna` com bloco pré-textual esteja aqui. Foi assim que o esquecimento
 * do perfil da USP apareceria: sem esta lista, a página de Referências de uma
 * tese da USP só sairia se houvesse citação no texto.
 */
export const PERFIS_ACADEMICOS: readonly string[] = Object.freeze([
  'fapesp-regular', 'fapesp-bolsas', 'tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp', 'usp-ifsc', 'usp-ifsc-en',
]);

/** Os interruptores que a montagem deriva do perfil do documento. */
export interface PerfilDeCapitulos {
  tccUnip: boolean;
  unifesp: boolean;
  teseIta: boolean;
  tgIta: boolean;
  ita: boolean;
  usp: boolean;
  posTextual: boolean;
  sufixoPosTextual: 'unip' | 'unifesp' | 'ita' | 'usp';
  academico: boolean;
  temBlocoPretextual: boolean;
  posTextuaisAtivas: boolean;
  divisorias: boolean;
}

export function perfilDeCapitulos(doc: DocumentoDeCapitulo): PerfilDeCapitulos {
  const estiloId = doc.estilo?.id;
  const tccUnip = estiloId === 'tcc-unip';
  const unifesp = estiloId === 'tese-unifesp';
  const teseIta = estiloId === 'tese-ita';
  const tgIta = estiloId === 'tg-ita';
  // O TG e a TESE do ITA compartilham o bloco pré-textual e, desde que entraram
  // no mecanismo compartilhado, também o esquema de LETRAS (APÊNDICE A, B…).
  const ita = tgIta || teseIta;
  // Os DOIS templates da USP compartilham o mecanismo da UNIP: apêndice e anexo
  // identificados por LETRA, com os elementos extras vindo de `_posTextual`.
  const usp = estiloId === 'usp-ifsc' || estiloId === 'usp-ifsc-en';
  // Os três perfis usam o MESMO mecanismo de elementos pós-textuais com blocos
  // dentro (`_posTextual`); muda o rótulo (letra na UNIP e na USP, número na
  // UNIFESP) e o nome do grupo, que fica gravado no projeto.
  const posTextual = tccUnip || unifesp || usp || ita;
  const sufixoPosTextual = tccUnip ? 'unip' : (unifesp ? 'unifesp' : (ita ? 'ita' : 'usp'));
  const academico = PERFIS_ACADEMICOS.includes(String(estiloId ?? ''));
  const blocos = doc.blocks || [];
  const temBlocoPretextual = blocos.some(ehBlocoPretextual);
  // As folhas PÓS-TEXTUAIS só existem depois de o trabalho começar.
  //
  // Um template recém-inserido não mostra referências, apêndice, anexo,
  // glossário, índice nem folha de registro: elas entram quando o documento tem
  // CONTEÚDO — a pré-textual NÃO conta (ver `blocoTemConteudo`) — e o bloco
  // pré-textual está no documento. Antes disto o comportamento mudava de perfil
  // para perfil: a última folha do TG ITA (folha de registro) e da Tese ITA
  // aparecia num documento em branco, porque o `temFolhaRegistro` nascia ligado.
  //
  // No Artbook não existe pré-textual: lá a pós-textual (o índice) depende só do
  // conteúdo, senão o bloco ficaria inalcançável no perfil.
  const posTextuaisAtivas = documentoTemConteudo(doc) && (!academico || temBlocoPretextual);
  // Página divisória (norma UNIFESP 2.4.3, exemplo 2): uma folha antes de cada
  // seção primária, com o título na parte inferior alinhado à direita. É opção
  // do Template 1, ligada no bloco pré-textual da UNIFESP.
  const blocoPretextualUnifesp = blocos.find(
    (bloco) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
  );
  const divisorias = unifesp && blocoPretextualUnifesp?.dados?.temDivisorias === true;
  return {
    tccUnip, unifesp, teseIta, tgIta, ita, usp, posTextual, sufixoPosTextual,
    academico, temBlocoPretextual, posTextuaisAtivas, divisorias,
  };
}
