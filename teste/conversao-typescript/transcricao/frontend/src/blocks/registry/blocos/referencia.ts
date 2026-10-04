// filepath: web/src/blocks/registry/blocos/referencia.js
import { COLUNA, TIPO_CAMPO } from '../../../constants.ts';

// --- referência bibliográfica (a entrada; a lista é montada no fim) ------
export const referencia = {
  categoria: 'referencia',
  label: 'Referência (ABNT)',
  fields: [
    { key: 'bibtex', label: 'Entrada BibTeX', tipo: TIPO_CAMPO.AREA,
      dica: 'Cole a entrada completa. A chave, autoria, título, ano e dados editoriais são reconhecidos automaticamente.' },
  ],
  defaults: {
    bibtex: '',
    // Campos derivados mantêm projetos e citações antigas compatíveis.
    chave: '',
    autor: '',
    titulo: '',
    ano: '',
    detalhes: '',
  },
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 0, depois: 0 },
  // Não entra no fluxo: o paginador monta a página de Referências no fim,
  // só com as entradas CITADAS e em ordem alfabética — é o que o BibTeX faz.
  fatias: () => [],
  toTeX: () => '',
  resumo: (b: { dados: { autor: string; ano: string; }; }) => `${b.dados.autor || ''} (${b.dados.ano || 's.d.'})`.trim(),
  foraDoFluxo: true,
};
