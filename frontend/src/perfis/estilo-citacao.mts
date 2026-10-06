// ============================================================================
// QUAL SISTEMA DE CHAMADA O PERFIL USA.
//
// A NBR 10520:2023 aceita os dois — autor-data e numérico —, mas cada
// instituição escolhe um. O ITA e a UNIP usam autor-data (ABNT); a UNIFESP
// adota as recomendações do ICMJE, o "estilo Vancouver", e portanto numérico.
//
// O SISTEMA NUMÉRICO tem DUAS roupas, e elas não se confundem:
//
//   - `numerico`      — a chamada é o NÚMERO e a ENTRADA da lista é o formato
//                       NLM/Vancouver (a UNIFESP, norma 5.1 e 5.3);
//   - `numerico-abnt` — a chamada é o NÚMERO, mas a ENTRADA continua ABNT: é o
//                       caso da USP, cujo modelo carrega `abntex2-num-USPSC`.
//                       MEDIDO no exemplo oficial (p.39): a lista de
//                       referências sai "1 ASSOCIAÇÃO BRASILEIRA DE NORMAS
//                       TÉCNICAS. NBR 14724: …", numerada na ordem de citação e
//                       sem virar NLM. Sem esta distinção a USP herdava a
//                       entrada Vancouver da UNIFESP, que é de outra norma.
//
// Ver `bibliografia-vancouver.mts` para as entradas NLM e `bibliografia.ts`
// (`entradaABNT`) para as ABNT.
// ============================================================================

export type EstiloCitacao = 'autor-data' | 'numerico' | 'numerico-abnt';

/** Chamada é o número E a entrada é NLM/Vancouver (UNIFESP). */
const NUMERICO_VANCOUVER = new Set(['tese-unifesp']);

/** Chamada é o número, mas a entrada continua ABNT (USP/IFSC). */
const NUMERICO_ABNT = new Set(['usp-ifsc', 'usp-ifsc-en']);

export function estiloDeCitacao(perfil: unknown): EstiloCitacao {
  const id = String(perfil ?? '');
  if (NUMERICO_VANCOUVER.has(id)) return 'numerico';
  if (NUMERICO_ABNT.has(id)) return 'numerico-abnt';
  return 'autor-data';
}

/**
 * A chamada no texto é o NÚMERO — vale para os DOIS sistemas numéricos. Quem
 * pergunta isso é o `inline.ts`; o FORMATO da entrada é outra pergunta, e quem
 * responde é `entradaEhVancouver`.
 */
export const chamadaEhNumerica = (estilo: EstiloCitacao | null | undefined): boolean =>
  estilo === 'numerico' || estilo === 'numerico-abnt';

/**
 * A entrada da lista de referências segue o formato NLM/Vancouver. É `false` no
 * `numerico-abnt`, em que a lista continua ABNT — apenas numerada.
 */
export const entradaEhVancouver = (estilo: EstiloCitacao | null | undefined): boolean =>
  estilo === 'numerico';
