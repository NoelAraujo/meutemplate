import { catalogoPadrao, validarSelecaoPerfil } from './documento.mts';
import type { CatalogoPerfis, EstiloRef, Perfil } from './documento.mts';

/** Orquestra preparação/commit; callbacks tornam as falhas e corridas testáveis sem DOM. */
export function criarAtivadorPerfis({
  catalogo = catalogoPadrao,
  preparar,
  lerAtual,
  aplicar,
  restaurar = aplicar,
  registrar = () => {},
  agora = () => globalThis.performance?.now?.() ?? Date.now(),
}: {
  catalogo?: CatalogoPerfis;
  preparar(perfil: Perfil): unknown;
  lerAtual(): { id?: string } | null | undefined;
  aplicar(perfil: Perfil, preparado?: unknown): void;
  restaurar?(anterior: { id?: string } | null | undefined): void;
  registrar?(registro: Record<string, unknown>): void;
  agora?(): number;
}) {
  if (typeof preparar !== 'function' || typeof aplicar !== 'function' || typeof lerAtual !== 'function') {
    throw new TypeError('preparar, lerAtual e aplicar são necessários');
  }
  let sequencia = 0;
  return async function ativar(valor: EstiloRef) {
    const pedido = ++sequencia;
    const selecao = validarSelecaoPerfil(catalogo, valor);
    if (!selecao.ok) return { ok: false, perfil: lerAtual()?.id || 'artbook', erro: selecao.erro };
    const alvo = selecao.perfil;
    if (!alvo) return { ok: false, perfil: lerAtual()?.id || 'artbook', erro: 'perfil indisponível' };
    const inicio = agora();
    const evento = (etapa: string, detalhe = {}) => {
      try { registrar({ modulo: 'perfil-documento', etapa, perfil: alvo.id, pedido, ms: Math.max(0, Math.round(agora() - inicio)), ...detalhe }); } catch { /* logger nunca bloqueia a troca */ }
    };
    evento('preparacao-iniciada');
    let preparado;
    try {
      preparado = await preparar(alvo);
    } catch (erro) {
      const atual = lerAtual()?.id || 'artbook';
      evento('falha-preparacao', { erro: String(erro instanceof Error && erro.message ? erro.message : erro).slice(0, 180) });
      return { ok: false, perfil: atual, erro: String(erro instanceof Error && erro.message ? erro.message : erro) };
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
        evento('falha-restauracao', { erro: String(erroRestauracao instanceof Error && erroRestauracao.message ? erroRestauracao.message : erroRestauracao).slice(0, 180) });
      }
      evento('falha-aplicacao', { erro: String(erro instanceof Error && erro.message ? erro.message : erro).slice(0, 180) });
      return { ok: false, perfil: anterior?.id || 'artbook', erro: String(erro instanceof Error && erro.message ? erro.message : erro) };
    }
  };
}
