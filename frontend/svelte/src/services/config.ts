/**
 * Configurações centralizadas do frontend.
 * Valores podem ser sobrescritos por variáveis de ambiente em build time
 * ou por atributos data-* no HTML em runtime.
 */

function lerEnv(nome: string, padrao: string): string {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[nome] !== undefined) {
    return import.meta.env[nome];
  }
  if (typeof document !== 'undefined') {
    const el = document.querySelector<HTMLElement>(`[data-config-${paraAtributo(nome)}]`);
    if (el) return el.dataset[paraChaveDataset(nome)] ?? padrao;
  }
  return padrao;
}

/** VITE_USE_MOCK_BACKEND → vite-use-mock-backend (data-config-*). */
function paraAtributo(nome: string): string {
  return nome.toLowerCase().replace(/_/g, '-');
}

/** VITE_USE_MOCK_BACKEND → configViteUseMockBackend (dataset). */
function paraChaveDataset(nome: string): string {
  const partes = nome.toLowerCase().split('_').map((p) => p[0].toUpperCase() + p.slice(1));
  return `config${partes.join('')}`;
}

export const CONFIG = Object.freeze({
  // Prefixo das URLs de API: vazio = mesmo origin (o proxy do dev/preview
  // encaminha /api para o backend, sem CORS). Só aponte para uma URL absoluta
  // se o frontend for servido por outro servidor SEM proxy.
  API_BASE_URL: lerEnv('VITE_API_BASE_URL', ''),
  SINALIZADOR_WS_URL: lerEnv('VITE_SINALIZADOR_WS_URL', 'ws://127.0.0.1:8766'),
  AMBIENTE: lerEnv('VITE_AMBIENTE', 'development'),
  NOME_APLICACAO: 'Artbook Editor',
  // Se true, os serviços usam mocks controlados; se false, chamam a API real.
  USE_MOCK_BACKEND: lerEnv('VITE_USE_MOCK_BACKEND', 'true') !== 'false'
});
