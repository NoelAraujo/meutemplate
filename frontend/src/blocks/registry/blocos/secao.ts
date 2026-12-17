// filepath: web/src/blocks/registry/blocos/secao.ts
import { paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc, CAMPO_ETIQUETA, normalizarEtiquetaLatex } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- \subheading (l.936-943) --------------------------------------------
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
  toTeX: (b, ctx) => `\\subheading{${ctx.numeros?.get(b.id) || ''}}{${paraLaTeX(b.dados?.titulo || '')}}`
    + (normalizarEtiquetaLatex(b.dados?.etiqueta) ? `\\label{${normalizarEtiquetaLatex(b.dados?.etiqueta)}}` : ''),
  resumo: (b, ctx) => `${ctx.numeros?.get(b.id) || ''} ${String(b.dados?.titulo ?? '')}`,
};

/** Subníveis compartilham a edição e o comportamento de quebra da seção. */
function criarSubnivel(tipo: string, label: string): DefinicaoBloco {
  const def: DefinicaoBloco = {
    ...secao,
    label,
    defaults: defaultsDoTipo(tipo),
    fatias: (b, ctx) => [{
      tipo, id: b.id, nome: label,
      html: `<header class="secao ${tipo}"${attr(b, def)}>`
        + `<span class="num">${esc(ctx.numeros?.get(b.id) || '')}</span>`
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados?.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }],
  };
  return def;
}

export const subsecao = criarSubnivel(TIPO_BLOCO.SUBSECAO, 'Subseção');
export const subsubsecao = criarSubnivel(TIPO_BLOCO.SUBSUBSECAO, 'Subsubseção');
export const subsubsubsecao = criarSubnivel(TIPO_BLOCO.SUBSUBSUBSECAO, 'Subsubsubseção');
