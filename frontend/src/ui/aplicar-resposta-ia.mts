// Ponte de interface: o núcleo calcula o documento; state faz um checkpoint
// único para que Ctrl+Z reverta a resposta inteira.
import { realcarAlteracoesIA } from './realce-ia.mts';
import * as estado from '../state.ts';
import type { BlocoEstado } from '../state.ts';
import { aplicar, type OpcoesAplicacao } from '../ia/aplicar.mts';

let atualizarInterface: (() => void) | null = null;

/** Liga a aplicação ao renderizador do editor sem acoplar o núcleo ao DOM. */
export function definirAtualizadorDaInterface(atualizar: () => void): void {
  atualizarInterface = atualizar;
}

/** Pede ao editor para redesenhar a folha depois de uma mudança feita por fora dele. */
export function atualizarInterfaceDoEditor(): void {
  atualizarInterface?.();
}

export function aplicarRespostaIA(
  idsDoTrecho: readonly string[],
  novos: readonly BlocoEstado[],
  opcoes: OpcoesAplicacao<BlocoEstado> = {},
): BlocoEstado[] {
  const antes = estado.doc.blocks;
  const resultado = aplicar(estado.doc.blocks, idsDoTrecho, novos, opcoes);
  estado.aplicarBlocos(resultado);
  atualizarInterface?.();
  realcarAlteracoesIA(antes, resultado);
  return resultado;
}
