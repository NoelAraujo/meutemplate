// Montagem dos blocos de exemplo — o molde é o mesmo dos três documentos.
import { COLUNA, CREDITO_PADRAO, TIPO_BLOCO, LINGUAGEM } from '../constants.ts';
import type { TipoBloco } from '../constants.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import type { BlocoExemplo, DocumentoExemplo } from './tipos.ts';

export { CREDITO_PADRAO, LINGUAGEM, TIPO_BLOCO };

/**
 * `$$…$$` é matemática de EXIBIÇÃO (display) e quebra o parágrafo no editor.
 * Em texto corrido use só `$…$` (em linha). Equação em bloco próprio é
 * `equacao()` — nunca `$$` no meio da frase.
 *
 * Ver AGENTS.md ("Exemplos e documentos de demonstração").
 */
export function proibirDisplayNoTexto(texto: string, onde: string): string {
  if (texto.includes('$$')) {
    throw new Error(
      `${onde}: não use $$ no meio do texto — quebra o parágrafo. `
      + 'Use $…$ em linha ou o bloco equacao() para display.',
    );
  }
  return texto;
}

export type FabricaBlocos = {
  par: (texto: string) => BlocoExemplo;
  sec: (titulo: string) => BlocoExemplo;
  cap: (titulo: string) => BlocoExemplo;
  lista: (marcada: 'sim' | 'nao', itens: string) => BlocoExemplo;
  nota: (titulo: string, corpo: string) => BlocoExemplo;
  citacao: (texto: string, autor: string) => BlocoExemplo;
  codigo: (linguagem: string, titulo: string, texto: string, quebra?: 'sim' | 'nao') => BlocoExemplo;
  figura: (imagem: string, legenda: string, etiqueta: string, figuraLargura?: string) => BlocoExemplo;
  equacao: (latex: string, opcoes?: {
    numerada?: 'sim' | 'nao';
    etiqueta?: string;
    figura?: { tipo: string; altura?: number; opcoes?: Record<string, string | boolean> };
  }) => BlocoExemplo;
  tabela: (legenda: string, etiqueta: string, linhas: string[][], opcoes?: {
    listrada?: boolean;
    credito?: string;
  }) => BlocoExemplo;
  referencia: (chave: string, titulo: string) => BlocoExemplo;
};

export function criarFabrica(prefixo: string): FabricaBlocos {
  let sequencia = 0;
  const ano = String(new Date().getFullYear());
  const bloco = (tipo: TipoBloco, dados: Record<string, unknown>): BlocoExemplo => ({
    id: `${prefixo}-${++sequencia}`,
    tipo,
    coluna: COLUNA.TEXTO,
    dados,
  });

  return {
    par: (texto) => bloco(TIPO_BLOCO.PARAGRAFO, { texto: proibirDisplayNoTexto(texto, 'par()') }),
    sec: (titulo) => bloco(TIPO_BLOCO.SECAO, { titulo: proibirDisplayNoTexto(titulo, 'sec()') }),
    cap: (titulo) => bloco(TIPO_BLOCO.CAPITULO, { numero: '', prefixo: '', titulo: proibirDisplayNoTexto(titulo, 'cap()') }),
    lista: (marcada, itens) => bloco(TIPO_BLOCO.LISTA, { marcada, itens: proibirDisplayNoTexto(itens, 'lista()') }),
    nota: (titulo, corpo) => bloco(TIPO_BLOCO.NOTA_LATERAL, {
      titulo: proibirDisplayNoTexto(titulo, 'nota()'),
      corpo: proibirDisplayNoTexto(corpo, 'nota()'),
    }),
    citacao: (texto, autor) => bloco(TIPO_BLOCO.CITACAO, {
      texto: proibirDisplayNoTexto(texto, 'citacao()'),
      autor,
    }),
    codigo: (linguagem, titulo, texto, quebra = 'sim') =>
      bloco(TIPO_BLOCO.CODIGO, { linguagem, titulo, codigo: texto, credito: CREDITO_PADRAO, quebra }),
    figura: (imagem, legenda, etiqueta, figuraLargura = '80') =>
      bloco(TIPO_BLOCO.FIGURA, {
        imagem,
        imagemLargura: 640,
        imagemAltura: 320,
        legenda,
        etiqueta,
        figuraLargura,
        credito: CREDITO_PADRAO,
      }),
    equacao: (latex, opcoes = {}) =>
      bloco(TIPO_BLOCO.EQUACAO, {
        latex,
        numerada: opcoes.numerada ?? 'nao',
        etiqueta: opcoes.etiqueta ?? '',
        ...(opcoes.figura ? { figura: opcoes.figura } : {}),
      }),
    tabela: (legenda, etiqueta, linhas, opcoes = {}) =>
      bloco(TIPO_BLOCO.TABELA, {
        legenda,
        credito: opcoes.credito ?? CREDITO_PADRAO,
        etiqueta,
        listrada: opcoes.listrada ?? false,
        tabela: { linhas },
      }),
    referencia: (chave, titulo) => {
      const bibtex = `@book{${chave},\n  author = {Equipe Editorial},\n  title = {${titulo}},\n  year = {${ano}},\n  address = {São José dos Campos},\n  publisher = {Acervo fictício do documento demonstrativo}\n}`;
      return bloco(TIPO_BLOCO.REFERENCIA, { bibtex, ...dadosDaEntradaBibTeX(analisarBibTeX(bibtex)) });
    },
  };
}

export function fecharDocumento(blocks: BlocoExemplo[]): DocumentoExemplo {
  return {
    blocks,
    literal: false,
    nocite: false,
    estilo: { id: 'tg-ita', versao: 1 },
    metadadosAcademicos: {},
    extrasCabecalho: { latexPastas: ['pretextuais', 'capitulos', 'figuras'] },
  };
}
