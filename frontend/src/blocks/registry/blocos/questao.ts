// filepath: web/src/blocks/registry/blocos/questao.ts
import { paraLaTeX } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, comMarcas, editavel, esc } from '../comum.ts';
import type { BlocoComum, ContextoBloco, DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { gabaritoImpresso, materialDoDocumento, type Material } from '../../../material.mts';
import { pontosDoBloco, textoDePontos } from '../../folha-atividade.mts';
import {
  FORMAS_QUESTAO, formaDaQuestao, montarQuestao, textoDoGabaritoDaQuestao, type QuestaoMontada,
} from '../../questao.mts';

/**
 * QUESTÃO — múltipla escolha, V/F, ligar colunas, banco de palavras e ordenar
 * passos. A ordem exibida e o gabarito vêm de `questao.mts` (puro); aqui só se
 * desenha. As alternativas se editam no inspetor (uma por linha) e o enunciado,
 * na própria folha. A resposta fica marcada só na versão do professor.
 */

/** A versão e a folha dona chegam pelo paginador (`folhaId`, `folhaVersao`). */
function opcoesDaQuestao(b: BlocoComum, ctx: Record<string, unknown> | undefined) {
  return { id: b.id, folhaId: ctx?.folhaId, versao: ctx?.folhaVersao };
}

function itemHtml(texto: string, b: BlocoComum, ctx: ContextoBloco): string {
  return comMarcas({ texto, ctx, bloco: b, campo: 'itens' });
}

function listaHtml(q: QuestaoMontada, b: BlocoComum, ctx: ContextoBloco, mostrarGabarito: boolean): string {
  const linha = (item: QuestaoMontada['itens'][number], marcaCaixa: string, marcaTexto: string): string =>
    `<li class="questao-item"${mostrarGabarito && item.correto ? ' data-correto="sim"' : ''}>`
    + `<span class="questao-caixa" aria-hidden="true">${marcaCaixa}</span>`
    + (marcaTexto ? `<span class="questao-marca">${esc(marcaTexto)}</span>` : '')
    + `<span class="questao-texto">${itemHtml(item.texto, b, ctx)}</span></li>`;
  const caixa = (item: QuestaoMontada['itens'][number]): string => (mostrarGabarito && item.correto ? '×' : '');
  if (q.forma === 'multipla') {
    return `<ol class="questao-itens">${q.itens.map((i) => linha(i, caixa(i), `${i.marca})`)).join('')}</ol>`;
  }
  if (q.forma === 'vf') {
    return `<ol class="questao-itens">${q.itens.map((i) => linha(i, mostrarGabarito ? (i.correto ? 'V' : 'F') : '', '')).join('')}</ol>`;
  }
  if (q.forma === 'ordenar') {
    return `<ol class="questao-itens">${q.itens.map((i) => linha(i, '', '')).join('')}</ol>`;
  }
  if (q.forma === 'ligar') {
    const esquerda = q.itens.map((i) => `<li class="questao-par"><span class="questao-marca">${esc(i.marca)}.</span>`
      + `<span class="questao-texto">${itemHtml(i.texto, b, ctx)}</span><span class="questao-ponto" aria-hidden="true"></span></li>`).join('');
    const direita = q.direita.map((i) => `<li class="questao-par"><span class="questao-ponto" aria-hidden="true"></span>`
      + `<span class="questao-marca">${esc(i.marca)})</span><span class="questao-texto">${itemHtml(i.texto, b, ctx)}</span></li>`).join('');
    return `<div class="questao-colunas"><ul class="questao-coluna">${esquerda}</ul><ul class="questao-coluna">${direita}</ul></div>`;
  }
  // banco de palavras
  return `<ul class="questao-banco" aria-label="Banco de palavras">${q.itens.map((i) => `<li>${itemHtml(i.texto, b, ctx)}</li>`).join('')}</ul>`;
}

export const questao: DefinicaoBloco = {
  categoria: 'exercicios',
  label: 'Questão',
  fields: [
    { key: 'forma', label: 'Tipo de questão', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: FORMAS_QUESTAO.map((f) => [f.id, f.rotulo]) },
    { key: 'enunciado', label: 'Enunciado', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'itens', label: 'Itens (um por linha)', tipo: TIPO_CAMPO.AREA,
      dica: 'Múltipla: alternativas. V/F: afirmações. Ligar: “esquerda = direita”. Banco: palavras. Ordenar: passos na ordem certa.' },
    { key: 'resposta', label: 'Gabarito (letra ou V F)', tipo: TIPO_CAMPO.TEXTO,
      dica: 'Múltipla: B ou B, D. V/F: V F V. Aparece só na versão do professor.' },
    { key: 'pontos', label: 'Pontos', tipo: TIPO_CAMPO.TEXTO, dica: 'Vale na soma da folha. Ex.: 1 ou 0,5.' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.QUESTAO),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 6, depois: 6 },
  fatias: (b, ctx) => {
    const forma = formaDaQuestao(b.dados?.forma);
    const q = montarQuestao(b.dados, opcoesDaQuestao(b, ctx));
    const material = materialDoDocumento(ctx?.documento?.metadadosAcademicos);
    const mostrarGabarito = gabaritoImpresso(material);
    const pontos = pontosDoBloco(b.dados);
    const textoGabarito = mostrarGabarito ? textoDoGabaritoDaQuestao(q) : '';
    const html = `<div class="questao" data-forma="${forma}"${attr(b, questao)}>`
      + '<div class="questao-cabeca">'
      + `<div class="questao-enunciado"${editavel(b, 'enunciado')} data-placeholder="Enunciado da questão">`
      + `${comMarcas({ texto: b.dados?.enunciado ?? '', ctx, bloco: b, campo: 'enunciado' })}</div>`
      + (pontos ? `<span class="questao-pontos">${esc(textoDePontos(pontos, true))}</span>` : '')
      + '</div>'
      + listaHtml(q, b, ctx, mostrarGabarito)
      + (textoGabarito ? `<div class="questao-gabarito">${esc(textoGabarito)}</div>` : '')
      + '</div>';
    return [{ tipo: TIPO_BLOCO.QUESTAO, id: b.id, nome: 'Questão', campoNota: 'enunciado', html, notas: [], fatiar: null }];
  },
  toTeX: (b, ctx) => {
    const material = (ctx as { material?: Material } | undefined)?.material;
    const q = montarQuestao(b.dados, opcoesDaQuestao(b, ctx as Record<string, unknown>));
    const mostrar = material ? gabaritoImpresso(material) : true;
    const enunciado = paraLaTeX(String(b.dados?.enunciado ?? '').trim());
    const pontos = pontosDoBloco(b.dados);
    const cabeca = `\\par\\medskip\\noindent ${enunciado}${pontos ? ` \\hfill\\textit{(${textoDePontos(pontos, true)})}` : ''}\\par\\nopagebreak`;
    const tx = (texto: string) => paraLaTeX(texto);
    let corpo = '';
    if (q.forma === 'multipla') {
      corpo = q.itens.map((i) => `\\noindent\\hspace{1em}(\\,${mostrar && i.correto ? '$\\times$' : '\\hspace{.6em}'}\\,) ${i.marca})~${tx(i.texto)}\\par`).join('\n');
    } else if (q.forma === 'vf') {
      corpo = q.itens.map((i) => `\\noindent\\hspace{1em}(\\,${mostrar ? (i.correto ? 'V' : 'F') : '\\hspace{.6em}'}\\,)~${tx(i.texto)}\\par`).join('\n');
    } else if (q.forma === 'ordenar') {
      corpo = q.itens.map((i) => `\\noindent\\hspace{1em}(\\,\\hspace{.6em}\\,)~${tx(i.texto)}\\par`).join('\n');
    } else if (q.forma === 'ligar') {
      const linhas = Math.max(q.itens.length, q.direita.length);
      const linha = (n: number) => `${q.itens[n] ? `${q.itens[n].marca}.~${tx(q.itens[n].texto)}` : ''} & \\hfill$\\bullet$\\quad$\\bullet$ & ${q.direita[n] ? `${q.direita[n].marca})~${tx(q.direita[n].texto)}` : ''}`;
      corpo = '\\noindent\\begin{tabular}{@{}p{.40\\linewidth}p{.14\\linewidth}p{.40\\linewidth}@{}}\n'
        + Array.from({ length: linhas }, (_, n) => `${linha(n)} \\\\[3mm]`).join('\n') + '\n\\end{tabular}\\par';
    } else {
      corpo = `\\noindent\\fbox{\\parbox{.94\\linewidth}{\\small\\textbf{Banco de palavras:}\\quad ${q.itens.map((i) => tx(i.texto)).join(' \\quad ')}}}\\par`;
    }
    const textoGabarito = textoDoGabaritoDaQuestao(q);
    const gabarito = !textoGabarito ? ''
      : mostrar ? `\n\\noindent\\textit{${paraLaTeX(textoGabarito)}}\\par`
        : `\n% Gabarito, fora desta versão: ${textoGabarito}`;
    return `${cabeca}\n${corpo}${gabarito}`;
  },
  resumo: (b) => String(b.dados?.enunciado || 'Questão').trim() || 'Questão',
};
