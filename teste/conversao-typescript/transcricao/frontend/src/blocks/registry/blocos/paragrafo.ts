// filepath: web/src/blocks/registry/blocos/paragrafo.js
import { analisar, palavras, paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { fatiaDePalavras } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, meio } from '../comum.ts';
import type { Bloco, CtxPaginacao } from '../comum.ts';

// --- parágrafo do corpo: divisível entre páginas ------------------------
export const paragrafo = {
  categoria: 'texto',
  label: 'Parágrafo',
  fields: [{ key: 'texto', label: 'Texto', tipo: TIPO_CAMPO.AREA, inline: true }],
  defaults: { texto: 'Escreva aqui. Uma linha em branco começa outro parágrafo.' },
  colunaPadrao: COLUNA.TEXTO,
  // MEDIDO: 6,01mm de linha de base a linha de base entre parágrafos
  // (12,24pt de entrelinha + 5pt de \parskip).
  espacos: { antes: 0, depois: 5 },
  fatias: (b: Bloco, ctx: CtxPaginacao) => {
    // Bloco vazio continua tendo um parágrafo: sem isso ele sumiria da folha
    // e não haveria onde clicar para digitar.
    const textos = paragrafos(b.dados.texto, ctx.literal);
    if (!textos.length) textos.push('');
    // Um contador de equações para o BLOCO inteiro: os parágrafos são
    // parseados um a um, e o índice da equação tem de valer no campo todo.
    const contadorMat = { prox: 0 };
    const origem = { id: b.id, campo: 'texto' };
    return textos.map((texto) => {
      const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat);
      const itens = palavras(pedacos);
      return fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: b.id, nome: 'Parágrafo',
          atributos: `${attr(b, paragrafo)}${editavel(b, 'texto')}`,
          classe: ctx.literal ? 'par par-literal' : 'par',
          campoNota: 'texto', ctx: meio(ctx, b, 'texto'),
        },
        itens, de: 0, ate: itens.length, continua: false,
      });
    });
  },
  // `paraLaTeX`: a marcação inline vira comando (`**x**` -> `\textbf{x}`).
  // Sem isso o .tex levaria asteriscos literais.
  toTeX: (b: Bloco) => paragrafos(b.dados.texto).map(paraLaTeX).join('\n\n'),
  resumo: (b: Bloco) => textoSimples(paragrafos(b.dados.texto)[0] || '').slice(0, 60),
};
