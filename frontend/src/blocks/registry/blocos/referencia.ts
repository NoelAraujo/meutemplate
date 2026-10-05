// filepath: web/src/blocks/registry/blocos/referencia.ts
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- referência bibliográfica (a entrada; a lista é montada no fim) ------
export const referencia: DefinicaoBloco = {
  categoria: 'referencia',
  label: 'Referência (ABNT)',
  fields: [
    { key: 'bibtex', label: 'Entrada BibTeX', tipo: TIPO_CAMPO.AREA,
      dica: 'Cole a entrada completa. A chave, autoria, título, ano e dados editoriais são reconhecidos automaticamente.' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.REFERENCIA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 0, depois: 0 },
  // Não entra no fluxo: o paginador monta a página de Referências no fim,
  // só com as entradas CITADAS e em ordem alfabética — é o que o BibTeX faz.
  fatias: () => [],
  toTeX: () => '',
  resumo: (b) => `${String(b.dados?.autor ?? '')} (${String(b.dados?.ano ?? '') || 's.d.'})`.trim(),
  foraDoFluxo: true,
};
