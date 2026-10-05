import { CONFIG } from './config.ts';

/**
 * Cliente HTTP do lado ABERTO (projetos locais, imagens, exportação).
 *
 * Não injeta credencial: o editor self-host não tem conta e não tem token. O
 * produto hospedado autentica por cookie `HttpOnly` na mesma origem, que o
 * navegador envia sozinho — guardar token em `localStorage` era justamente o
 * antipadrão que a divisão aberto × nuvem elimina
 * (docs/arquitetura/PLANO-OPEN-CORE.md §5.5 e §8.1).
 */
export interface OpcoesRequisicao {
  metodo?: string;
  corpo?: unknown;
  headers?: Record<string, string>;
  ndjson?: boolean;
}

export async function requisicao(caminho: string, { metodo = 'GET', corpo, headers = {}, ndjson = false }: OpcoesRequisicao = {}): Promise<Response> {
  const url = `${CONFIG.API_BASE_URL}${caminho}`;
  const hdrs = { ...headers };

  if (corpo !== undefined) {
    hdrs['Content-Type'] = ndjson ? 'application/x-ndjson' : 'application/json';
  }

  const init = {
    method: metodo,
    headers: hdrs,
    body: corpo === undefined ? undefined : (ndjson ? corpo as BodyInit : JSON.stringify(corpo))
  };

  return fetch(url, init);
}

/**
 * Wrapper conveniente que já converte erro em exceção e resposta em JSON.
 */
export async function requisicaoJson(caminho: string, opcoes: OpcoesRequisicao = {}): Promise<any> {
  const res = await requisicao(caminho, opcoes);
  if (!res.ok) throw await erroDaResposta(res);
  return res.status === 204 ? null : res.json();
}

/**
 * Converte uma resposta HTTP malsucedida em Error, preservando a mensagem do
 * backend e marcando `conflito` no 409 (revisão divergente do projeto).
 * Único ponto de tradução resposta→erro; exportService e projetoService usam.
 */
export async function erroDaResposta(res: Response): Promise<Error & { conflito?: boolean }> {
  const corpo = await res.json().catch(() => null);
  const erro: Error & { conflito?: boolean } = new Error(corpo?.erro || `HTTP ${res.status}`);
  if (res.status === 409) erro.conflito = true;
  return erro;
}
