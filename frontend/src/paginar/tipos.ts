// filepath: web/src/paginar/tipos.ts
// ============================================================================
// Os contratos que o paginador troca com o resto do editor: a fatia colocável,
// as medidas da folha, a nota de pé e a folha do desenho final. Sem DOM e sem
// lógica — só o formato, para que `paginar/*` e os consumidores falem a mesma
// língua sem importar uns aos outros.
// ============================================================================

/** Uma fatia colocável: um pedaço de bloco que o paginador mede e corta. */
export interface Fatia {
  tipo?: string;
  /** Grupo de exercício que tenta ficar inteiro na coluna, no fluxo entre colunas. */
  grupoNaColuna?: string;
  id?: string;
  nome?: string;
  html: string;
  notas: Array<{ n: number; texto: string }>;
  fatiar: ((espaco: number) => { parte: Fatia; resto: Fatia | null } | null) | null;
  largura?: number;
  altura?: number;
  linhaAltura?: number;
  [chave: string]: any;
}

/** As medidas do `:root` do artbook.css, em px. */
export interface MedidasPagina {
  papelW: number;
  papelH: number;
  manchaW: number;
  manchaH: number;
  colNota: number;
  colTexto: number;
  linha: number;
  linhaNota: number;
  linhaCodigo: number;
}

/** Uma nota de rodapé já resolvida para o desenho. */
export interface Nota { n: number; texto: string }

/** Uma etiqueta `\label{}` do documento: o que o `\ref{}` imprime. */
export interface Rotulo { tipo: string; nome: string; numero: string; id: string }

/** A folha especial gerada (pré-textuais, folha de registro…). */
export interface PaginaEspecial {
  id?: string;
  html: string;
  classes?: string;
  semFolio?: boolean;
  titulo?: string;
  paridadeAlvo?: string;
  contaFolha?: boolean;
  blocoId?: string;
}

/** O que a folha precisa saber da prancha desenhada nela. */
export interface PranchaInfo {
  html: string;
  escuro?: boolean;
  sangrar?: boolean;
  raio?: number | string;
  /** Id do bloco prancha: é o que liga a folha ao item da lista lateral. */
  origemId?: string;
}

/**
 * Uma folha do desenho final. O app lê `folio`/`folioSimples` para o cabeçalho,
 * `itens`/`texto`/`nota` para as colunas e `notas`/`rodape` para as notas de pé.
 * Os campos são opcionais porque cada tipo de folha (comum, pré-textual,
 * prancha, em branco) preenche só o que usa.
 */
export interface PaginaFinal {
  /** Origem semântica, inclusive nas continuações da bibliografia. */
  secaoDocumento?: 'conteudo' | 'bibliografia';
  numero?: number;
  numeroImpresso?: number;
  paridade?: string;
  capitulo?: string | null;
  capituloId?: string;
  nota?: { itens: Array<{ f: Fatia; gap: number }>; rodape?: Nota[]; notas?: Nota[] };
  texto?: { itens: Array<{ f: Fatia; gap: number }>; rodape?: Nota[]; notas?: Nota[] };
  itens?: Array<{ f: Fatia; gap: number }>;
  rodape?: Nota[];
  notas?: Nota[];
  usado?: number;
  prancha?: PranchaInfo;
  semFolio?: boolean;
  paginaEspecial?: PaginaEspecial;
  paginaEmBrancoUnip?: boolean;
  folio?: string;
  folioSimples?: string;
  /** Cabeçalho corrente da UNIFESP: o nome da seção, nas folhas de continuação. */
  cabecalhoCorrente?: string;
  /** O número que vai NO cabeçalho corrente — o fólio do canto fica vazio. */
  numeroCorrente?: string;
  [chave: string]: unknown;
}
