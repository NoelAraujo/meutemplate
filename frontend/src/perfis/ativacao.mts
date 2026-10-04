import {
  catalogoPadrao, validarSelecaoPerfil,
  type CatalogoDePerfis, type PerfilDocumento,
} from './documento.mts';

export type { PerfilDocumento } from './documento.mts';

/** Evento de diagnóstico emitido a cada etapa da ativação. */
export interface RegistroDePerfil {
  modulo: string;
  etapa: string;
  perfil: string;
  pedido: number;
  ms: number;
  [detalhe: string]: unknown;
}

export type ResultadoAtivacao =
  | { ok: true; perfil: string }
  | { ok: false; perfil: string; obsoleta?: true; erro?: string };

export interface OpcoesDoAtivador {
  /** Catálogo de perfis; por padrão, o catálogo embutido. */
  catalogo?: CatalogoDePerfis;
  /** Prepara o que o perfil precisa (os CSS) antes de aplicar. */
  preparar: (perfil: PerfilDocumento) => unknown;
  lerAtual: () => PerfilDocumento | null | undefined;
  aplicar: (perfil: PerfilDocumento, preparado?: unknown) => void;
  /** Desfaz uma aplicação que falhou; por padrão, reaplica o perfil anterior. */
  restaurar?: (anterior: PerfilDocumento | null | undefined) => void;
  registrar?: (evento: RegistroDePerfil) => void;
  agora?: () => number;
}

/** A mensagem de um erro lançado, sem exigir que ele seja um `Error`. */
const mensagemDoErro = (falha: unknown): string =>
  String((falha as { message?: unknown } | null | undefined)?.message || falha);

/** Orquestra preparação/commit; callbacks tornam as falhas e corridas testáveis sem DOM. */
export function criarAtivadorPerfis({
  catalogo = catalogoPadrao,
  preparar,
  lerAtual,
  aplicar,
  // `restaurar` pode receber `undefined` (quando `lerAtual()` não devolve nada);
  // o padrão é `aplicar`, e a chamada fica protegida pelo try/catch da restauração.
  restaurar = aplicar as (anterior: PerfilDocumento | null | undefined) => void,
  registrar = () => {},
  agora = () => globalThis.performance?.now?.() ?? Date.now(),
}: OpcoesDoAtivador): (valor: unknown) => Promise<ResultadoAtivacao> {
  if (typeof preparar !== 'function' || typeof aplicar !== 'function' || typeof lerAtual !== 'function') {
    throw new TypeError('preparar, lerAtual e aplicar são necessários');
  }
  let sequencia = 0;
  return async function ativar(valor: unknown): Promise<ResultadoAtivacao> {
    const pedido = ++sequencia;
    const selecao = validarSelecaoPerfil(catalogo, valor);
    if (!selecao.ok) return { ok: false, perfil: lerAtual()?.id || 'artbook', erro: selecao.erro };
    const alvo = selecao.perfil;
    const inicio = agora();
    const evento = (etapa: string, detalhe: Record<string, unknown> = {}): void => {
      try { registrar({ modulo: 'perfil-documento', etapa, perfil: alvo.id, pedido, ms: Math.max(0, Math.round(agora() - inicio)), ...detalhe }); } catch { /* logger nunca bloqueia a troca */ }
    };
    evento('preparacao-iniciada');
    let preparado;
    try {
      preparado = await preparar(alvo);
    } catch (erro) {
      const atual = lerAtual()?.id || 'artbook';
      evento('falha-preparacao', { erro: mensagemDoErro(erro).slice(0, 180) });
      return { ok: false, perfil: atual, erro: mensagemDoErro(erro) };
    }
    if (pedido !== sequencia) {
      evento('pedido-obsoleto');
      return { ok: false, obsoleta: true, perfil: lerAtual()?.id || 'artbook' };
    }
    const anterior = lerAtual();
    evento('preparacao-concluida');
    try {
      aplicar(alvo, preparado);
      evento('ativado');
      return { ok: true, perfil: alvo.id };
    } catch (erro) {
      try { restaurar(anterior); } catch (erroRestauracao) {
        evento('falha-restauracao', { erro: mensagemDoErro(erroRestauracao).slice(0, 180) });
      }
      evento('falha-aplicacao', { erro: mensagemDoErro(erro).slice(0, 180) });
      return { ok: false, perfil: anterior?.id || 'artbook', erro: mensagemDoErro(erro) };
    }
  };
}
