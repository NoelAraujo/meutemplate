// filepath: web/src/blocks/registry/blocos/exercicio-titulo.ts
import { paraLaTeX, textoSimples } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { pontosDoBloco, textoDePontos } from '../../folha-atividade.mts';

/**
 * TÍTULO DE EXERCÍCIO: "01 / Conte a porção".
 *
 * O exercício continua sendo um GRUPO de blocos comuns; este bloco só dá nome e
 * número a ele. O número vem de `numerarBlocos`, sobre o material VISÍVEL, então
 * mover, duplicar ou ocultar um exercício renumera os outros sozinho.
 */
export const exercicioTitulo: DefinicaoBloco = {
  categoria: 'exercicios',
  label: 'Título de exercício',
  // Nasce com o modelo do exercício (Inserir → Exercícios): não tem botão próprio.
  naPaleta: false,
  fields: [
    { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'pontos', label: 'Pontos', tipo: TIPO_CAMPO.TEXTO, dica: 'Vale na soma da folha. Ex.: 2 ou 0,5.' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.EXERCICIO_TITULO),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 12, depois: 3 },
  // O título não fica sozinho no pé da folha, longe do enunciado.
  precisaDepois: 4,
  fatias: (b, ctx) => {
    // As lacunas numeram de novo em cada exercício.
    if (ctx.contadorLacunas) ctx.contadorLacunas.prox = 1;
    return [{
    tipo: TIPO_BLOCO.EXERCICIO_TITULO, id: b.id, nome: 'Título de exercício',
    html: `<h3 class="exercicio-titulo"${attr(b, exercicioTitulo)}>`
      + `<span class="num">${esc(ctx.numeros?.get(b.id) || '')} /</span>`
      + `<span class="tit"${editavel(b, 'titulo')}>`
      + `${comMarcas({ texto: b.dados?.titulo, ctx, bloco: b, campo: 'titulo' })}</span>`
      + (pontosDoBloco(b.dados) ? `<span class="pts">${esc(textoDePontos(pontosDoBloco(b.dados), true))}</span>` : '')
      + '</h3>',
    notas: [], fatiar: null,
  }];
  },
  toTeX: (b, ctx) => `\\par\\medskip\\noindent\\textbf{${ctx.numeros?.get(b.id) || ''} / ${paraLaTeX(b.dados?.titulo || '')}}${pontosDoBloco(b.dados) ? ` \\hfill\\textit{(${textoDePontos(pontosDoBloco(b.dados), true)})}` : ''}\\par\\nopagebreak`,
  resumo: (b, ctx) => `${ctx.numeros?.get(b.id) || ''} / ${textoSimples(b.dados?.titulo || '')}`,
};
