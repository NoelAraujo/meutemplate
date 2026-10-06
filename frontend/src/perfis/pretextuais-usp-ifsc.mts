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

import { entradasListasIta, normalizarAutores } from './pretextuais-ita.mts';
import type { BlocoIta, PaginaIta } from './pretextuais-ita.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';

export interface OpcoesPretextuaisUspIfsc {
  id?: string;
  blocks?: BlocoIta[];
  dados?: Record<string, unknown>;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
  /** O template em inglês: rótulos, título e a ORDEM do resumo/abstract. */
  ingles?: boolean;
}

const texto = (valor: unknown): string => String(valor ?? '').trim();
const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/gu, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
));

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
const ROTULOS = {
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
    banca: 'Examination board',
  },
} as const;

/**
 * O rótulo de orientação pelo gênero. O modelo escreve o rótulo por extenso em
 * `\orientadorname`, e o campo `orientadorGenero` é o que permite ao editor
 * acertar "Orientador:" × "Orientadora:" — o nome vai como deve sair impresso,
 * com o título ("Profa. Dra. …"), como no `USPSC-pre-textual-IFSC.tex`.
 */
function rotuloDeOrientacao(rotulos: { orientador: string; orientadora: string }, genero: unknown): string {
  return String(genero ?? '').trim().toLowerCase().startsWith('fem') ? rotulos.orientadora : rotulos.orientador;
}

/** O tipo do trabalho quando o campo está vazio — muda com a língua. */
const tipoTrabalhoPadrao = (ingles: boolean): string =>
  (ingles ? 'Dissertation (Master in Science)' : 'Dissertação (Mestrado em Ciências)');
const tituloObtidoPadrao = (ingles: boolean): string =>
  (ingles ? 'Master of Science' : 'Mestre em Ciências');

/** Entrada de sumário/lista com o gancho que o paginador preenche. */
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: unknown): string {
  const id = esc(bloco.id);
  const nivel = { capitulo: 1, secao: 2, subsecao: 3, subsubsecao: 4, subsubsubsecao: 5 }[bloco.tipo ?? 'capitulo'] ?? 1;
  return `<li class="nivel-${nivel}" data-ref-id="${id}">`
    + `<span class="num">${esc(numero)}</span>`
    + `<span class="texto">${esc(titulo)}</span>`
    + '<i class="pontilhado" aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}

export function gerarPaginasPretextuaisUspIfsc({
  id = '', blocks = [], dados = {}, numeros = new Map(), ingles = false,
}: OpcoesPretextuaisUspIfsc = {}): PaginaIta[] {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  // O modelo tem UM autor (`\autor`), mas o bloco aceita a lista do editor: os
  // nomes saem na mesma linha, separados por ponto e vírgula, em vez de sumirem.
  const autores = normalizarAutores(dados).map(texto).filter(Boolean);
  const autor = autores.join('; ') || R.autor;
  const titulo = texto(ingles ? (dados.tituloIngles || dados.titulo) : (dados.titulo || dados.tituloIngles))
    || R.tituloPadrao;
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
    + `<p class="usp-instituicao">${esc(universidade)}</p>`
    + `<p class="usp-unidade">${esc(unidade)}</p>`
    + `<p class="usp-autor">${esc(autor)}</p>`
    + `<p class="usp-titulo">${esc(titulo)}</p>`
    + `<p class="usp-local">${esc(local)}</p>`
    + `<p class="usp-ano">${esc(ano)}</p>`
    + '</div>',
    'pagina-pretextual usp-capa', { contaFolha: false, paridadeAlvo: 'impar' }));

  // --- folha de rosto -----------------------------------------------------
  // A ordem das linhas é a do `\folhaderostocontent` do `USPSC.cls`: preâmbulo,
  // área, opção, orientador e coorientador dentro da minipage de 8 cm à direita;
  // a nota ("Versão original") e o local/ano centralizados.
  paginas.push(pagina('rosto',
    '<div class="usp-rosto">'
    + `<p class="usp-autor">${esc(autor)}</p>`
    + `<p class="usp-titulo">${esc(titulo)}</p>`
    + `<p class="usp-natureza">${esc(preambulo)}</p>`
    + `<p class="usp-area">${esc(R.area)}: ${esc(area)}</p>`
    + (opcao ? `<p class="usp-opcao">${esc(R.opcao)}: ${esc(opcao)}</p>` : '')
    + (orientador ? `<p class="usp-orientador">${esc(rotuloOrientador)}: ${esc(orientador)}</p>` : '')
    + (coorientador && dados.temCoorientador ? `<p class="usp-orientador">${esc(rotuloCoorientador)}: ${esc(coorientador)}</p>` : '')
    + `<p class="usp-nota">${esc(notaFolhaRosto)}</p>`
    + `<p class="usp-local">${esc(local)}</p>`
    + `<p class="usp-ano">${esc(ano)}</p>`
    + '</div>',
    'pagina-pretextual usp-rosto', { paridadeAlvo: 'impar' }));

  // --- ficha catalográfica, no VERSO da folha de rosto --------------------
  // No modelo ela é um PDF que a Biblioteca fornece; aqui sai dos MESMOS campos
  // que o `USPSC-fichacatalografica.tex` imprime (autor na forma "Sobrenome,
  // Nome", cutter, título, orientador, páginas, nota de tipo e assuntos).
  const autorFicha = texto(dados.autorFicha) || autor;
  const cutter = texto(dados.cutter);
  const corpoFicha = texto(dados.orientadorCorpoFicha) || (orientador ? `orientador ${orientador}` : '');
  const notaFicha = texto(dados.notaFicha) || (ingles ? tipoTrabalhoIngles : tipoTrabalho);
  const assuntosFicha = texto(dados.fichaAssuntos) || R.fichaAssuntos;
  const fichaAssuntos = /(^|\s)I\.\s/.test(assuntosFicha) ? assuntosFicha : `${assuntosFicha} I. Título.`;
  paginas.push(pagina('ficha',
    '<div class="usp-ficha">'
    + (texto(dados.notaAutorizacao)
      ? `<p class="usp-ficha-autorizacao">${esc(dados.notaAutorizacao)}</p>` : '')
    + (texto(dados.notaBiblioteca)
      ? `<p class="usp-ficha-biblioteca">${esc(dados.notaBiblioteca)}</p>` : '')
    + `<p class="usp-ficha-linha">${esc(autorFicha)}</p>`
    + `<p class="usp-ficha-linha">${cutter ? `<b class="usp-ficha-cutter">${esc(cutter)}</b> ` : ''}${esc(titulo)} / ${esc(autor)}`
    + `${corpoFicha ? ` ; ${esc(corpoFicha)}` : ''}. -- ${esc(local)}, ${esc(ano)}.</p>`
    + `<p class="usp-ficha-linha">${esc(texto(dados.fichaPaginas) || '00')} p. : il. (algumas color.) ; 30 cm.</p>`
    + `<p class="usp-ficha-linha">${esc(notaFicha)} -- ${esc(unidade)}, ${esc(universidade)}, ${esc(ano)}.</p>`
    + `<p class="usp-ficha-linha">${esc(fichaAssuntos)}`
    + `${texto(dados.orientadorFicha) ? ` ${esc(dados.orientadorFicha)}.` : ''}</p>`
    + '</div>',
    'pagina-pretextual usp-ficha', { paridadeAlvo: 'par' }));

  if (dados.temErrata === true) {
    paginas.push(pagina('errata',
      `<h1 class="usp-titulo-pagina">${R.errata}</h1>`
      + `<p class="par usp-texto">${esc(dados.errata)}</p>`,
      'pagina-pretextual usp-errata', { paridadeAlvo: 'impar' }));
  }

  // --- folha de aprovação -------------------------------------------------
  paginas.push(pagina('aprovacao',
    '<div class="usp-aprovacao">'
    + `<p class="usp-autor">${esc(autor)}</p>`
    + `<p class="usp-titulo">${esc(titulo)}</p>`
    + `<p class="usp-natureza">${esc(preambulo)}</p>`
    + `<p class="usp-data">${esc(texto(dados.dataAprovacao))}</p>`
    + `<p class="usp-banca-titulo">${esc(R.banca)}</p>`
    + [0, 1, 2, 3, 4].map((i) => {
      const membro = texto(dados[`banca${i}`]);
      const casa = texto(dados[`banca${i}Instituicao`]);
      return membro ? `<p class="usp-banca">${esc(membro)}${casa ? ` — ${esc(casa)}` : ''}</p>` : '';
    }).join('')
    + '</div>',
    'pagina-pretextual usp-aprovacao', { paridadeAlvo: 'impar' }));

  if (dados.temDedicatoria === true) {
    paginas.push(pagina('dedicatoria',
      `<p class="par usp-dedicatoria">${esc(dados.dedicatoria)}</p>`,
      'pagina-pretextual usp-dedicatoria', { paridadeAlvo: 'impar' }));
  }
  if (dados.temAgradecimentos === true) {
    paginas.push(pagina('agradecimentos',
      `<h1 class="usp-titulo-pagina">${R.agradecimentos}</h1>`
      + `<p class="par usp-texto">${esc(dados.agradecimentos)}</p>`,
      'pagina-pretextual usp-agradecimentos', { paridadeAlvo: 'impar' }));
  }
  if (dados.temEpigrafe === true) {
    paginas.push(pagina('epigrafe',
      `<p class="par usp-epigrafe">${esc(dados.epigrafe)}</p>`
      + `<p class="usp-epigrafe-autor">${esc(dados.autorEpigrafe)}</p>`,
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
  const folhaResumo = (chave: 'resumo' | 'abstract') => pagina(chave,
    `<h1 class="usp-titulo-pagina">${R[chave]}</h1>`
    + `<p class="par usp-referencia">${chave === 'resumo'
      ? referencia(tipoTrabalho, texto(dados.titulo) || titulo)
      : referencia(tipoTrabalhoIngles, texto(dados.tituloIngles) || titulo)}</p>`
    + `<p class="par usp-texto">${esc(dados[chave])}</p>`
    + `<p class="par usp-palavras-chave">${R.palavrasChave}: ${esc(dados[chave === 'resumo' ? 'palavrasChave' : 'keywords'])}</p>`,
    `pagina-pretextual usp-${chave}`, { paridadeAlvo: 'impar' });
  // Em INGLÊS o abstract precede o resumo (o modelo avisa em maiúsculas).
  if (ingles) { paginas.push(folhaResumo('abstract'), folhaResumo('resumo')); }
  else { paginas.push(folhaResumo('resumo'), folhaResumo('abstract')); }

  // --- listas -------------------------------------------------------------
  // `entradasListasIta` lê as siglas do campo `siglas` (o nome do ITA); o bloco
  // da USP chama o mesmo campo de `abreviaturas` — sem esta troca o autor ligava
  // `temAbreviaturas` e a lista saía VAZIA (a página nem era criada). O
  // separador é o travessão do modelo ("Figura 1 – Título"), não o hífen.
  const dadosDasListas = { ...dados, siglas: dados.abreviaturas ?? dados.siglas };
  const listas = entradasListasIta({ blocks, dados: dadosDasListas, numeros, separador: ' – ' });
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
  paginasDeLista('lista-siglas', R.siglas, listas.listaSiglas, dados.temAbreviaturas);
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

  void id;
  return paginas;
}
