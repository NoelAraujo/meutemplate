/**
 * Configurações centralizadas do frontend.
 * Valores podem ser sobrescritos por variáveis de ambiente em build time
 * ou por atributos data-* no HTML em runtime.
 */

function lerEnv(nome, padrao) {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[nome] !== undefined) {
    return import.meta.env[nome];
  }
  if (typeof document !== 'undefined') {
    const el = document.querySelector(`[data-config-${nome.toLowerCase().replace(/_/g, '-')}]`);
    if (el) return el.dataset.configName;
  }
  return padrao;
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
