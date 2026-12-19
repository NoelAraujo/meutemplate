// filepath: web/src/paginar/capitulos-tipos.mts
// ============================================================================
// Os contratos intermediários de `montarCapitulos`: bloco de entrada, contexto
// da montagem, capítulo montado e a folha final que consome o paginador.
//
// Só tipos: nenhuma regra e nenhum DOM. O `paginar/capitulos.ts` e os módulos
// extraídos (`regras-capitulos`, `capitulos-conteudo`, `folhas-*`) falam esta
// língua, e os `any` internos caem aos poucos sem tocar na saída do HTML.
// ============================================================================

import type { ContextoBloco } from '../blocks/registry/comum.ts';
import type { Contador } from '../inline.ts';
import type { Referencia } from '../bibliografia.ts';
import type { EstiloCitacao } from '../perfis/estilo-citacao.mts';
import type { BlocoEstado } from '../state.ts';
import type { Fatia, PaginaFinal, Rotulo } from './tipos.ts';

/** O bloco que entra no paginador: o mesmo formato do estado do editor. */
export type BlocoDeCapitulo = BlocoEstado;

/** Uma referência citada, com o id do bloco que a produziu. */
export interface ReferenciaCitada extends Referencia {
  id?: string;
  [chave: string]: unknown;
}

/** O documento visto pela montagem de capítulos. */
export interface DocumentoDeCapitulo {
  blocks: BlocoDeCapitulo[];
  estilo?: { id?: string } | null;
  literal?: boolean;
  metadadosAcademicos?: Record<string, unknown> | null;
  [chave: string]: unknown;
}

/** A definição mínima de um tipo de bloco que a montagem consulta. */
export interface DefinicaoDeCapitulo {
  colunaPadrao?: string;
  fatias: (bloco: BlocoDeCapitulo, ctx: ContextoBloco) => Fatia[];
  [chave: string]: unknown;
}

export type RegistroDeBlocos = Record<string, DefinicaoDeCapitulo>;

/** O contexto de citação/texto que as folhas geradas compartilham. */
export interface ContextoDeFolha {
  literal: boolean;
  contadorNotas: Contador;
  citacoes?: ReadonlyMap<string, Referencia> | null;
  numerosCitacao?: ReadonlyMap<string, number> | null;
  estiloCitacao: EstiloCitacao;
  rotulos?: ReadonlyMap<string, Rotulo> | null;
}

/** As dependências que o paginador entrega a `montarCapitulos`. */
export interface ContextoDeMontagem {
  doc: DocumentoDeCapitulo;
  registry: RegistroDeBlocos;
  ctx: ContextoBloco;
  contadorNotas: Contador;
  refsCitadas: ReferenciaCitada[];
  citacoes?: ReadonlyMap<string, Referencia> | null;
  numerosCitacao?: ReadonlyMap<string, number> | null;
  estiloCitacao?: EstiloCitacao;
  rotulos?: ReadonlyMap<string, Rotulo> | null;
  composicao?: string;
  colunaDoGrupo?: Map<string, string>;
  fluxoEntreColunas?: boolean;
}

/** O cabeçalho pronto de um capítulo (HTML e os metadados das folhas). */
export interface CabecalhoDeCapitulo {
  id?: string;
  tituloSecao?: string;
  marcaCorrente?: string;
  html: string;
}

/** Um capítulo montado: os dois maços de fatias e o HTML do cabeçalho. */
export interface CapituloMontado {
  capituloId?: string;
  cabecalho: CabecalhoDeCapitulo | null;
  nota: Fatia[];
  texto: Fatia[];
  /** Folha divisória opcional (UNIFESP), inserida antes do conteúdo. */
  divisoria?: string | null;
}

/** A página final que o paginador desenha (contrato de `paginar/tipos.ts`). */
export type PaginaMontada = PaginaFinal;

/** A folha de texto livre do glossário ITA. */
export interface PaginaDeTextoIta {
  id: string;
  titulo: string;
  singular: string;
  tituloCampo: string;
  textoTitulo: string;
  campo: string;
  texto: string;
  blocoId: string;
}

/** A página de apêndice/anexo que os perfis descrevem para o paginador. */
export interface PaginaPosTextualMontavel {
  id: string;
  grupo: string;
  letra: string;
  tipoElemento: string;
  titulo: string;
  tituloCampo: string;
  campo: string;
  textoTitulo: string;
  texto: string;
  blocoId: string;
  tituloDireto: boolean;
}

/** A mesma página na UNIFESP, que usa `numero` arábico em vez de letra. */
export interface PaginaPosTextualUnifespMontavel {
  id: string;
  grupo: string;
  numero: string;
  tipoElemento: string;
  titulo: string;
  tituloCampo: string;
  campo: string;
  textoTitulo: string;
  texto: string;
  blocoId: string;
  tituloDireto: boolean;
}
