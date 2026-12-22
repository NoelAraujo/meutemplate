// ============================================================================
// PÁGINAS PRÉ-TEXTUAIS DA USP — IFSC (Instituto de Física de São Carlos)
//
// Fonte: **Pacote USPSC 3.2** da Biblioteca da Prefeitura do Campus USP de São
// Carlos (classe `USPSC.cls`, derivada da `abntex2` v1.9.5). Os modelos são
// `USPSC-modelo-IFSCp.tex` (português) e `USPSC-modelo-IFSCe.tex` (inglês), e os
// campos de cada folha estão em `USPSC-pre-textual-IFSC.tex` — que traz as DUAS
// línguas de cada texto como linhas comentadas. É por isso que a USP entra no
// editor como DOIS templates, e não como um com um seletor de idioma.
//
// ORDEM (a do modelo; conferida no exemplo oficial compilado
// `ifsc-pdf/USPSC-modelo-IFSCp-MFTEp.pdf`, página a página):
//   capa · folha de rosto · ficha catalográfica (no VERSO da folha de rosto) ·
//   errata · folha de aprovação · dedicatória · agradecimentos · epígrafe ·
//   resumo · abstract · listas (figuras, tabelas, abreviaturas e siglas,
//   símbolos) · sumário.
// No modelo em INGLÊS o abstract vem ANTES do resumo — é a única diferença de
// ORDEM entre os dois, e o próprio modelo avisa ("Se o idioma do texto for em
// inglês, o abstract deve preceder o resumo").
//
// FÓLIO — MEDIDO no exemplo oficial: nenhuma folha pré-textual imprime número
// (elas usam `\thispagestyle{empty}`) e o primeiro número aparece no corpo, no
// alto à direita (p.31 do PDF, fólio "29"). A CAPA é a única que não CONTA:
// contando da folha de rosto até a p.31 e comparando com o fólio "29", só as
// duas primeiras folhas (capa e o verso dela) ficam fora da conta.
//
// O que a medição confirmou no FÓLIO do corpo: o modelo imprime "29" na p.31, e
// essa conta só fecha com as folhas em BRANCO fora (capa e versos não contam). O
// `numerarFolios` passou a respeitar `contaFolha: false` na folha em branco de
// paridade, então o primeiro fólio do corpo bate com o modelo.
//
// O QUE AINDA NÃO ESTÁ AQUI (declarado, para não parecer esquecimento):
//   - a LISTA DE QUADROS: o editor não tem um tipo de bloco "quadro" (o guia da
//     UNIP trata quadro como tipo de ilustração), então não há o que listar.
// ============================================================================

import { entradasListasIta, listaOpcionalAtiva, normalizarAutores } from './pretextuais-ita.mts';
import { listaDeSiglasViva, listaDeSimbolosViva } from '../analise/siglas-revisao.mts';
import { htmlMatematica } from '../matematica.ts';
import type { BlocoIta, PaginaIta } from './pretextuais-ita.mts';
import { atributosDaParte, classeDaParte, dividirTextoIta } from './texto-em-folhas-ita.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';
import type { RenderizarEntrada } from './entrada-de-lista.mts';
import { autoresEditaveis as autoresEditaveisComum, editavel as editavelComum, esc, htmlCodigoLista, itemSumario as itemSumarioComum, texto } from './pretextuais-comum.mts';

export interface OpcoesPretextuaisUspIfsc {
  id?: string;
  blocks?: BlocoIta[];
  dados?: Record<string, unknown>;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
  /** Legenda → HTML nas listas, com as citações e remissões do documento. */
  renderizar?: RenderizarEntrada;
  /** O template em inglês: rótulos, título e a ORDEM do resumo/abstract. */
  ingles?: boolean;
}

interface OpcoesEditavel {
  /** Campo de uma linha só (nome, ano, cidade): não aceita quebra. */
  unica?: boolean;
  tag?: string;
  /** Atributos do campo partido em folhas (`atributosDaParte`). */
  atributos?: string;
}

/** Campos de texto corrido que aceitam `*itálico*`. */
const CAMPOS_COM_ITALICO = new Set(['resumo', 'abstract', 'agradecimentos', 'dedicatoria']);

/**
 * Um campo editável NA PRÓPRIA FOLHA — o mesmo contrato dos outros perfis: o
 * `editar.ts` lê `data-id`/`data-campo` do `[data-pretextual-direct]` e grava no
 * bloco. Sem isto o bloco da USP nascia com os campos preenchidos e NENHUM jeito
 * de editá-los: o inspetor só oferece o campo genérico "estrutura", e a dica
 * dizia "edite diretamente nas folhas" sem haver folha editável.
 */
function editavel(
  id: unknown, campo: string, valor: unknown, placeholder = '', { unica = false, tag = 'span', atributos = '' }: OpcoesEditavel = {},
): string {
  return editavelComum(id, campo, valor, placeholder, {
    unica, tag, atributos, aceitaItalico: true, camposComItalico: CAMPOS_COM_ITALICO,
  });
}

/**
 * Autores editáveis, um `<div>` por autor — quem for usar isto NÃO pode
 * embrulhar em `<p>`: o navegador fecha o parágrafo antes do `<div>` e a folha
 * inteira desce (o mesmo cuidado do `pretextuais-tese-unifesp.mts`).
 */
function autoresEditaveis(id: unknown, autores: string[], { controles = false }: { controles?: boolean } = {}): string {
  return autoresEditaveisComum(id, autores, { controles });
}

/**
 * Uma folha pré-textual. `semFolio` nasce LIGADO: no modelo da USP nenhuma
 * folha pré-textual imprime número (medido no exemplo oficial).
 */
function pagina(
  id: string, html: string, classes: string,
  opcoes: { semFolio?: boolean; contaFolha?: boolean; paridadeAlvo?: string } = {},
): PaginaIta {
  return {
    id,
    html,
    paginaEspecial: {
      id, html, classes,
      semFolio: opcoes.semFolio !== false,
      contaFolha: opcoes.contaFolha !== false,
      ...(opcoes.paridadeAlvo ? { paridadeAlvo: opcoes.paridadeAlvo } : {}),
    },
  };
}

/** Os rótulos que mudam de língua. */
export const ROTULOS = {
  pt: {
    errata: 'ERRATA', aprovacao: 'FOLHA DE APROVAÇÃO', dedicatoria: 'DEDICATÓRIA',
    agradecimentos: 'AGRADECIMENTOS', epigrafe: 'EPÍGRAFE', resumo: 'RESUMO',
    abstract: 'ABSTRACT', figuras: 'LISTA DE FIGURAS', tabelas: 'LISTA DE TABELAS',
    siglas: 'LISTA DE ABREVIATURAS E SIGLAS', simbolos: 'LISTA DE SÍMBOLOS',
    sumario: 'SUMÁRIO', palavrasChave: 'Palavras-chave',
    // O preâmbulo é o texto da folha de rosto; sem o campo `preambulo` ele é
    // composto com o tipo do trabalho e a titulação, como o modelo faz por
    // código de programa (`\preambulo` do `USPSC-pre-textual-IFSC.tex`).
    preambulo: (tipo: string, titulo: string) =>
      `${tipo} apresentada ao Programa de Pós-Graduação em Física do Instituto de Física de São Carlos `
      + `da Universidade de São Paulo, para obtenção do título de ${titulo}.`,
    area: 'Área de concentração', opcao: 'Opção', areaPadrao: 'Física Aplicada',
    orientador: 'Orientador', orientadora: 'Orientadora',
    coorientador: 'Coorientador', coorientadora: 'Coorientadora',
    nota: 'Versão original', autor: 'Nome do Autor', tituloPadrao: 'Título do trabalho',
    fichaAssuntos: '1. Física. 2. Física Aplicada. 3. Teses. I. Título.',
    // Os textos fixos da ficha, do `\notaautorizacao` e do `\notabib` do modelo.
    autorizacao: 'AUTORIZO A REPRODUÇÃO E DIVULGAÇÃO TOTAL OU PARCIAL DESTE TRABALHO, POR QUALQUER MEIO '
      + 'CONVENCIONAL OU ELETRÔNICO, PARA FINS DE ESTUDO E PESQUISA, DESDE QUE CITADA A FONTE.',
    biblioteca: 'Ficha catalográfica revisada pelo Serviço de Biblioteca e Informação Prof. Bernhard Gross, '
      + 'com os dados fornecidos pelo(a) autor(a)',
    banca: 'Banca examinadora',
  },
  en: {
    errata: 'ERRATA', aprovacao: 'APPROVAL SHEET', dedicatoria: 'DEDICATION',
    agradecimentos: 'ACKNOWLEDGEMENTS', epigrafe: 'EPIGRAPH', resumo: 'RESUMO',
    abstract: 'ABSTRACT', figuras: 'LIST OF FIGURES', tabelas: 'LIST OF TABLES',
    siglas: 'LIST OF ABBREVIATIONS AND ACRONYMS', simbolos: 'LIST OF SYMBOLS',
    sumario: 'CONTENTS', palavrasChave: 'Keywords',
    preambulo: (tipo: string, titulo: string) =>
      `${tipo} presented to the Graduate Program in Physics at the Instituto de Física de São Carlos `
      + `da Universidade de São Paulo, to obtain the degree of ${titulo}.`,
    area: 'Concentration area', opcao: 'Option', areaPadrao: 'Applied Physics',
    orientador: 'Advisor', orientadora: 'Advisor',
    coorientador: 'Co-advisor', coorientadora: 'Co-advisor',
    nota: 'Original version', autor: 'Author name', tituloPadrao: 'Title of the work',
    fichaAssuntos: '1. Physics. 2. Applied physics. 3. Theses. I. Title.',
    autorizacao: 'I AUTHORIZE THE REPRODUCTION AND DISSEMINATION OF TOTAL OR PARTIAL COPIES OF THIS '
      + 'DOCUMENT, BY CONVENTIONAL OR ELECTRONIC MEDIA FOR STUDY OR RESEARCH PURPOSE, SINCE IT IS REFERENCED.',
    biblioteca: 'Ficha catalográfica revisada pelo Serviço de Biblioteca e Informação Prof. Bernhard Gross, '
      + 'com os dados fornecidos pelo(a) autor(a)',
    banca: 'Examination board',
  },
} as const;

/**
 * O rótulo de orientação pelo gênero. O modelo escreve o rótulo por extenso em
 * `\orientadorname`, e o campo `orientadorGenero` é o que permite ao editor
 * acertar "Orientador:" × "Orientadora:" — o nome vai como deve sair impresso,
 * com o título ("Profa. Dra. …"), como no `USPSC-pre-textual-IFSC.tex`.
 */
export function rotuloDeOrientacao(rotulos: { orientador: string; orientadora: string }, genero: unknown): string {
  return String(genero ?? '').trim().toLowerCase().startsWith('fem') ? rotulos.orientadora : rotulos.orientador;
}

/** O tipo do trabalho quando o campo está vazio — muda com a língua. */
const tipoTrabalhoPadrao = (ingles: boolean): string =>
  (ingles ? 'Dissertation (Master in Science)' : 'Dissertação (Mestrado em Ciências)');
const tituloObtidoPadrao = (ingles: boolean): string =>
  (ingles ? 'Master of Science' : 'Mestre em Ciências');

/**
 * Os textos que a folha mostra quando o campo está vazio — exportados para o
 * `.tex` (`pretextuais-usp-ifsc-tex.mts`) sair com o MESMO preâmbulo, nota de
 * autorização, área e nota da folha de rosto. Sem isso o PDF omitia blocos que
 * a tela desenha com o texto padrão.
 */
export function textosPadraoUsp(dados: Record<string, unknown>, ingles: boolean) {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  const tipoTrabalho = texto(dados.tipoTrabalho) || tipoTrabalhoPadrao(false);
  const tipoTrabalhoIngles = texto(dados.tipoTrabalhoIngles) || tipoTrabalhoPadrao(true);
  const tituloObtido = texto(dados.tituloObtido) || tituloObtidoPadrao(ingles);
  return {
    tipoTrabalho,
    tipoTrabalhoIngles,
    preambulo: texto(dados.preambulo) || R.preambulo(ingles ? tipoTrabalhoIngles : tipoTrabalho, tituloObtido),
    autorizacao: texto(dados.notaAutorizacao) || R.autorizacao,
    biblioteca: texto(dados.notaBiblioteca) || R.biblioteca,
    area: texto(dados.area) || R.areaPadrao,
    notaFolhaRosto: texto(dados.notaFolhaRosto) || R.nota,
    assuntos: R.fichaAssuntos,
  };
}

/** Entrada de sumário/lista com o gancho que o paginador preenche. */
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: unknown): string {
  return itemSumarioComum(bloco, numero, titulo, { formato: 'nivel' });
}

export function gerarPaginasPretextuaisUspIfsc({
  id = '', blocks = [], dados = {}, numeros = new Map(), ingles = false, renderizar,
}: OpcoesPretextuaisUspIfsc = {}): PaginaIta[] {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  // O modelo tem UM autor (`\autor`), mas o bloco aceita a lista do editor: nas
  // folhas cada autor é um campo próprio; nos textos COMPOSTOS (a referência do
  // resumo, a ficha) os nomes saem na mesma linha, separados por ponto e vírgula.
  const autoresBrutos = normalizarAutores(dados).map(texto);
  const autores = autoresBrutos.filter(Boolean);
  const autor = autores.join('; ') || R.autor;
  const titulo = texto(ingles ? (dados.tituloIngles || dados.titulo) : (dados.titulo || dados.tituloIngles))
    || R.tituloPadrao;
  // O campo que o autor edita na folha é o do IDIOMA do template: no inglês, o
  // `tituloIngles`. O `titulo` acima é o texto de exibição, com a queda para o
  // outro idioma quando o campo está vazio.
  const campoTitulo = ingles ? 'tituloIngles' : 'titulo';
  // O valor que a folha mostra (e que o autor edita): o campo do idioma, com a
  // queda para o outro idioma. Vazio nos dois, o `data-placeholder` assume.
  const tituloNaFolha = titulo === R.tituloPadrao ? '' : titulo;
  const universidade = texto(dados.universidade) || 'Universidade de São Paulo';
  const unidade = texto(dados.unidade) || 'Instituto de Física de São Carlos';
  const local = texto(dados.local) || 'São Carlos';
  const ano = texto(dados.ano);
  // `tipoTrabalho` é o rótulo do trabalho (entra na referência do resumo e na
  // ficha); `tipoTrabalhoIngles` é o par em inglês que o abstract imprime.
  const tipoTrabalho = texto(dados.tipoTrabalho) || tipoTrabalhoPadrao(false);
  const tipoTrabalhoIngles = texto(dados.tipoTrabalhoIngles) || tipoTrabalhoPadrao(true);
  const tituloObtido = texto(dados.tituloObtido) || tituloObtidoPadrao(ingles);
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  // A folha de rosto tem os MESMOS campos que o `\preambulo`/`\area`/`\opcao`
  // do modelo: o campo manda, e o texto do idioma é só o padrão.
  const preambulo = texto(dados.preambulo)
    || R.preambulo(ingles ? tipoTrabalhoIngles : tipoTrabalho, tituloObtido);
  const area = texto(dados.area) || R.areaPadrao;
  const opcao = texto(dados.opcao);
  const notaFolhaRosto = texto(dados.notaFolhaRosto) || R.nota;
  const rotuloOrientador = rotuloDeOrientacao(R, dados.orientadorGenero);
  const rotuloCoorientador = rotuloDeOrientacao(
    { orientador: R.coorientador, orientadora: R.coorientadora }, dados.coorientadorGenero);
  const paginas: PaginaIta[] = [];

  // --- capa ---------------------------------------------------------------
  // A única folha que não CONTA na numeração (medido: o fólio "29" da p.31 só
  // fecha a conta se capa e verso da capa ficarem fora).
  paginas.push(pagina('capa',
    '<div class="usp-capa">'
    + `<div class="usp-instituicao">${editavel(id, 'universidade', universidade, 'Universidade', { unica: true })}</div>`
    + `<div class="usp-unidade">${editavel(id, 'unidade', unidade, 'Instituto', { unica: true })}</div>`
    + `<div class="usp-autor">${autoresEditaveis(id, autoresBrutos, { controles: true })}</div>`
    + `<div class="usp-titulo">${editavel(id, campoTitulo, tituloNaFolha, R.tituloPadrao)}</div>`
    + `<div class="usp-local">${editavel(id, 'local', local, 'Cidade', { unica: true })}</div>`
    + `<div class="usp-ano">${editavel(id, 'ano', ano, 'Ano', { unica: true })}</div>`
    + '</div>',
    'pagina-pretextual usp-capa', { contaFolha: false, paridadeAlvo: 'impar' }));

  // --- folha de rosto -----------------------------------------------------
  // A ordem das linhas é a do `\folhaderostocontent` do `USPSC.cls`: preâmbulo,
  // área, opção, orientador e coorientador dentro da minipage de 8 cm à direita;
  // a nota ("Versão original") e o local/ano centralizados.
  paginas.push(pagina('rosto',
    '<div class="usp-rosto">'
    + `<div class="usp-autor">${autoresEditaveis(id, autoresBrutos)}</div>`
    + `<div class="usp-titulo">${editavel(id, campoTitulo, tituloNaFolha, R.tituloPadrao)}</div>`
    + `<div class="usp-natureza">${editavel(id, 'preambulo', preambulo, 'Preâmbulo: tipo do trabalho, programa, instituição e titulação')}</div>`
    + `<div class="usp-area">${esc(R.area)}: ${editavel(id, 'area', area, R.areaPadrao, { unica: true })}</div>`
    + `<div class="usp-opcao"${opcao ? '' : ' hidden'}>${esc(R.opcao)}: ${editavel(id, 'opcao', opcao, 'Nome da opção', { unica: true })}</div>`
    + (orientador ? `<div class="usp-orientador">${esc(rotuloOrientador)}: ${editavel(id, 'orientador', orientador, 'Nome do(a) orientador(a), como deve sair impresso', { unica: true })}</div>` : '')
    + (coorientador && dados.temCoorientador
      ? `<div class="usp-orientador">${esc(rotuloCoorientador)}: ${editavel(id, 'coorientador', coorientador, 'Nome do(a) coorientador(a)', { unica: true })}</div>` : '')
    + `<div class="usp-nota">${editavel(id, 'notaFolhaRosto', notaFolhaRosto, R.nota, { unica: true })}</div>`
    + `<div class="usp-local">${editavel(id, 'local', local, 'Cidade', { unica: true })}</div>`
    + `<div class="usp-ano">${editavel(id, 'ano', ano, 'Ano', { unica: true })}</div>`
    + '</div>',
    'pagina-pretextual usp-rosto', { paridadeAlvo: 'impar' }));

  // --- ficha catalográfica, no VERSO da folha de rosto --------------------
  // No modelo ela é um PDF que a Biblioteca fornece; aqui sai dos MESMOS campos
  // que o `USPSC-fichacatalografica.tex` imprime (autor na forma "Sobrenome,
  // Nome", cutter, título, orientador, páginas, nota de tipo e assuntos).
  const cutter = texto(dados.cutter);
  const corpoFicha = texto(dados.orientadorCorpoFicha) || (orientador ? `orientador ${orientador}` : '');
  const notaFicha = texto(dados.notaFicha) || (ingles ? tipoTrabalhoIngles : tipoTrabalho);
  const assuntosFicha = texto(dados.fichaAssuntos) || R.fichaAssuntos;
  const fichaAssuntos = /(^|\s)I\.\s/.test(assuntosFicha) ? assuntosFicha : `${assuntosFicha} I. Título.`;
  const autorDaFicha = autoresBrutos[0] || autor;
  // A mesma estrutura do `USPSC-fichacatalografica.tex`: a nota de autorização
  // vai SOZINHA no alto da folha; no pé, centralizados, vêm a nota da
  // Biblioteca e o quadro — uma tabela de duas colunas (o cutter mora na
  // coluna estreita da esquerda, na altura da linha do título).
  paginas.push(pagina('ficha',
    `<div class="usp-ficha-autorizacao">${editavel(id, 'notaAutorizacao', texto(dados.notaAutorizacao) || R.autorizacao, 'Nota de autorização de reprodução')}</div>`
    + '<div class="usp-ficha-rodape">'
    + `<div class="usp-ficha-biblioteca">${editavel(id, 'notaBiblioteca', texto(dados.notaBiblioteca) || R.biblioteca, 'Nota da Biblioteca')}</div>`
    + '<div class="usp-ficha-quadro">'
    + `<div class="usp-ficha-cutter">${editavel(id, 'cutter', cutter, 'Cutter', { unica: true })}</div>`
    + '<div class="usp-ficha-corpo">'
    + `<div class="usp-ficha-linha">${editavel(id, 'autorFicha', texto(dados.autorFicha) || autorDaFicha, 'SOBRENOME, Nome', { unica: true })}</div>`
    + '<div class="usp-ficha-linha">'
    + `${editavel(id, campoTitulo, tituloNaFolha, 'Título', { unica: true })} / ${editavel(id, 'autores.0', autorDaFicha, 'Autor', { unica: true })}`
    + ` ; ${editavel(id, 'orientadorCorpoFicha', corpoFicha, 'orientador Nome', { unica: true })}. -- ${editavel(id, 'local', local, 'Cidade', { unica: true })}, ${editavel(id, 'ano', ano, 'Ano', { unica: true })}.</div>`
    + `<div class="usp-ficha-linha">${editavel(id, 'fichaPaginas', texto(dados.fichaPaginas) || '00', '00', { unica: true })} p. : il. (algumas color.) ; 30 cm.</div>`
    + `<div class="usp-ficha-linha usp-ficha-gap">${editavel(id, 'notaFicha', notaFicha, notaFicha, { unica: true })} -- ${esc(unidade)}, ${esc(universidade)}, ${esc(ano)}.</div>`
    + `<div class="usp-ficha-linha usp-ficha-gap">${editavel(id, 'fichaAssuntos', fichaAssuntos, '1. Assunto. 2. Assunto. I. Título.')}`
    + ` ${editavel(id, 'orientadorFicha', texto(dados.orientadorFicha), 'Sobrenome, Nome, orient', { unica: true })}</div>`
    + '</div></div></div>',
    'pagina-pretextual usp-ficha', { paridadeAlvo: 'par' }));

  if (dados.temErrata === true) {
    paginas.push(pagina('errata',
      `<h1 class="usp-titulo-pagina">${R.errata}</h1>`
      + `<div class="par usp-texto">${editavel(id, 'errata', dados.errata, 'Folha, linha — onde se lê — leia-se')}</div>`,
      'pagina-pretextual usp-errata', { paridadeAlvo: 'impar' }));
  }

  // --- folha de aprovação -------------------------------------------------
  paginas.push(pagina('aprovacao',
    '<div class="usp-aprovacao">'
    + `<div class="usp-autor">${autoresEditaveis(id, autoresBrutos)}</div>`
    + `<div class="usp-titulo">${editavel(id, campoTitulo, tituloNaFolha, R.tituloPadrao)}</div>`
    + `<div class="usp-natureza">${editavel(id, 'preambulo', preambulo, 'Preâmbulo: tipo do trabalho, programa, instituição e titulação')}</div>`
    + `<div class="usp-data">${editavel(id, 'dataAprovacao', texto(dados.dataAprovacao), 'Dia/Mês/Ano', { unica: true })}</div>`
    + `<div class="usp-banca-titulo">${esc(R.banca)}</div>`
    + [0, 1, 2, 3, 4].map((i) => {
      const membro = texto(dados[`banca${i}`]);
      const casa = texto(dados[`banca${i}Instituicao`]);
      if (!membro && !casa) return '';
      return `<div class="usp-banca">${editavel(id, `banca${i}`, membro, 'Prof(a). Dr(a).', { unica: true })}`
        + `<span class="usp-banca-instituicao">${editavel(id, `banca${i}Instituicao`, casa, 'Instituição de origem', { unica: true })}</span></div>`;
    }).join('')
    + '</div>',
    'pagina-pretextual usp-aprovacao', { paridadeAlvo: 'impar' }));

  // Texto corrido que não cabe numa folha continua em outra (medido no papel; sem
  // navegador fica uma folha só). O título e a referência só abrem a primeira; o
  // fecho (palavras-chave) só fecha a última.
  const folhasDeTexto = (
    campo: string, valor: unknown, dica: string, titulo: string, classe: string,
    abertura = '', fecho = '',
  ): PaginaIta[] => {
    const montar = ({ texto: trecho, separador }: { texto: string; separador: string }, i: number, ultima: boolean, total = i + (ultima ? 1 : 2)) => ({
      html: (i ? '' : `<h1 class="usp-titulo-pagina">${titulo}</h1>${abertura}`)
        + `<div class="par usp-texto ${classeDaParte(trecho, ultima)}">${editavel(id, campo, trecho, dica, { atributos: atributosDaParte(i, total, separador) })}</div>`
        + (ultima ? fecho : ''),
      classes: `pagina-pretextual ${classe}${i ? ' continuacao' : ''}`,
    });
    const partes = dividirTextoIta({
      texto: texto(valor), montar, margemInferiorMm: 20, seletor: '.usp-texto, .usp-palavras-chave',
    });
    return partes.map((parte, i) => {
      const { html, classes } = montar(parte, i, i === partes.length - 1, partes.length);
      return pagina(i ? `${campo}-${i + 1}` : campo, html, classes, i ? {} : { paridadeAlvo: 'impar' });
    });
  };

  if (dados.temDedicatoria === true) {
    paginas.push(pagina('dedicatoria',
      `<div class="par usp-dedicatoria">${editavel(id, 'dedicatoria', dados.dedicatoria, 'Dedicatória')}</div>`,
      'pagina-pretextual usp-dedicatoria', { paridadeAlvo: 'impar' }));
  }
  if (dados.temAgradecimentos === true) {
    paginas.push(...folhasDeTexto('agradecimentos', dados.agradecimentos,
      'Agradecimentos — cite a fonte de fomento e o número do processo, quando houver.',
      R.agradecimentos, 'usp-agradecimentos'));
  }
  if (dados.temEpigrafe === true) {
    paginas.push(pagina('epigrafe',
      `<div class="par usp-epigrafe">${editavel(id, 'epigrafe', dados.epigrafe, 'Epígrafe')}</div>`
      + `<div class="usp-epigrafe-autor">${editavel(id, 'autorEpigrafe', dados.autorEpigrafe, 'Autor da citação', { unica: true })}</div>`,
      'pagina-pretextual usp-epigrafe', { paridadeAlvo: 'impar' }));
  }

  // --- resumo e abstract --------------------------------------------------
  // A folha abre com a REFERÊNCIA do próprio trabalho antes do texto — é o que
  // o modelo mostra (medido: a referência em `LMRoman12` logo abaixo do título
  // "RESUMO", e o texto do resumo depois dela). O resumo é sempre em PORTUGUÊS e
  // o abstract sempre em INGLÊS: o `\imprimirtipotrabalho` e o
  // `\imprimirtipotrabalhoabs` do modelo são campos distintos, e o que a língua
  // do template troca é só a ORDEM das duas folhas.
  const referencia = (tipo: string, tituloDaReferencia: string) => {
    // O `\imprimirautorabr` já vem com o ponto ("SILVA, J.") e o modelo o imprime
    // seguido do título — sem ponto duplo. Texto sem ponto final ganha um.
    const autorDaReferencia = texto(dados.autorAbreviado) || autor;
    const autorComPonto = /[.!?]$/u.test(autorDaReferencia) ? autorDaReferencia : `${autorDaReferencia}.`;
    return `${esc(autorComPonto)} ${esc(tituloDaReferencia)}. ${esc(ano)}. `
      + `${esc(texto(dados.fichaPaginas) || '00')} p. ${esc(tipo)} (${esc(tituloObtido)}) - `
      + `${esc(unidade)}, ${esc(universidade)}, ${esc(local)}, ${esc(ano)}.`;
  };
  const folhaResumo = (chave: 'resumo' | 'abstract'): PaginaIta[] => {
    const campoPalavras = chave === 'resumo' ? 'palavrasChave' : 'keywords';
    return folhasDeTexto(chave, dados[chave], chave === 'resumo'
      ? 'Resumo do trabalho: objetivo, método, resultados e conclusões.'
      : 'Abstract: objective, method, results and conclusions.', R[chave], `usp-${chave}`,
    `<div class="par usp-referencia">${chave === 'resumo'
      ? referencia(tipoTrabalho, texto(dados.titulo) || titulo)
      : referencia(tipoTrabalhoIngles, texto(dados.tituloIngles) || titulo)}</div>`,
    `<div class="par usp-palavras-chave">${R.palavrasChave}: ${editavel(id, campoPalavras, dados[campoPalavras], chave === 'resumo'
      ? 'palavra-chave 1. palavra-chave 2.'
      : 'keyword 1. keyword 2.')}</div>`);
  };
  // Em INGLÊS o abstract precede o resumo (o modelo avisa em maiúsculas).
  if (ingles) { paginas.push(...folhaResumo('abstract'), ...folhaResumo('resumo')); }
  else { paginas.push(...folhaResumo('resumo'), ...folhaResumo('abstract')); }

  // --- listas -------------------------------------------------------------
  // `entradasListasIta` lê as siglas do campo `siglas` (o nome do ITA); o bloco
  // da USP chama o mesmo campo de `abreviaturas` — sem esta troca o autor ligava
  // `temAbreviaturas` e a lista saía VAZIA (a página nem era criada). O
  // separador é o travessão do modelo ("Figura 1 – Título"), não o hífen.
  const dadosDasListas = { ...dados, siglas: dados.abreviaturas ?? dados.siglas };
  const listas = entradasListasIta({ blocks, dados: dadosDasListas, numeros, separador: ' – ', renderizar });
  // Siglas e símbolos são VIVOS (calculados do texto + significados do inspetor),
  // só leitura na folha; o texto legado `abreviaturas`/`simbolos` é migrado.
  const siglasVivas = listaDeSiglasViva(blocks as never, dadosDasListas as never);
  const simbolosVivos = listaDeSimbolosViva(blocks as never, dadosDasListas as never);
  const codigoMat = (simbolo: string): string => {
    try { return htmlCodigoLista(`$${simbolo}$`, 'simbolos', htmlMatematica); } catch { return esc(simbolo); }
  };
  listas.listaSiglas = siglasVivas.map((s) => `<li><b>${esc(s.sigla)}</b><span>${esc(s.significado)}</span></li>`);
  listas.listaSimbolos = simbolosVivos.map((s) => `<li><b>${codigoMat(s.simbolo)}</b><span>${esc(s.descricao)}</span></li>`);
  const paginasDeLista = (chave: string, tituloLista: string, entradas: string[], ligada: unknown): void => {
    if (ligada === false || !entradas.length) return;
    for (const [i, grupo] of dividirListaIta({ entradas, titulo: tituloLista, classes: 'usp-lista' }).entries()) {
      paginas.push(pagina(i === 0 ? chave : `${chave}-${i + 1}`,
        `<h1 class="usp-titulo-pagina">${tituloLista}</h1><ul class="usp-lista">${grupo.join('')}</ul>`,
        // O sufixo `-pagina` separa a CLASSE DA FOLHA da classe do `<ul>`: as
        // duas iriam parar no MESMO elemento (o harness e o editor poem
        // `classes` no wrapper), e o `padding: 0` do `<ul>` zerava o padding da
        // folha — o título do sumário subia para o topo do papel.
        'pagina-pretextual usp-lista-pagina', { paridadeAlvo: 'impar' }));
    }
  };
  // `null` é o estado AUTOMÁTICO (a lista entra se houver entradas), como na UNIFESP.
  paginasDeLista('lista-figuras', R.figuras, listas.listaFiguras, dados.temListaFiguras);
  paginasDeLista('lista-tabelas', R.tabelas, listas.listaTabelas, dados.temListaTabelas);
  paginasDeLista('lista-siglas', R.siglas, listas.listaSiglas, listaOpcionalAtiva(dados, 'temAbreviaturas'.replace(/^tem/, '').replace(/^./, (c) => c.toLowerCase()), listas.listaSiglas));
  paginasDeLista('lista-simbolos', R.simbolos, listas.listaSimbolos, dados.temSimbolos);

  // --- sumário ------------------------------------------------------------
  const entradasSumario = (blocks as BlocoIta[])
    .filter((b) => ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao'].includes(String(b.tipo)))
    .map((b) => itemSumario(b, numeros.get(String(b.id)), b.dados?.titulo));
  if (entradasSumario.length) {
    for (const [i, grupo] of dividirListaIta({ entradas: entradasSumario, titulo: R.sumario, classes: 'usp-sumario' }).entries()) {
      paginas.push(pagina(i === 0 ? 'sumario' : `sumario-${i + 1}`,
        `<h1 class="usp-titulo-pagina">${R.sumario}</h1><ul class="usp-sumario">${grupo.join('')}</ul>`,
        'pagina-pretextual usp-sumario-pagina', { paridadeAlvo: 'impar' }));
    }
  }

  return paginas;
}

/**
 * Uma folha PÓS-TEXTUAL da USP: **APÊNDICE A** ou **ANEXO A**.
 *
 * O modelo do USPSC abre os apêndices com `\begin{apendicesenv}` +
 * `\partapendices` e abre CADA um com `\chapter`, identificado por LETRA
 * maiúscula consecutiva seguida de travessão e do título — "APÊNDICE A –
 * Título", como a ABNT NBR 14724 e o próprio texto do modelo descreve. É o
 * MESMO mecanismo do TCC UNIP, de propósito: os campos têm os mesmos nomes
 * (`temApendice`, `tituloApendice`, `conteudoApendice`…) e os elementos EXTRAS
 * (B, C…) continuam vindo de `_posTextual` com `marcador`, que é o que permite
 * vários apêndices com blocos dentro. Sem isso a USP era o único template
 * académico em que uma tabela não podia morar num apêndice.
 */
export interface PaginaPosTextualUsp {
  id: string;
  grupo: string;
  letra: string;
  tipoElemento: 'apendice' | 'anexo';
  titulo: string;
  tituloCampo: string;
  campo: 'conteudoApendice' | 'conteudoAnexo';
  textoTitulo: string;
  texto: string;
  blocoId: string;
  /** O título vem do bloco pré-textual (o PRIMEIRO elemento), não de um extra. */
  tituloDireto: boolean;
}

/** Os dois elementos pós-textuais, com o rótulo e os campos de cada um. */
const POS_TEXTUAIS_USP = [
  { chave: 'apendice', tipoElemento: 'apendice', rotulo: 'APÊNDICE', tituloCampo: 'tituloApendice', campo: 'conteudoApendice', ligado: 'temApendice', semTitulo: 'Título do apêndice' },
  { chave: 'anexo', tipoElemento: 'anexo', rotulo: 'ANEXO', tituloCampo: 'tituloAnexo', campo: 'conteudoAnexo', ligado: 'temAnexo', semTitulo: 'Título do anexo' },
] as const;

export function gerarPaginasPosTextuaisUspIfsc({
  id = '', dados = {}, blocos = [], incluirDesativados = false,
}: { id?: string; dados?: Record<string, unknown>; blocos?: ReadonlyArray<any>; incluirDesativados?: boolean } = {}): PaginaPosTextualUsp[] {
  const saida: PaginaPosTextualUsp[] = [];
  // Os EXTRAS: cada capítulo com `_posTextual.marcador` abre um apêndice/anexo
  // novo, e os blocos que apontam para ele pelo `grupo` entram dentro.
  const extras = blocos.filter((b) => b?.dados?._posTextual?.marcador);
  for (const { tipoElemento, rotulo, tituloCampo, campo, ligado, semTitulo } of POS_TEXTUAIS_USP) {
    if (dados[ligado] === true || incluirDesativados) {
      const titulo = texto(dados[tituloCampo]);
      saida.push({
        id: `__${tipoElemento}-usp`, grupo: `__${tipoElemento}-usp`, letra: 'A', tipoElemento,
        titulo: `${rotulo} A – ${titulo || semTitulo}`,
        tituloCampo, campo, textoTitulo: titulo,
        texto: String(dados[campo] ?? ''), blocoId: id, tituloDireto: true,
      });
    }
    const doTipo = extras
      .filter((b) => b.dados?._posTextual?.tipoElemento === tipoElemento)
      .sort((a, b) => String(a.dados?._posTextual?.letra).localeCompare(String(b.dados?._posTextual?.letra)));
    for (const bloco of doTipo) {
      if (dados[ligado] !== true && !incluirDesativados) continue;
      const pos = bloco.dados?._posTextual;
      const letra = String(pos?.letra || 'B').toLocaleUpperCase('pt-BR');
      const titulo = texto(bloco.dados?.titulo);
      saida.push({
        id: bloco.id, grupo: pos?.grupo || bloco.id, letra, tipoElemento,
        titulo: `${rotulo} ${letra} – ${titulo || semTitulo}`,
        tituloCampo: 'titulo', campo, textoTitulo: titulo, texto: '',
        blocoId: bloco.id, tituloDireto: false,
      });
    }
  }
  return saida;
}
