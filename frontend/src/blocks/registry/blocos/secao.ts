// filepath: web/src/blocks/registry/blocos/secao.ts
import { paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc, CAMPO_ETIQUETA, normalizarEtiquetaLatex } from '../comum.ts';
import type { BlocoComum, ContextoBloco, DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- \subheading (l.936-943) --------------------------------------------
/**
 * O título no `.tex`. No artbook.cls os níveis têm o mesmo desenho e o número é
 * o que o editor manda; nos demais quem numera é a CLASSE, então o nível tem de
 * ir junto: só com `\subheading`, um "2.1.1" saía "2.2" no PDF.
 */
function secaoTeX(b: BlocoComum, ctx: ContextoBloco, nivel: number): string {
  const numero = b.dados?.semNumero ? '' : (ctx.numeros?.get(b.id) || '');
  const corpo = `{${numero}}{${paraLaTeX(b.dados?.titulo || '')}}`;
  const daClasse = ctx.perfil && ctx.perfil !== 'artbook';
  const comando = daClasse && nivel > 2 ? `\\mtoSubtitulo{${nivel}}${corpo}` : `\\subheading${corpo}`;
  const etiqueta = normalizarEtiquetaLatex(b.dados?.etiqueta);
  return (daClasse && b.dados?.semNumero ? `\\mtoSemNumero{${comando}}` : comando) + (etiqueta ? `\\label{${etiqueta}}` : '');
}

export const secao: DefinicaoBloco = {
  categoria: 'texto',
  label: 'Seção',
  fields: [
    { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.TEXTO },
    CAMPO_ETIQUETA,
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.SECAO),
  colunaPadrao: COLUNA.TEXTO,
  // MEDIDO no PDF: última linha do parágrafo -> título = 23,05pt de linha de
  // base a linha de base (12,24 da entrelinha + 10,8 de vão). A régua fica a
  // 3,5pt da linha de base e o texto seguinte começa 17,35pt depois dela.
  espacos: { antes: 11, depois: 6.6 },
  // \needspace{10\baselineskip} (l.937): o título tem de arrastar consigo
  // as 10 linhas seguintes, senão muda de página.
  precisaDepois: 10,
  fatias: (b, ctx) => {
    const num = b.dados?.semNumero ? '' : (ctx.numeros?.get(b.id) || '');
    return [{
      tipo: TIPO_BLOCO.SECAO, id: b.id, nome: 'Seção',
      html: `<header class="secao"${attr(b, secao)}>`
        + (num ? `<span class="num">${esc(num)}</span>` : '')
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados?.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b, ctx) => secaoTeX(b, ctx, 2),
  resumo: (b, ctx) => `${ctx.numeros?.get(b.id) || ''} ${String(b.dados?.titulo ?? '')}`,
};

/** Subníveis compartilham a edição e o comportamento de quebra da seção. */
function criarSubnivel(tipo: string, label: string, nivel: number): DefinicaoBloco {
  const def: DefinicaoBloco = {
    ...secao,
    label,
    defaults: defaultsDoTipo(tipo),
    fatias: (b, ctx) => [{
      tipo, id: b.id, nome: label,
      html: `<header class="secao ${tipo}"${attr(b, def)}>`
        + (b.dados?.semNumero ? '' : `<span class="num">${esc(ctx.numeros?.get(b.id) || '')}</span>`)
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados?.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }],
    toTeX: (b, ctx) => secaoTeX(b, ctx, nivel),
  };
  return def;
}

export const subsecao = criarSubnivel(TIPO_BLOCO.SUBSECAO, 'Subseção', 3);
export const subsubsecao = criarSubnivel(TIPO_BLOCO.SUBSUBSECAO, 'Subsubseção', 4);
export const subsubsubsecao = criarSubnivel(TIPO_BLOCO.SUBSUBSUBSECAO, 'Subsubsubseção', 5);
