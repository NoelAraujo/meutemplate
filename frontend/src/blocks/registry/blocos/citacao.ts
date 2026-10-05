// filepath: web/src/blocks/registry/blocos/citacao.ts
import { textoSimples, paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- \begin{pullquote} + \quoteauthor (l.297-300) -----------------------
export const citacao: DefinicaoBloco = {
  categoria: 'aparte',
  label: 'Citação destacada',
  fields: [
    { key: 'texto', label: 'Citação', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'autor', label: 'Autor', tipo: TIPO_CAMPO.TEXTO, inline: true },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.CITACAO),
  colunaPadrao: COLUNA.NOTA,
  trocaColuna: true,
  espacos: { antes: 6, depois: 6 },
  precisaDepois: 4,          // \needspace{4\baselineskip} (l.298)
  fatias: (b, ctx) => [{
    tipo: TIPO_BLOCO.CITACAO, id: b.id, nome: 'Citação destacada', campoNota: 'texto',
    html: `<blockquote class="citacao"${attr(b, citacao)}>`
      + `<div class="texto"${editavel(b, 'texto')}>`
      + `${comMarcas({ texto: b.dados?.texto, ctx, bloco: b, campo: 'texto' })}</div>`
      + (b.dados?.autor ? `<div class="autor"${editavel(b, 'autor')}>${esc(b.dados.autor)}</div>` : '')
      + '</blockquote>',
    notas: [], fatiar: null,
  }],
  toTeX: (b) => `\\begin{pullquote}\n${paraLaTeX(b.dados?.texto)}\n\\end{pullquote}\n`
    + `\\quoteauthor{${paraLaTeX(b.dados?.autor || '')}}`,
  resumo: (b) => String(textoSimples(b.dados?.texto)).slice(0, 50),
};
