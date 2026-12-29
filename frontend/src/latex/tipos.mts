/** Tipos neutros do parser LaTeX e o contexto que acompanha a conversão. */
import type { ModeloReconhecido } from './modelo-ita.mts';

export interface AvisoParser {
  codigo: string;
  mensagem: string;
  trecho?: string;
  /** Posição no texto de entrada (antes da expansão de macros). */
  origem: number;
}

/** Comando de aparência ou de controle que não vira conteúdo; o relatório o lista. */
export interface Descarte { trecho: string; origem: number }

export interface DadosFigura {
  tipo: 'figura';
  lateral?: boolean;
  imagem: string;
  legenda: string;
  etiqueta: string;
  credito: string;
  /** Percentual da largura do texto ('' = tamanho original). */
  largura: string;
  /** Recorte da imagem em %: `esquerda;topo;direita;base` (vazio: inteira). */
  recorte?: string;
  /** Trecho TikZ interno para sanitização e compilação em PNG durante a importação (nunca vai para `dados.tikz`). */
  tikzFonte?: string;
}

export interface DadosPranchaLatex {
  tipo: 'prancha';
  titulo: string;
  etiqueta: string;
  credito: string;
  subfiguras: DadosFigura[];
}

export interface DadosTabela {
  tipo: 'tabela';
  linhas: string[][];
  cabecalho: boolean;
  quadro: boolean;
  legenda: string;
  etiqueta: string;
  credito: string;
  nota: string;
}

export interface DadosEquacao { tipo: 'equacao'; latex: string; numerada: boolean; etiqueta: string }

export interface DadosTitulo {
  tipo: 'titulo'; nivel: number; titulo: string; etiqueta: string; semNumero?: boolean;
  /** `\part`: a palavra impressa com o número ("Parte", "Part"). */
  parte?: string;
  /** `\\paragraph*{…}`: o título corre dentro do parágrafo que vem depois (ver `juntarTitulosEmLinha`). */
  emLinha?: boolean;
  /** Título de abertura escrito depois de `\\appendix` ou `\\annex`. */
  elemento?: 'apendice' | 'anexo';
}

export interface DadosCapaLatex {
  tipo: 'capa';
  etiqueta: string;
  titulo: string;
  subtitulo: string;
  descricao: string;
  data: string;
  /** Fonte e tamanhos da capa escrita pelo editor (ver blocks/capa-tipografia.mts). */
  tipografia?: Record<string, string>;
}

export type DadosBloco =
  | DadosTitulo
  | DadosCapaLatex
  | { tipo: 'paragrafo'; texto: string }
  | DadosEquacao
  | { tipo: 'lista'; itens: string; ordenada: boolean; alfabetica?: boolean }
  | { tipo: 'codigo'; codigo: string; linguagem: string; titulo?: string; credito?: string }
  | { tipo: 'citacao'; texto: string; autor: string }
  | { tipo: 'nota'; texto: string; titulo?: string }
  | DadosFigura
  | DadosPranchaLatex
  | DadosTabela
  | { tipo: 'latex'; latex: string; ambiente: string };

export type BlocoLatex = DadosBloco & { origem: number };

export interface DocumentoLatex {
  meta: { capa?: boolean; editora?: string; titulo?: string; autores?: string; data?: string };
  /** Modelo institucional reconhecido pela classe, com os dados das folhas pré-textuais. */
  modelo: ModeloReconhecido | null;
  blocos: BlocoLatex[];
  avisos: AvisoParser[];
  descartes: Descarte[];
  /** Chaves de todas as citações encontradas, na ordem de aparição. */
  citacoes: string[];
}

export interface Contexto {
  avisos: AvisoParser[];
  descartes: Descarte[];
  citacoes: Set<string>;
  temCapitulo: boolean;
  /** Como a classe chama a parte, pelo idioma do documento; a página compilada corrige depois. */
  palavraDaParte: string;
  meta?: DocumentoLatex['meta'];
  /** Título em vigor: é ele que um `\label` solto no texto numera. */
  tituloAtual: DadosTitulo | null;
  /** Etiqueta secundária → etiqueta do bloco que a representa no editor. */
  etiquetasEquivalentes: Map<string, string>;
  /** Blocos achados onde só cabe texto (item, célula, legenda); saem logo depois do bloco atual. */
  sobras: DadosBloco[];
  /** Posição (no texto expandido) do bloco em conversão; vira a origem dos avisos. */
  origemAtual: number;
}

const LIMITE_TRECHO_AVISO = 160;

export function criarContexto(temCapitulo: boolean): Contexto {
  return {
    avisos: [], descartes: [], citacoes: new Set(), temCapitulo, palavraDaParte: 'Part', tituloAtual: null,
    etiquetasEquivalentes: new Map(), sobras: [], origemAtual: 0,
  };
}

export function avisar(ctx: Contexto, codigo: string, mensagem: string, trecho?: string): void {
  ctx.avisos.push({
    codigo, mensagem, ...(trecho ? { trecho: trecho.slice(0, LIMITE_TRECHO_AVISO) } : {}), origem: ctx.origemAtual,
  });
}

export function descartar(ctx: Contexto, trecho: string): void {
  ctx.descartes.push({ trecho: trecho.trim().slice(0, LIMITE_TRECHO_AVISO), origem: ctx.origemAtual });
}
