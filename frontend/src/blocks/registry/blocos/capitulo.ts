// filepath: web/src/blocks/registry/blocos/capitulo.ts
import { paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc, CAMPO_ETIQUETA, normalizarEtiquetaLatex } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { palavraDaParte, rotuloDaParte } from '../../parte.mts';

// --- \chapterhead (l.914-918) — fora do fluxo, abre página ---------------
export const capitulo: DefinicaoBloco = {
  label: 'Cabeçalho de capítulo',
  categoria: 'abertura',
  fields: [
    { key: 'numero',  label: 'Número',  tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'prefixo', label: 'Prefixo das seções', tipo: TIPO_CAMPO.TEXTO,
      dica: 'vazio = número escrito no capítulo; sem número, a ordem do livro (1, 2, …)' },
    { key: 'titulo',  label: 'Título',  tipo: TIPO_CAMPO.TEXTO, inline: true },
    CAMPO_ETIQUETA,
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.CAPITULO),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    const num = b.dados?.semNumero ? '' : String(ctx.numeros?.get(b.id) || b.dados?.numero || '');
    const parte = palavraDaParte(b.dados);
    const rotulo = rotuloDaParte(b.dados, num);
    return [{
      tipo: TIPO_BLOCO.CAPITULO, id: b.id, nome: 'Cabeçalho de capítulo',
      html: `<header class="capitulo${parte ? ' parte' : ''}"${attr(b, capitulo)}>`
        + (rotulo ? `<span class="rotulo-parte">${esc(rotulo)}</span>` : '')
        + (num && !parte ? `<span class="num"${editavel(b, 'numero')}>${esc(num)}</span>` : '')
        + `<span class="tit"${editavel(b, 'titulo')}>`
        + `${comMarcas({ texto: b.dados?.titulo, ctx, bloco: b, campo: 'titulo' })}</span></header>`,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b, ctx) => {
    const semNumero = !!b.dados?.semNumero;
    const parte = palavraDaParte(b.dados);
    const numero = semNumero ? '' : String(ctx.numeros?.get(b.id) || b.dados?.numero || '');
    const titulo = `\\chapterhead{${parte ? rotuloDaParte(b.dados, numero) : numero}}`
      + `{${paraLaTeX(b.dados?.titulo || '')}}`;
    // Fora do artbook.cls quem numera é a classe: ela precisa saber que este não conta.
    return '\\clearpage\n'
      + ((semNumero || parte) && ctx.perfil && ctx.perfil !== 'artbook' ? `\\mtoSemNumero{${titulo}}` : titulo)
      + (normalizarEtiquetaLatex(b.dados?.etiqueta) ? `\\label{${normalizarEtiquetaLatex(b.dados?.etiqueta)}}` : '');
  },
  resumo: (b) => b.dados?.titulo,
};
