// filepath: web/src/exportar.js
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

import { blocks } from './blocks/registry.ts';
import { TEX_RECORTE, recorteAtivo } from './blocks/prancha.mts';
import { bibtexDe, chavesCitadas, chaveDeOrdem } from './bibliografia.ts';
import type { Referencia } from './bibliografia.ts';
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import type { BlocoDoc } from './state.ts';
import type { Bloco, CtxPaginacao } from './blocks/registry/comum.ts';

/** O documento de onde o `.tex` sai — só o que a exportação lê. */
type DocExport = {
  blocks: BlocoDoc[];
  literal?: boolean;
  nocite?: boolean;
  estilo?: { id: string; versao: number };
  metadadosAcademicos?: Record<string, string>;
};

type DefExport = {
  toTeX: (b: Bloco, ctx: CtxPaginacao) => string;
  colunaPadrao?: string;
  foraDaGrade?: boolean;
};

/**
 * Referências que entram na lista, na ordem alfabética da ABNT: as citadas e,
 * com `\nocite{*}`, todas as declaradas.
 */
export function referenciasCitadas(doc: DocExport) {
  const refs = doc.blocks
    .filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA)
    .map((b) => ({ ...b.dados, id: b.id }) as Referencia & { id: string });
  const citadas = new Set(chavesCitadas(doc.blocks
    .filter((b) => b.tipo !== TIPO_BLOCO.REFERENCIA)
    .flatMap((b) => Object.values(b.dados).filter((v) => typeof v === 'string'))));
  return refs
    .filter((r) => doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort((a, b) => chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR'));
}

/** O `.bib` com as referências que a lista usa. */
export function gerarBib(doc: DocExport) {
  return bibtexDe(referenciasCitadas(doc));
}

/** Preâmbulo: a classe e os pacotes que o corpo vai exigir. */
function preambulo(doc: DocExport) {
  const temTabela = doc.blocks.some((b) => b.tipo === TIPO_BLOCO.TABELA);
  const temListrada = doc.blocks.some((b) => b.tipo === TIPO_BLOCO.TABELA && b.dados.listrada);
  // O recorte automático das pranchas precisa do `trimclip` e da macro
  // `\pranchacobrir` — só entram quando alguma prancha pede recorte.
  const temRecorte = doc.blocks.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && recorteAtivo(b.dados));
  return '% Gerado pelo editor web/ do projeto. Compila com artbook.cls.\n'
    + '\\documentclass{artbook}\n'
    + (temTabela ? '\\usepackage{array}\n\\usepackage{seqsplit}\n' : '')
    + (temListrada ? '\\usepackage{colortbl}\n' : '')
    + (temRecorte ? TEX_RECORTE : '');
}

/** O corpo: cada capítulo cercado pela grade, e o que fica fora dela. */
function corpo(doc: DocExport, ctx: CtxPaginacao) {
  const partes: string[] = [];
  let capitulo: { nota: string[]; texto: string[] } | null = null;

  const fecharCapitulo = () => {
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
    const def = (blocks as Record<string, DefExport | undefined>)[b.tipo];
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
function rodapeDeReferencias(doc: DocExport) {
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
function descargaDePranchas(doc: DocExport) {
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
 * @param {object} doc    o documento (`blocks`, `nocite`)
 * @param {Map} numeros   a numeração decidida pelo paginador
 */
export function gerarTeX(doc: DocExport, numeros: Map<string, string>) {
  return preambulo(doc)
    + '\n\\begin{document}\n\n'
    + corpo(doc, { numeros }).join('\n')
    + rodapeDeReferencias(doc)
    + descargaDePranchas(doc)
    + '\n\\end{document}\n';
}
