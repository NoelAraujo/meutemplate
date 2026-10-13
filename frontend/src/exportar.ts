// filepath: web/src/exportar.ts
// ============================================================================
// EXPORTAÇÃO — o `.tex` e o `.bib` que o usuário baixa.
//
// Este módulo NÃO toca no DOM: recebe o documento e devolve texto. Duas
// consequências práticas:
//   * roda no Node, então dá para testar o arquivo gerado (exportar.test.mjs);
//   * a dependência do documento virou PARÂMETRO em vez de estado de módulo
//     escondido (`st.doc`), o que deixa explícito de onde sai cada caractere.
//
// O `.tex` é montado com a MESMA estrutura do `artbook.cls`: a grade
// (`\gridstart` … `\gridmid` … `\gridend`) cerca o corpo de cada capítulo nas
// duas colunas, e o que está fora da grade (a prancha) sai entre capítulos.
// ============================================================================

import { textosSemRevisoes } from './revisoes/conteudo.mts';
import { blocks } from './blocks/registry.ts';
import { TEX_RECORTE, recorteAtivo } from './blocks/prancha.mts';
import { linhasComFigura } from './blocks/prancha.mts';
import { bibtexDe, chavesCitadas, chaveDeOrdem, type Referencia } from './bibliografia.ts';
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import {
  PERFIL_DO_PACOTE_PADRAO, opcoesDaClasse, pacoteDoPerfil, type PacoteDePerfil,
} from './perfis/exportacao-latex.mts';
import type { ContextoBloco } from './blocks/registry/comum.ts';

/** Um bloco cru do documento: os dados variam por tipo. */
export interface BlocoExportavel {
  id: string;
  tipo: string;
  coluna?: string;
  dados: Record<string, unknown>;
}

export interface DocumentoExportavel {
  blocks: BlocoExportavel[];
  /** Com `\nocite{*}`, todas as referências declaradas entram na lista. */
  nocite?: unknown;
}

/** A numeração decidida pelo paginador, por id de bloco. */
export type NumerosDaExportacao = Map<string, unknown>;

/** A entrada de referência que a lista usa: os dados do bloco mais o id. */
export type ReferenciaDoDocumento = Referencia & { id: string };

/** O que a exportação precisa de cada tipo do catálogo (os blocos são JS). */
interface BlocoDoCatalogo {
  toTeX: (b: BlocoExportavel, ctx: ContextoBloco) => string;
  foraDaGrade?: boolean;
  colunaPadrao?: string;
}

/**
 * Referências que entram na lista, na ordem alfabética da ABNT: as citadas e,
 * com `\nocite{*}`, todas as declaradas.
 */
export function referenciasCitadas(doc: DocumentoExportavel): ReferenciaDoDocumento[] {
  const refs = doc.blocks
    .filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA)
    .map((b) => ({ ...b.dados, id: b.id } as ReferenciaDoDocumento));
  const citadas = new Set(chavesCitadas(doc.blocks
    .filter((b) => b.tipo !== TIPO_BLOCO.REFERENCIA)
    .flatMap((b) => textosSemRevisoes(b.dados))));
  return refs
    .filter((r) => doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort((a, b) => chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR'));
}

/** O `.bib` com as referências que a lista usa. */
export function gerarBib(doc: DocumentoExportavel): string {
  return bibtexDe(referenciasCitadas(doc));
}

/**
 * Preâmbulo: a classe DO PERFIL (com as opções que ele exige), os adaptadores
 * nossos e os pacotes que o corpo vai exigir.
 *
 * O pacote vem do contrato `perfis/exportacao-latex.mts` (o mesmo JSON que o
 * backend usa para montar o `.zip`): a classe, as opções, o que entra logo
 * depois dela e quais adaptadores carregar. Sem pacote, vale o do Artbook — é o
 * que os chamadores antigos esperam.
 */
function preambulo(doc: DocumentoExportavel, pacote: PacoteDePerfil): string {
  const temTabela = doc.blocks.some((b) => b.tipo === TIPO_BLOCO.TABELA || b.tipo === TIPO_BLOCO.CRONOGRAMA);
  const temListrada = doc.blocks.some((b) => (b.tipo === TIPO_BLOCO.TABELA && b.dados.listrada) || b.tipo === TIPO_BLOCO.CRONOGRAMA);
  // O recorte automático das pranchas precisa do `trimclip` e da macro
  // `\pranchacobrir` — só entram quando alguma prancha pede recorte.
  const temRecorte = pacote.perfil === 'artbook' && doc.blocks.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && recorteAtivo(b.dados));
  const temSubfiguras = pacote.perfil !== 'artbook' && doc.blocks.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && linhasComFigura(b.dados).length > 1);
  const opcoes = opcoesDaClasse(pacote, doc);
  return `% Gerado pelo editor. Perfil: ${pacote.perfil}. Compila com ${pacote.motor}`
    + ' (ver README.md do pacote).\n'
    + `\\documentclass${opcoes.length ? `[${opcoes.join(',')}]` : ''}{${pacote.classe}}\n`
    + pacote.posClasse.map((linha) => `${linha}\n`).join('')
    + pacote.adaptadores.map((nome) => `\\usepackage{${nome}}\n`).join('')
    // `supertabular` é quem deixa a tabela PARTIR entre páginas repetindo o
    // cabeçalho — o `tabular` era uma caixa só, e o `longtable` não compila
    // dentro do `paracol` do artbook.cls.
    + (temTabela ? '\\usepackage{array}\n\\usepackage{seqsplit}\n\\usepackage{supertabular}\n' : '')
    + (temListrada ? '\\usepackage{colortbl}\n' : '')
    + (temRecorte ? TEX_RECORTE : '')
    + (temSubfiguras ? '\\newcounter{mtoSubfigura}[figure]\n\\renewcommand{\\themtoSubfigura}{\\thefigure(\\alph{mtoSubfigura})}\n' : '');
}

/** O corpo: cada capítulo cercado pela grade, e o que fica fora dela. */
function corpo(doc: DocumentoExportavel, ctx: ContextoBloco): string[] {
  const partes: string[] = [];
  let capitulo: { nota: string[]; texto: string[] } | null = null;

  const fecharCapitulo = (): void => {
    if (!capitulo) return;
    const vazio = !capitulo.nota.length && !capitulo.texto.length;
    if (!vazio) {
      if (capitulo.nota.length) partes.push('\\gridstart', ...capitulo.nota);
      else partes.push('\\gridstart');
      partes.push('\\gridmid', ...capitulo.texto, '\\gridend', '');
    }
    capitulo = null;
  };

  for (const b of doc.blocks) {
    const def: BlocoDoCatalogo | undefined = (blocks as Record<string, BlocoDoCatalogo | undefined>)[b.tipo];
    if (!def) continue;
    // Capítulo e o que está fora da grade fecham o capítulo corrente e saem
    // sozinhos, sem coluna.
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      fecharCapitulo();
      partes.push(def.toTeX(b, ctx), '');
      capitulo = { nota: [], texto: [] };
      continue;
    }
    if (def.foraDaGrade) {
      fecharCapitulo();
      partes.push(def.toTeX(b, ctx), '');
      continue;
    }
    if (!capitulo) capitulo = { nota: [], texto: [] };
    const col = b.coluna || def.colunaPadrao;
    (col === COLUNA.NOTA ? capitulo.nota : capitulo.texto).push(def.toTeX(b, ctx), '');
  }
  fecharCapitulo();
  return partes;
}

/** A página de Referências, quando há referência para listar. */
function rodapeDeReferencias(doc: DocumentoExportavel): string {
  if (!referenciasCitadas(doc).length) return '';
  return `${doc.nocite ? '\\nocite{*}\n' : ''}`
    + `\n% Só entram na lista as obras citadas com \\cite{}. O arquivo\n`
    + `% referencias.bib tem de estar ao lado deste .tex.\n`
    + `\\referencias{referencias}\n`;
}

/**
 * A classe enfileira pranchas para o próximo shipout. Se o documento contém
 * APENAS pranchas, não há página de texto que dispare a fila; descarregá-la
 * aqui permite exportar uma prancha isolada sem criar uma folha em branco.
 */
function descargaDePranchas(doc: DocumentoExportavel): string {
  if (!doc.blocks.some((b) => b.tipo === TIPO_BLOCO.PRANCHA)) return '';
  return '\n\\clearpage\n\\makeatletter\n'
    + '\\ifx\\prancha@pendentes\\@empty\\else\n'
    + '  \\global\\prancha@emitindotrue\n'
    + '  \\let\\reserved@a\\prancha@pendentes\n'
    + '  \\global\\let\\prancha@pendentes\\@empty\n'
    + '  \\reserved@a\n'
    + '  \\global\\prancha@emitindofalse\n'
    + '\\fi\n\\makeatother\n';
}

/**
 * O `.tex` completo.
 *
 * O `pacote` é o do perfil do documento (`pacoteDoPerfil`); sem ele, sai o do
 * Artbook, como antes de a exportação virar por perfil.
 */
export function gerarTeX(
  doc: DocumentoExportavel,
  numeros: NumerosDaExportacao,
  pacote: PacoteDePerfil | null = null,
): string {
  const escolhido = pacote || pacoteDoPerfil(PERFIL_DO_PACOTE_PADRAO);
  if (!escolhido) throw new Error('o manifesto não tem o pacote do perfil padrão');
  return preambulo(doc, escolhido)
    + '\n\\begin{document}\n\n'
    + corpo(doc, { numeros, perfil: escolhido.perfil }).join('\n')
    + rodapeDeReferencias(doc)
    + (escolhido.perfil === 'artbook' ? descargaDePranchas(doc) : '')
    + '\n\\end{document}\n';
}
