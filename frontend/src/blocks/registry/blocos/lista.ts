// filepath: web/src/blocks/registry/blocos/lista.ts
import { analisar, escaparLaTeX, html, paraLaTeX } from '../../../inline.ts';
import { fatiaDeItens } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, meio } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { ajustarNiveis, lerItens, numerarItens, tipoDoNumero } from '../../lista-niveis.mts';
import { gabaritoImpresso, type Material } from '../../../material.mts';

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
    const linhas = ajustarNiveis(lerItens(b.dados?.itens || ''));
    // Sem subitens, a lista sai exatamente como sempre saiu.
    const comNiveis = linhas.some((linha) => linha.nivel > 0);
    const numeros = numerarItens(linhas.map((linha) => linha.nivel));
    const ordenada = b.dados?.marcada === 'nao';
    const alfabetica = b.dados?.estiloNumeracao === 'alfabetica';
    const itens = linhas.map(({ nivel, texto }, i) => {
      const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat, ctx.contadorLacunas);
      const numero = comNiveis && ordenada
        ? ` value="${numeros[i]}" type="${tipoDoNumero(nivel, alfabetica)}"` : '';
      return {
        html: html(pedacos, contexto) || '<br>',
        atributos: `${nivel ? ` data-nivel="${nivel}"` : ''}${numero}`,
        notas: pedacos.filter((p) => p.fn != null).map((p) => ({ n: p.fn, texto: p.nota, html: html(analisar(p.nota).pedacos, contexto) })),
      };
    });
    // Lista vazia continua com um item vazio, pelo mesmo motivo do parágrafo.
    if (!itens.length) itens.push({ html: '', atributos: '', notas: [] });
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
  toTeX: (b, ctx = {}) => {
    const material = (ctx as { material?: Material } | undefined)?.material;
    const gabarito = typeof ctx.gabarito === 'boolean' ? ctx.gabarito
      : material ? gabaritoImpresso(material) : true;
    const amb = b.dados?.marcada === 'nao' ? 'enumerate' : 'itemize';
    const linhas = ajustarNiveis(lerItens(b.dados?.itens || '').filter((linha) => linha.texto.trim()));
    let corpo = '';
    let aberto = 0;
    for (const { nivel, texto } of linhas) {
      while (aberto < nivel) { aberto += 1; corpo += `${'  '.repeat(aberto)}\\begin{${amb}}\n`; }
      while (aberto > nivel) { corpo += `${'  '.repeat(aberto)}\\end{${amb}}\n`; aberto -= 1; }
      corpo += `${'  '.repeat(nivel + 1)}\\item ${paraLaTeX(texto, escaparLaTeX, { gabarito })}\n`;
    }
    while (aberto > 0) { corpo += `${'  '.repeat(aberto)}\\end{${amb}}\n`; aberto -= 1; }
    const formato = amb === 'enumerate' && b.dados?.estiloNumeracao === 'alfabetica'
      ? '\\renewcommand{\\labelenumi}{\\alph{enumi})}\n' : '';
    return `\\begin{${amb}}\n${formato}${corpo}\\end{${amb}}`;
  },
  resumo: (b) => `${lerItens(b.dados?.itens || '').filter((linha) => linha.texto.trim()).length} item(ns)`,
};
