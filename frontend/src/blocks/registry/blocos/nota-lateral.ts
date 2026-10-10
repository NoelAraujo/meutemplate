// filepath: web/src/blocks/registry/blocos/nota-lateral.ts
import { analisar, html, paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, esc, meio } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- \begin{sideblock} (l.337-350) — aceita as duas colunas ------------
export const notaLateral: DefinicaoBloco = {
  label: 'Nota lateral',
  categoria: 'aparte',
  fields: [
    { key: 'titulo', label: 'Título (opcional)', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'corpo', label: 'Conteúdo', tipo: TIPO_CAMPO.AREA, inline: true },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.NOTA_LATERAL),
  colunaPadrao: COLUNA.NOTA,
  trocaColuna: true,
  // MEDIDO: nota->nota = 23,7pt de linha de base (8,74 da entrelinha + 15);
  // parágrafo->nota = 15,6pt (10,44 + 5,2) -> "antes" 6pt.
  espacos: { antes: 6, depois: 15 },
  precisaDepois: 3,          // \needspace{3\baselineskip} (l.339)
  fatias: (b, ctx) => {
    const titulo = String(b.dados?.titulo || '').trim();
    const contadorMat = { prox: 0 };
    const contexto = meio(ctx, b, 'corpo');
    const classe = ctx.literal ? ' class="par-literal"' : '';
    const corpo = paragrafos(b.dados?.corpo, ctx.literal).map((p) => {
      const { pedacos } = analisar(p, ctx.contadorNotas, contadorMat);
      return `<p${classe}>${html(pedacos, contexto)}</p>`;
    }).join('');
    return [{
      tipo: TIPO_BLOCO.NOTA_LATERAL, id: b.id, nome: 'Nota lateral',
      blocoLateral: b.dados?.blocoLateral,
      atributos: attr(b, notaLateral), campoNota: 'corpo',
      html: `<aside class="nota-lateral"${attr(b, notaLateral)}>`
        + (titulo ? `<div class="titulo"${editavel(b, 'titulo')}>${esc(titulo)}</div>` : '')
        + `<div class="conteudo"${editavel(b, 'corpo')}>${corpo}</div></aside>`,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b) => `\\begin{sideblock}[${paraLaTeX(String(b.dados?.titulo || '').trim())}]\n`
    + `${paragrafos(b.dados?.corpo).map((p) => paraLaTeX(p)).join('\n\n')}\n\\end{sideblock}`,
  resumo: (b) => `${String(b.dados?.titulo || '')} ${String(textoSimples(b.dados?.corpo || '')).slice(0, 40)}`.trim(),
};
