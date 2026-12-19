// filepath: web/src/app/colaboracao-tipos.ts
// ============================================================================
// COLABORAÇÃO — tipos compartilhados entre os módulos extraídos.
//
// Fica separado para que os módulos `colaboracao-*` importem o contrato sem
// dependerem uns dos outros em tempo de execução.
// ============================================================================

import type { BlocoEstado } from '../state.ts';
import type { PerfilDocumento } from '../perfis/documento.mts';

/** O que a colaboração precisa do ponto de entrada. */
export interface DepsDaColaboracao {
  renderizar(opcoes?: { inspetor?: boolean; documentoTemporario?: BlocoEstado[] | null; seguir?: string | null }): boolean | undefined;
  revelarBloco(el: Element): void;
  atualizarBotaoLiteral(): void;
  desenharInspetor(): void;
  diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }): void;
  fixarPerfilNaTela(perfil: PerfilDocumento): void;
  prepararEstilosDoPerfil(perfil: PerfilDocumento): Promise<PerfilDocumento>;
  /** Falha visível para o usuário (o pacote opcional que não carregou, por ex.). */
  mostrarErro(mensagem: string): void;
}
