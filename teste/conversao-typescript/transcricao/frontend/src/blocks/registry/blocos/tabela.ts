// filepath: web/src/blocks/registry/blocos/tabela.js
import { paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { modeloDaTabela, gradeDaTabelaHTML, gradeDaTabelaTeX, textoQuebravelTeX } from '../../tabela.mts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO, CREDITO_PADRAO } from '../../../constants.ts';
import { CAMPO_ETIQUETA, attr, comMarcas, creditoDe, editavel, esc } from '../comum.ts';
import type { Bloco, CtxPaginacao } from '../comum.ts';
import { legendaHTML } from '../desenho.ts';

// --- tabela: legenda abaixo; filetes como no exemplo do .cls) --------------
export const tabela = {
  categoria: 'ilustracao',
  label: 'Tabela',
  fields: [
    { key: 'legenda', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
      dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
    CAMPO_ETIQUETA,
    { key: 'listrada', label: 'Linhas listradas (amarelo claro)', tipo: 'alternancia' },
  ],
  dicaInline: 'Clique numa célula para escrever. A primeira linha é o cabeçalho. Os botões acima inserem ou removem linhas e colunas junto da célula selecionada.',
  defaults: {
    legenda: 'O que a tabela mostra.',
    credito: CREDITO_PADRAO,
    etiqueta: '',
    listrada: false,
    tabela: { linhas: [['Coluna A', 'Coluna B'], ['valor 1', 'valor 2']] },
  },
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 10, depois: 10 },
  fatias: (b: Bloco, ctx: CtxPaginacao) => {
    const rotulo = ctx.numeros.get(b.id) || 'Tabela';
    const { linhas } = modeloDaTabela(b.dados.tabela);
    const colunas = linhas[0].length;
    const grade = gradeDaTabelaHTML(b.dados.tabela,
      (celula) => comMarcas({ texto: celula, ctx, bloco: b, campo: 'tabela' }),
      (i, j) => `${editavel(b, 'tabela')} data-tabela-celula data-tabela-linha="${i}" data-tabela-coluna="${j}"`,
      !!b.dados.listrada);
    const legenda = legendaHTML({ bloco: b, ctx, rotulo: esc(rotulo),
      texto: paragrafos(b.dados.legenda, ctx.literal).map((t) => comMarcas({ texto: t, ctx, bloco: b, campo: 'legenda' })).join(' ') });
    const acoes = '<div class="tabela-acoes" role="group" aria-label="Editar estrutura da tabela">'
      + '<span class="tabela-acoes-grupo">linhas '
      + '<button type="button" data-tabela-act="adicionar-linha" title="Inserir linha abaixo da célula selecionada" aria-label="Inserir linha abaixo">+</button>'
      + '<button type="button" data-tabela-act="remover-linha" title="Remover linha da célula selecionada" aria-label="Remover linha"'
      + (linhas.length > 1 ? '' : ' disabled') + '>✕</button></span>'
      + '<span class="tabela-acoes-grupo">colunas '
      + '<button type="button" data-tabela-act="adicionar-coluna" title="Inserir coluna à direita da célula selecionada" aria-label="Inserir coluna à direita">+</button>'
      + '<button type="button" data-tabela-act="remover-coluna" title="Remover coluna da célula selecionada" aria-label="Remover coluna"'
      + (colunas > 1 ? '' : ' disabled') + '>✕</button></span></div>';
    return [{
      tipo: TIPO_BLOCO.TABELA, id: b.id, nome: 'Tabela',
      html: `<figure class="tabela"${attr(b, tabela)}>${acoes}`
        + grade + `${legenda}</figure>`,
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b: Bloco) => {
    const etiqueta = (b.dados.etiqueta || '').trim();
    const credito = creditoDe(b);
    const { especificacao, corpo } = gradeDaTabelaTeX(b.dados.tabela,
      (celula: string) => paraLaTeX(celula, textoQuebravelTeX), !!b.dados.listrada);
    // `\refstepcounter{table}` + `\label{}` = número dinâmico no PDF, igual
    // ao da folha; rótulo e legenda vêm abaixo do tabular.
    const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
    return `\\par\\refstepcounter{table}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`
      + `\\begin{center}\\small\n\\begin{tabular}{${especificacao}}\n  \\hline\n`
      + `${corpo}\n  \\hline\n\\end{tabular}\\end{center}\n`
      + `{\\justifying\\footnotesize\\color{notegray}\n`
      + ` \\noindent\\textbf{\\textit{\\uline{Tabela \\thetable}}}${complemento}\\par\n`
      + ` \\vspace{2pt}\\leftskip=0.5cm\\relax ${paraLaTeX(b.dados.legenda || '')}\\par}`;
  },
  resumo: (b: Bloco, ctx: CtxPaginacao) => `Tabela ${ctx.numeros.get(b.id) || ''} — ${textoSimples(b.dados.legenda).slice(0, 40)}`,
};
