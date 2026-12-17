// Tipos compartilhados dos documentos de exemplo por área.
import type { TipoBloco } from '../constants.ts';
import { COLUNA } from '../constants.ts';

export type BlocoExemplo = {
  id: string;
  tipo: TipoBloco;
  coluna: (typeof COLUNA)[keyof typeof COLUNA];
  dados: Record<string, unknown>;
  /** Caminho no projeto LaTeX. O exemplo TG grava isso para a árvore de pastas. */
  arquivo?: string;
};

export type DocumentoExemplo = {
  blocks: BlocoExemplo[];
  literal: false;
  nocite: false;
  estilo: { id: 'tg-ita'; versao: 1 };
  metadadosAcademicos: Record<string, never>;
  extrasCabecalho?: Record<string, unknown>;
};

export type AreaExemplo = 'engenharia' | 'saude' | 'humanas';

export type ExemploCatalogado = {
  id: string;
  /** Nome curto no seletor. */
  nome: string;
  area: AreaExemplo;
  rotuloArea: string;
  titulo: string;
  descricao: string;
  carregar: () => DocumentoExemplo;
};
