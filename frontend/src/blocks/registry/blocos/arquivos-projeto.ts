/** Arquivos e pastas de um projeto LaTeX importado. Só o painel LaTeX os mostra: não têm folha, paleta nem `.tex` gerado. */
import { defaultsDoTipo } from '../../catalogo.mts';
import type { DefinicaoBloco } from '../comum.ts';

const interno = (label: string, tipo: string): DefinicaoBloco => ({
  label,
  categoria: 'texto',
  naPaleta: false,
  foraDoFluxo: true,
  defaults: defaultsDoTipo(tipo),
  fatias: () => [],
  toTeX: () => '',
  resumo: (b) => String(b.dados?.caminho ?? ''),
});

export const arquivoDoProjeto = interno('Arquivo do projeto', 'arquivo');
export const pastaDoProjeto = interno('Pasta do projeto', 'pasta');
