// ============================================================================
// QUAL SISTEMA DE CHAMADA O PERFIL USA.
//
// A NBR 10520:2023 aceita os dois — autor-data e numérico —, mas cada
// instituição escolhe um. O ITA e a UNIP usam autor-data (ABNT); a UNIFESP
// adota as recomendações do ICMJE, o "estilo Vancouver", e portanto numérico.
//
// Ver `bibliografia-vancouver.mts` para o formato das entradas e a norma da
// UNIFESP (6.ª ed., 2026) 5.1 e 5.3.
// ============================================================================

export type EstiloCitacao = 'autor-data' | 'numerico';

const NUMERICO = new Set(['tese-unifesp']);

export function estiloDeCitacao(perfil: unknown): EstiloCitacao {
  return NUMERICO.has(String(perfil ?? '')) ? 'numerico' : 'autor-data';
}
