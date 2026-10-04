import { CONFIG } from './config.ts';
import { authService } from './authService.ts';

/**
 * Cliente HTTP central do Artbook.
 * Injeta token JWT automaticamente quando o usuário está autenticado.
 * Usuários anônimos (free) não enviam cabeçalho de autorização.
 *
 * @param {string} caminho - caminho relativo à API (ex: /api/projetos)
 * @param {object} opcoes
 * @param {string} [opcoes.metodo='GET']
 * @param {any} [opcoes.corpo]
 * @param {Record<string,string>} [opcoes.headers]
 * @param {boolean} [opcoes.ndjson=false]
 * @returns {Promise<Response>}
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

  const token = authService.getToken();
  if (token) {
    hdrs['Authorization'] = `Bearer ${token}`;
  }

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
