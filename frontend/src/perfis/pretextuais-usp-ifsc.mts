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

import { entradasListasIta } from './pretextuais-ita.mts';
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
    natureza: (tipo: string, titulo: string, unidade: string) =>
      `${tipo} apresentada ao Instituto de Física de São Carlos, Universidade de São Paulo, `
      + `para obtenção do título de ${titulo}.`,
    orientador: 'Orientador(a)', coorientador: 'Coorientador(a)', nota: 'Versão original',
    area: 'Área de concentração',
  },
  en: {
    errata: 'ERRATA', aprovacao: 'APPROVAL SHEET', dedicatoria: 'DEDICATION',
    agradecimentos: 'ACKNOWLEDGEMENTS', epigrafe: 'EPIGRAPH', resumo: 'RESUMO',
    abstract: 'ABSTRACT', figuras: 'LIST OF FIGURES', tabelas: 'LIST OF TABLES',
    siglas: 'LIST OF ABBREVIATIONS AND ACRONYMS', simbolos: 'LIST OF SYMBOLS',
    sumario: 'CONTENTS', palavrasChave: 'Keywords',
    natureza: (tipo: string, titulo: string, unidade: string) =>
      `${tipo} presented to the Institute of Physics of São Carlos, University of São Paulo, `
      + `to obtain the degree of ${titulo}.`,
    orientador: 'Advisor', coorientador: 'Co-advisor', nota: 'Original version',
    area: 'Concentration area',
  },
} as const;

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
  const autor = texto((dados.autores as string[] | undefined)?.[0]) || 'Nome do Autor';
  const titulo = texto(ingles ? (dados.tituloIngles || dados.titulo) : (dados.titulo || dados.tituloIngles))
    || 'Título do trabalho';
  const universidade = texto(dados.universidade) || 'Universidade de São Paulo';
  const unidade = texto(dados.unidade) || 'Instituto de Física de São Carlos';
  const local = texto(dados.local) || 'São Carlos';
  const ano = texto(dados.ano);
  const tipoTrabalho = texto(ingles ? (dados.tipoTrabalhoIngles || dados.tipoTrabalho) : dados.tipoTrabalho)
    || (ingles ? 'Dissertation' : 'Dissertação');
  const tituloObtido = texto(dados.tituloObtido) || (ingles ? 'Master of Science' : 'Mestre em Ciências');
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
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
  paginas.push(pagina('rosto',
    '<div class="usp-rosto">'
    + `<p class="usp-autor">${esc(autor)}</p>`
    + `<p class="usp-titulo">${esc(titulo)}</p>`
    + `<p class="usp-natureza">${esc(R.natureza(tipoTrabalho, tituloObtido, unidade))}</p>`
    + (orientador ? `<p class="usp-orientador">${esc(R.orientador)}: ${esc(orientador)}</p>` : '')
    + (coorientador && dados.temCoorientador ? `<p class="usp-orientador">${esc(R.coorientador)}: ${esc(coorientador)}</p>` : '')
    + `<p class="usp-nota">${esc(R.nota)}</p>`
    + `<p class="usp-local">${esc(local)}</p>`
    + `<p class="usp-ano">${esc(ano)}</p>`
    + '</div>',
    'pagina-pretextual usp-rosto', { paridadeAlvo: 'impar' }));

  // --- ficha catalográfica, no VERSO da folha de rosto --------------------
  paginas.push(pagina('ficha',
    '<div class="usp-ficha">'
    + `<p class="usp-ficha-linha">${esc(texto(dados.autorFicha) || autor)}</p>`
    + `<p class="usp-ficha-linha">${esc(titulo)}</p>`
    + `<p class="usp-ficha-linha">${esc(texto(dados.fichaPaginas))} p.</p>`
    + `<p class="usp-ficha-linha">${esc(texto(dados.tipoTrabalho) || tipoTrabalho)} (${esc(tituloObtido)}) — `
    + `${esc(unidade)}, ${esc(universidade)}, ${esc(local)}, ${esc(ano)}.</p>`
    + `<p class="usp-ficha-linha">${esc(texto(dados.fichaAssuntos))}</p>`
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
    + `<p class="usp-natureza">${esc(R.natureza(tipoTrabalho, tituloObtido, unidade))}</p>`
    + `<p class="usp-data">${esc(texto(dados.dataAprovacao))}</p>`
    + '<p class="usp-banca-titulo">Banca examinadora</p>'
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
  // "RESUMO", e o texto do resumo depois dela).
  const referencia = `${esc(texto(dados.autorAbreviado) || autor)}. ${esc(titulo)}. ${esc(ano)}. `
    + `${esc(texto(dados.fichaPaginas))} p. ${esc(tipoTrabalho)} (${esc(tituloObtido)}) — `
    + `${esc(unidade)}, ${esc(universidade)}, ${esc(local)}, ${esc(ano)}.`;
  const folhaResumo = (chave: 'resumo' | 'abstract') => pagina(chave,
    `<h1 class="usp-titulo-pagina">${R[chave]}</h1>`
    + `<p class="par usp-referencia">${referencia}</p>`
    + `<p class="par usp-texto">${esc(dados[chave])}</p>`
    + `<p class="par usp-palavras-chave">${R.palavrasChave}: ${esc(dados[chave === 'resumo' ? 'palavrasChave' : 'keywords'])}</p>`,
    `pagina-pretextual usp-${chave}`, { paridadeAlvo: 'impar' });
  // Em INGLÊS o abstract precede o resumo (o modelo avisa em maiúsculas).
  if (ingles) { paginas.push(folhaResumo('abstract'), folhaResumo('resumo')); }
  else { paginas.push(folhaResumo('resumo'), folhaResumo('abstract')); }

  // --- listas -------------------------------------------------------------
  const listas = entradasListasIta({ blocks, dados, numeros });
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
