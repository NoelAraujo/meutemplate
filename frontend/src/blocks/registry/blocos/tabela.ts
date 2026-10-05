// filepath: web/src/blocks/registry/blocos/tabela.ts
import { paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { modeloDaTabela, gradeDaTabelaFatiada, gradeDaTabelaTeX, textoQuebravelTeX } from '../../tabela.mts';
import { fatiaDeLinhasDeTabela } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { CAMPO_ETIQUETA, attr, comMarcas, creditoDe, editavel, esc } from '../comum.ts';
import { legendaHTML } from '../desenho.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- tabela: legenda abaixo; filetes como no exemplo do .cls) --------------
export const tabela: DefinicaoBloco = {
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
  defaults: defaultsDoTipo(TIPO_BLOCO.TABELA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 10, depois: 10 },
  fatias: (b, ctx) => {
    const rotulo = ctx.numeros?.get(b.id) || 'Tabela';
    const { linhas } = modeloDaTabela(b.dados?.tabela);
    const colunas = linhas[0].length;
    const listrada = !!b.dados?.listrada;
    // As células são formatadas UMA vez: a busca binária do corte chama
    // `montar()` a cada tentativa, e `comMarcas()` (inline, citações, equações)
    // não é barato.
    const celulas = linhas.map((linha) => linha.map((celula) =>
      comMarcas({ texto: celula, ctx, bloco: b, campo: 'tabela' })));
    const atributos = (i: number, j: number) =>
      `${editavel(b, 'tabela')} data-tabela-celula data-tabela-linha="${i}" data-tabela-coluna="${j}"`;
    const legenda = legendaHTML({ bloco: b, ctx, rotulo: esc(rotulo),
      texto: paragrafos(b.dados?.legenda, ctx.literal).map((t) => comMarcas({ texto: t, ctx, bloco: b, campo: 'legenda' })).join(' ') });
    const acoes = '<div class="tabela-acoes" role="group" aria-label="Editar estrutura da tabela">'
      + '<span class="tabela-acoes-grupo">linhas '
      + '<button type="button" data-tabela-act="adicionar-linha" title="Inserir linha abaixo da célula selecionada" aria-label="Inserir linha abaixo">+</button>'
      + '<button type="button" data-tabela-act="remover-linha" title="Remover linha da célula selecionada" aria-label="Remover linha"'
      + (linhas.length > 1 ? '' : ' disabled') + '>✕</button></span>'
      + '<span class="tabela-acoes-grupo">colunas '
      + '<button type="button" data-tabela-act="adicionar-coluna" title="Inserir coluna à direita da célula selecionada" aria-label="Inserir coluna à direita">+</button>'
      + '<button type="button" data-tabela-act="remover-coluna" title="Remover coluna da célula selecionada" aria-label="Remover coluna"'
      + (colunas > 1 ? '' : ' disabled') + '>✕</button></span></div>';
    // `de`/`ate` são linhas de DADOS (o cabeçalho não entra na conta): é assim
    // que o corte reparte a tabela. O cabeçalho se repete em toda parte; a
    // legenda e os botões pertencem à tabela INTEIRA, não a um pedaço dela.
    const totalDados = linhas.length - 1;
    const montar = (de: number, ate: number): string => {
      const classes = ['tabela'];
      if (de > 0) classes.push('tabela-continuacao');
      return `<figure class="${classes.join(' ')}"${attr(b, tabela)}>`
        + (de === 0 ? acoes : '')
        + gradeDaTabelaFatiada({ celulas, atributos, listrada, de, ate })
        + (ate >= totalDados ? legenda : '')
        + '</figure>';
    };
    return [fatiaDeLinhasDeTabela({
      base: { tipo: TIPO_BLOCO.TABELA, id: b.id, nome: 'Tabela' },
      de: 0, ate: totalDados, montar,
    })];
  },
  toTeX: (b) => {
    const etiqueta = String(b.dados?.etiqueta || '').trim();
    const credito = creditoDe(b);
    const { especificacao, cabecalho, dados } = gradeDaTabelaTeX(b.dados?.tabela,
      (celula) => paraLaTeX(celula, textoQuebravelTeX), !!b.dados?.listrada);
    // `\refstepcounter{table}` + `\label{}` = número dinâmico no PDF, igual
    // ao da folha; rótulo e legenda vêm abaixo do tabular.
    //
    // `supertabular` (e não `tabular`): a tabela PARTE entre páginas repetindo o
    // cabeçalho (`\tablehead`), como as fatias da folha. O `longtable` não serve
    // — ele exige uma coluna só, e o corpo do .cls vive num `paracol` de duas
    // ("longtable not in 1-column mode"). A primeira linha sai na mão, ANTES do
    // `\tablehead`: é a que se vê na página em que a tabela começa, e o
    // `\tablehead` só desenha nas continuações.
    const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
    return `\\par\\refstepcounter{table}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`
      + `\\begin{center}\\small\n\\begin{supertabular}{${especificacao}}\n  \\hline\n`
      + `${cabecalho}\n  \\hline\n`
      + `  \\tablehead{\\hline\n${cabecalho}\n  \\hline}\n`
      + `  \\tabletail{\\hline}\n`
      + `${dados}\n  \\hline\n\\end{supertabular}\\end{center}\n`
      + `{\\justifying\\footnotesize\\color{notegray}\n`
      + ` \\noindent\\textbf{\\textit{\\uline{Tabela \\thetable}}}${complemento}\\par\n`
      + ` \\vspace{2pt}\\leftskip=0.5cm\\relax ${paraLaTeX(b.dados?.legenda || '')}\\par}`;
  },
  resumo: (b, ctx) => `Tabela ${ctx.numeros?.get(b.id) || ''} — ${String(textoSimples(b.dados?.legenda)).slice(0, 40)}`,
};
