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
//   - `numerico-colchetes` — a chamada é [1] e a entrada é ABNT numerada "[1] SILVA…":
//                       é o que o autor ESCOLHE nos templates autorais (`abntex2-num`).
//
// Ver `bibliografia-vancouver.mts` para as entradas NLM e `bibliografia.ts`
// (`entradaABNT`) para as ABNT.
// ============================================================================

export type EstiloCitacao = 'autor-data' | 'numerico' | 'numerico-abnt' | 'numerico-colchetes';

/** Chamada é o número E a entrada é NLM/Vancouver (UNIFESP). */
const NUMERICO_VANCOUVER = new Set(['tese-unifesp']);

/** Chamada é o número, mas a entrada continua ABNT (USP/IFSC). */
const NUMERICO_ABNT = new Set(['usp-ifsc', 'usp-ifsc-en']);

/**
 * Os perfis em que a PESSOA escolhe o sistema de chamada: os autorais, que não
 * seguem norma de instituição nenhuma. Nos templates institucionais a norma da
 * instituição manda (ITA e UNIP: autor-data; UNIFESP e USP: numérico) e a
 * opção NÃO existe — nem na tela, nem se o arquivo trouxer a escolha gravada.
 * O teste `estilo-citacao.test.mjs` confere esta lista com o grupo `autoral`
 * do catálogo, para um template autoral novo não ficar de fora.
 */
const PERFIS_COM_ESCOLHA = new Set(['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report']);

export const perfilEscolheCitacao = (perfil: unknown): boolean => PERFIS_COM_ESCOLHA.has(String(perfil ?? ''));

/** O que a pessoa pode escolher onde há escolha. */
export type EscolhaDeCitacao = 'autor-data' | 'numerico';

/** A escolha gravada no projeto (`m.citacao`); qualquer outra coisa vale autor-data. */
export function escolhaDeCitacao(metadados: unknown): EscolhaDeCitacao {
  const meta = metadados && typeof metadados === 'object' && !Array.isArray(metadados)
    ? metadados as Record<string, unknown> : {};
  return meta.citacao === 'numerico' ? 'numerico' : 'autor-data';
}

/**
 * O sistema de chamada do documento. Num template institucional só o perfil
 * decide; nos autorais, a escolha do projeto vale — o numérico leva a entrada
 * ABNT numerada (`numerico-colchetes`: a chamada sai [1], como o `abntex2-num`).
 */
export function estiloDeCitacao(perfil: unknown, escolha?: EscolhaDeCitacao | null): EstiloCitacao {
  const id = String(perfil ?? '');
  if (NUMERICO_VANCOUVER.has(id)) return 'numerico';
  if (NUMERICO_ABNT.has(id)) return 'numerico-abnt';
  if (PERFIS_COM_ESCOLHA.has(id) && escolha === 'numerico') return 'numerico-colchetes';
  return 'autor-data';
}

/**
 * A chamada no texto é o NÚMERO — vale para os DOIS sistemas numéricos. Quem
 * pergunta isso é o `inline.ts`; o FORMATO da entrada é outra pergunta, e quem
 * responde é `entradaEhVancouver`.
 */
export const chamadaEhNumerica = (estilo: EstiloCitacao | null | undefined): boolean =>
  estilo === 'numerico' || estilo === 'numerico-abnt' || estilo === 'numerico-colchetes';

/**
 * A entrada da lista de referências segue o formato NLM/Vancouver. É `false` no
 * `numerico-abnt`, em que a lista continua ABNT — apenas numerada.
 */
export const entradaEhVancouver = (estilo: EstiloCitacao | null | undefined): boolean =>
  estilo === 'numerico';
