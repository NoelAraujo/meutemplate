// filepath: web/src/blocks/registry/blocos/lista.ts
import { analisar, html, paraLaTeX } from '../../../inline.ts';
import { fatiaDeItens } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, meio } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- lista (itemize/enumerate) ------------------------------------------
export const lista: DefinicaoBloco = {
  categoria: 'texto',
  label: 'Lista',
  fields: [
    { key: 'itens', label: 'Itens', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'estiloNumeracao', label: 'Numeração', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['decimal', '1. numérica'], ['alfabetica', 'a) alfabética']] },
    { key: 'marcada', label: 'Marcadores', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['sim', '• marcadores'], ['nao', '1. numerada']] },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.LISTA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 5, depois: 5 },
  fatias: (b, ctx) => {
    const contadorMat = { prox: 0 };
    const contexto = meio(ctx, b, 'itens');
    const itens = String(b.dados?.itens || '').split('\n').map((l) => l.trim()).filter(Boolean)
      .map((linha) => {
        const { pedacos } = analisar(linha, ctx.contadorNotas, contadorMat);
        return {
          html: html(pedacos, contexto),
          notas: pedacos.filter((p) => p.fn != null).map((p) => ({ n: p.fn, texto: p.nota })),
        };
      });
    // Lista vazia continua com um item vazio, pelo mesmo motivo do parágrafo.
    if (!itens.length) itens.push({ html: '', notas: [] });
    return [fatiaDeItens({
      base: {
        tipo: TIPO_BLOCO.LISTA, id: b.id, nome: 'Lista',
        atributos: `${attr(b, lista)}${editavel(b, 'itens')}${b.dados?.marcada === 'nao' && b.dados?.estiloNumeracao === 'alfabetica' ? ' type="a" data-lista-alfabetica' : ''}`,
        campoNota: 'itens',
        ordenada: b.dados?.marcada === 'nao',
      },
      itens, de: 0, ate: itens.length,
    })];
  },
  toTeX: (b) => {
    const amb = b.dados?.marcada === 'nao' ? 'enumerate' : 'itemize';
    const itens = String(b.dados?.itens || '').split('\n').filter(Boolean)
      .map((i) => `  \\item ${paraLaTeX(i)}`).join('\n');
    const formato = amb === 'enumerate' && b.dados?.estiloNumeracao === 'alfabetica'
      ? '\\renewcommand{\\labelenumi}{\\alph{enumi})}\n' : '';
    return `\\begin{${amb}}\n${formato}${itens}\n\\end{${amb}}`;
  },
  resumo: (b) => `${String(b.dados?.itens || '').split('\n').filter(Boolean).length} item(ns)`,
};
