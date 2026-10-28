// filepath: web/src/test-registry.mts
// ============================================================================
// RENDERIZADORES OPCIONAIS NOS TESTES.
//
// O registry guarda um STUB leve para os tipos que carregam um chunk próprio
// (`diagrama-cuda` hoje): assim a paleta abre sem baixar modelo, SVG e TikZ.
// O renderer de verdade chega por `registrarBlocoOpcional`, chamado pelo
// carregador (`blocks/cuda-loader.mts`) quando o usuário insere o bloco ou abre
// um projeto que já o tem.
//
// No Node não existe `<link>`/`onload`, então o carregador do navegador não
// serve: o teste importa o módulo do renderer e registra direto. Quem paginar
// ou exportar um bloco opcional precisa chamar isto antes.
// ============================================================================

import { registrarBlocoOpcional } from './blocks/registry.ts';
import { diagramaCuda } from './blocks/registry/blocos/diagrama-cuda.ts';

let registrados = false;

/** Instala no registry os renderizadores que, no navegador, vêm por chunk. */
export function registrarRenderizadoresOpcionais(): void {
  if (registrados) return;
  registrarBlocoOpcional('diagrama-cuda', diagramaCuda);
  registrados = true;
}
