// filepath: web/src/blocks/registry/blocos/tabela.ts
import { escaparLaTeX, paragrafos, textoSimples, paraLaTeX } from '../../../inline.ts';
import { modeloDaTabela, gradeDaTabelaFatiada, gradeDaTabelaTeX, indicacaoDaParte, textoQuebravelTeX } from '../../tabela.mts';
import { fatiaDeLinhasDeTabela } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { CAMPO_ETIQUETA, attr, attrEtiqueta, comMarcas, creditoDe, editavel, esc, normalizarEtiquetaLatex } from '../comum.ts';
import {
  legendaHTML, identificacaoTabelaUnifespHTML, fonteTabelaUnifespHTML,
  identificacaoIlustracaoUnipHTML, fonteIlustracaoUnipHTML,
} from '../desenho.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { fonteTeX, identificacaoTeX, perfilAbnt } from '../legenda-tex.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { gabaritoImpresso, type Material } from '../../../material.mts';

// --- tabela: legenda abaixo; filetes como no exemplo do .cls) --------------
export const tabela: DefinicaoBloco = {
  categoria: 'ilustracao',
  label: 'Tabela',
  fields: [
    { key: 'tipoTabela', label: 'Tipo', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['tabela', 'Tabela'], ['quadro', 'Quadro']] },
    { key: 'cabecalho', label: 'Primeira linha como cabeçalho', tipo: 'alternancia' },
    { key: 'legenda', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'nota', label: 'Nota geral', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
      dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
    CAMPO_ETIQUETA,
    { key: 'listrada', label: 'Linhas listradas (amarelo claro)', tipo: 'alternancia' },
  ],
  dicaInline: 'Clique numa célula para escrever. A primeira linha pode ser usada como cabeçalho. Os botões acima inserem ou removem linhas e colunas junto da célula selecionada.',
  defaults: defaultsDoTipo(TIPO_BLOCO.TABELA),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 10, depois: 10 },
  fatias: (b, ctx) => {
    const quadro = b.dados?.tipoTabela === 'quadro';
    const nome = quadro ? 'Quadro' : 'Tabela';
    const temCabecalho = b.dados?.cabecalho !== false;
    const rotulo = ctx.numeros?.get(b.id) || nome;
    const { linhas } = modeloDaTabela(b.dados?.tabela);
    const colunas = linhas[0].length;
    const listrada = !!b.dados?.listrada;
    // As células são formatadas UMA vez: a busca binária do corte chama
    // `montar()` a cada tentativa, e `comMarcas()` (inline, citações, equações)
    // não é barato.
    const celulas = linhas.map((linha) => linha.map((celula) =>
      comMarcas({ texto: celula, ctx, bloco: b, campo: 'tabela' })));
    // A célula com lacuna (`{{resposta}}`) ganha marca própria: o CSS garante
    // altura mínima de 1.5em para o traço e o número não encostarem no filete.
    const celulasComLacuna = celulas.map((linha) => linha.map((celula) => /class="lacuna[ "]/u.test(celula)));
    const atributos = (i: number, j: number) =>
      `${editavel(b, 'tabela')} data-tabela-celula data-tabela-linha="${i}" data-tabela-coluna="${j}"`
      + (celulasComLacuna[i]?.[j] ? ' data-tabela-lacuna="sim"' : '');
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
    // `de`/`ate` são linhas de DADOS (se ativo, o cabeçalho não entra na conta): é assim
    // que o corte reparte a tabela. O cabeçalho se repete em toda parte; a
    // legenda e os botões pertencem à tabela INTEIRA, não a um pedaço dela.
    const totalDados = linhas.length - (temCabecalho ? 1 : 0);
    // IDENTIFICAÇÃO ACIMA, FONTE ABAIXO — nos quatro perfis, com as classes que
    // cada CSS já estilizava:
    //   tg-ita        o mockup medido (`sections/08-textuais.html`) traz o
    //                 `<caption>` acima e um `<span class="legenda">` com
    //                 "Fonte:" DEPOIS da tabela; o IBGE 1993 §4.10 põe a fonte
    //                 no rodapé, e a NBR 14724:2024 §5.9 manda seguir o IBGE;
    //   tcc-unip      `.legenda-unip-identificacao` acima e `.legenda-unip-fonte`
    //                 abaixo (as classes que a figura já usava);
    //   tese-ita      `.legenda-ita-tabela` acima (medido no `tese.pdf` p.19) e
    //                 a fonte abaixo, que é o "imediatamente após" do §5.8;
    //   tese-unifesp  `.unifesp-identificacao-tabela` acima e `.unifesp-fonte`
    //                 abaixo (medido no `.docx` p.30).
    const perfil = ctx.documento?.estilo?.id;
    // As regras do IBGE valem para os perfis ACADÊMICOS. No Artbook a legenda
    // pertence à tabela INTEIRA (sai uma vez, no fim) — comportamento antigo,
    // que o teste da tabela comprida prende.
    const academico = ['tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp', 'nuwell-report'].includes(String(perfil));
    const unifesp = perfil === 'tese-unifesp';
    const itaPos = perfil === 'tese-ita';
    const unip = perfil === 'tcc-unip';
    const textoDaTabela = paragrafos(b.dados?.legenda, ctx.literal)
      .map((t) => comMarcas({ texto: t, ctx, bloco: b, campo: 'legenda' })).join(' ');
    const identificacao = !academico
      ? ''
      : unifesp
      ? identificacaoTabelaUnifespHTML({ bloco: b, rotulo: esc(rotulo), texto: textoDaTabela })
      : unip
        ? identificacaoIlustracaoUnipHTML({ bloco: b, ctx, rotulo: esc(rotulo), texto: textoDaTabela })
        : legendaHTML({
          bloco: b, ctx, rotulo: esc(rotulo), texto: textoDaTabela, incluirCredito: false,
          classeExtra: itaPos ? 'legenda-ita-tabela' : '',
        });
    // A fonte: o crédito sozinho, com o rótulo "Fonte:" onde o modelo o traz.
    // A NOTA GERAL (IBGE 1993 §4.8.2): explica os sinais convencionais das
    // células, e vem DEPOIS da fonte — a ordem do rodapé é Fonte → Nota geral →
    // notas específicas (§4.10 a §4.12). Sem rótulo inventado: o autor escreve
    // "Nota: ..." se quiser, e o campo é editável.
    const notaGeral = String(b.dados?.nota ?? '').trim()
      ? '<div class="tabela-nota-geral"'
        + `${editavel(b, 'nota')}>${paragrafos(b.dados?.nota, ctx.literal)
          .map((t) => comMarcas({ texto: t, ctx, bloco: b, campo: 'nota' })).join(' ')}</div>`
      : '';
    const fonte = !academico
      ? ''
      : unifesp
      ? fonteTabelaUnifespHTML({ bloco: b, ctx })
      : unip
        ? fonteIlustracaoUnipHTML({ bloco: b, ctx })
        : creditoDe(b)
          ? '<figcaption class="legenda legenda-ita-fonte">'
            + `<span class="rotulo-fonte">Fonte:</span> <span class="credito"${editavel(b, 'credito')}>`
            + `${comMarcas({ texto: creditoDe(b), ctx, bloco: b, campo: 'credito' })}</span></figcaption>`
          : '';
    const montar = (de: number, ate: number): string => {
      const classes = quadro ? ['tabela', 'quadro'] : ['tabela'];
      if (de > 0) classes.push('tabela-continuacao');
      // `tabela-ultima` é o gancho do traço de fechamento: o IBGE 1993 §8.3 d)
      // manda o traço do rodapé aparecer SÓ na página que tem a última linha.
      if (ate >= totalDados) classes.push('tabela-ultima');
      // §8.3 b): cada parte leva a sua indicação — `(continua)` na primeira,
      // `(continuação)` nas do meio e `(conclusão)` na última.
      const indicacao = indicacaoDaParte(de, ate, totalDados);
      const grade = gradeDaTabelaFatiada({
        celulas, atributos, listrada, temCabecalho, quadro, de, ate, classesExtras: unifesp ? 'unifesp-tabela' : (perfil === 'tg-ita' ? 'ita-tabela' : ''),
        larguraPorConteudo: perfil === 'tg-ita',
      });
      return `<figure class="${classes.join(' ')}"${attr(b, tabela)}${attrEtiqueta(b)}>`
        + (de === 0 ? acoes : '')
        // §8.3 a): cada página repete "o conteúdo do topo e o cabeçalho".
        + identificacao
        + grade
        + (indicacao ? `<div class="tabela-indicacao">${indicacao}</div>` : '')
        // §8.3 e): o rodapé (fonte/notas) só na página de conclusão. No Artbook
        // é a legenda inteira que sai uma vez, aí. A ordem é a do IBGE §4.10:
        // fonte e, depois dela, a nota geral.
        + (ate >= totalDados ? (academico ? fonte + notaGeral : legenda + notaGeral) : '')
        + '</figure>';
    };
    return [fatiaDeLinhasDeTabela({
      base: { tipo: TIPO_BLOCO.TABELA, id: b.id, nome },
      de: 0, ate: totalDados, montar,
    })];
  },
  toTeX: (b, ctx = {}) => {
    const quadro = b.dados?.tipoTabela === 'quadro';
    const nome = quadro ? 'Quadro' : 'Tabela';
    const temCabecalho = b.dados?.cabecalho !== false;
    const contador = quadro ? 'mtQuadro' : 'table';
    const etiqueta = normalizarEtiquetaLatex(b.dados?.etiqueta);
    const credito = creditoDe(b);
    const abnt = perfilAbnt(ctx.perfil);
    // A célula com lacuna segue o gabarito do material: professor mostra a
    // resposta; aluno mantém só o traço/caixinhas em branco.
    const material = (ctx as { material?: Material } | undefined)?.material;
    const gabarito = typeof ctx.gabarito === 'boolean'
      ? ctx.gabarito : material ? gabaritoImpresso(material) : true;
    const { especificacao, cabecalho, dados } = gradeDaTabelaTeX(b.dados?.tabela,
      (celula) => paraLaTeX(celula, textoQuebravelTeX, { gabarito }), !!b.dados?.listrada, temCabecalho, quadro, abnt);
    const opcoesLaTeX = { gabarito };
    // `\refstepcounter{table}` + `\label{}` = número dinâmico no PDF, igual
    // ao da folha.
    //
    // `supertabular` (e não `tabular`): a tabela PARTE entre páginas repetindo o
    // cabeçalho, como as fatias da folha. O `longtable` não serve — ele exige
    // uma coluna só, e o corpo do artbook.cls vive num `paracol` de duas.
    //
    // ARMADILHA: `\tablehead`/`\tabletail` valem para a PRÓXIMA `supertabular`
    // e são GLOBAIS. Emitidos dentro do ambiente (como antes), a primeira tabela
    // saía sem eles e a SEGUINTE herdava o cabeçalho desta — "Extra alignment
    // tab" quando as colunas diferiam. Por isso os quatro vão antes, sempre.
    const topo = temCabecalho ? `\\hline\n${cabecalho}\n  \\hline` : '\\hline';
    const grade = `\\tablefirsthead{${topo}}\n\\tablehead{${topo}}\n`
      + '\\tabletail{\\hline}\n\\tablelasttail{\\hline}\n'
      + `\\begin{supertabular}{${especificacao}}\n${dados}\n\\end{supertabular}`;
    // O mapa do documento já resolve reinícios por capítulo e prefixos escritos
    // pelo autor. O contador interno continua monotônico para âncoras únicas;
    // a representação usada na legenda e no label acompanha a folha.
    const numeroQuadro = quadro ? String(ctx.numeros?.get(b.id) ?? '').replace(/^Quadro\s+/, '').trim() : '';
    const representacaoQuadro = numeroQuadro
      ? `\\renewcommand{\\themtQuadro}{${paraLaTeX(numeroQuadro)}}\n` : '';
    const abertura = `${quadro ? '\\ifcsname c@mtQuadro\\endcsname\\else\\newcounter{mtQuadro}\\fi\n' : ''}${representacaoQuadro}\\par\\refstepcounter{${contador}}${etiqueta ? `\\label{${etiqueta}}` : ''}\n`;
    const legenda = paraLaTeX(b.dados?.legenda || '', escaparLaTeX, opcoesLaTeX);
    const nota = String(b.dados?.nota ?? '').trim() ? `\\mtoFonte{${paraLaTeX(b.dados?.nota, escaparLaTeX, opcoesLaTeX)}}` : '';
    if (abnt) {
      // Perfis ABNT: identificação ACIMA, fonte e nota geral abaixo (IBGE 1993
      // §4.10 + NBR 14724 §5.9) — a ordem que a folha desenha.
      return abertura
        + identificacaoTeX({ perfil: ctx.perfil, bloco: b, tipo: 'tabela', rotulo: `${nome}~\\the${contador}`, titulo: legenda, contador, gabarito })
        + `\n\\begin{center}\\small\n${grade}\\end{center}\n`
        + [fonteTeX(ctx.perfil, b, 'tabela', gabarito), nota].filter(Boolean).join('\n');
    }
    const complemento = credito ? ` -- ${paraLaTeX(credito, escaparLaTeX, opcoesLaTeX)}` : '';
    // Fora dos ABNT (USP, FAPESP) a legenda é a do artbook, mas a tabela ainda
    // entra na lista de tabelas — a USP a imprime, e saía vazia.
    const entradaNaLista = ctx.perfil && ctx.perfil !== 'artbook'
      ? `\\addcontentsline{lot}{table}{\\protect\\numberline{\\the${contador}}{\\ignorespaces ${legenda}}}%\n` : '';
    return abertura + entradaNaLista
      + `\\begin{center}\\small\n${grade}\\end{center}\n`
      + `{\\justifying\\footnotesize\\color{notegray}\n`
      + ` \\noindent\\textbf{\\textit{\\uline{${nome} \\the${contador}}}}${complemento}\\par\n`
      + ` \\vspace{2pt}\\leftskip=0.5cm\\relax ${legenda}\\par}`;
  },
  resumo: (b, ctx) => `${ctx.numeros?.get(b.id) || (b.dados?.tipoTabela === 'quadro' ? 'Quadro' : 'Tabela')} — ${String(textoSimples(b.dados?.legenda)).slice(0, 40)}`,
};
