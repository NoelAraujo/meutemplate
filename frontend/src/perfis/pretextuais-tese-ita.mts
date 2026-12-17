// ============================================================================
// PÁGINAS PRÉ-TEXTUAIS DA TESE DO ITA (pós-graduação) — `ita.cls`
//
// Não confundir com `pretextuais-ita.mts`, que é o TRABALHO DE GRADUAÇÃO. Os
// dois usam o mesmo bloco `pretextuais-ita` (mesmos campos, mesmo inspetor),
// mas geram folhas diferentes:
//
//   TG (graduação)                     Tese (pós-graduação)
//   ------------------------------     ------------------------------------
//   capa emoldurada                    NÃO tem capa: a 1.ª folha é a de rosto
//   folha de rosto                     folha de rosto, com a natureza do
//                                      trabalho e a BANCA na mesma página
//   ficha catalográfica                VERSO da folha de rosto com CIP +
//                                      referência bibliográfica + cessão
//   folha de aprovação separada        (a banca já está no rosto)
//
// Medido em `testes/mockup-tcc/Tese_ITA_Pos/tese.pdf` (compilado da `ita.cls`
// com o `tese.tex` do modelo) e registrado em `frontend/css/tese-ita.css`.
//
// A ORDEM é a da própria classe, que segue a ABNT NBR 14724:2024: rosto, verso,
// errata, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas,
// sumário. A errata é a exceção: no TG do ITA ela é o ÚLTIMO pré-textual
// (Tabela 3.1 do modelo), e aqui mantivemos a mesma ordem por coerência com o
// pacote que a instituição distribui para a pós.
// ============================================================================

import { normalizarAutores, entradasListasIta, temCoorientadorAtivo, gerarPaginasPosTextuaisIta, paginaGlossarioIta, secoesDoPosTextual } from './pretextuais-ita.mts';
import type { BlocoIta, DadosIta, PaginaIta } from './pretextuais-ita.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';
import { atributosDaParte, classeDaParte, dividirTextoIta, estiloDoResumoNoRegistro } from './texto-em-folhas-ita.mts';
import { htmlFolhaRegistroTeseIta } from './pretextuais-ita-folhas.mts';
import { folhaRegistroAtiva } from './pretextuais-ita.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { renderizadorDeEntrada } from './entrada-de-lista.mts';
import type { RenderizarEntrada } from './entrada-de-lista.mts';

export interface OpcoesTeseIta {
  id?: string;
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
  /** Título ou legenda → HTML, com as citações e remissões do documento. */
  renderizar?: RenderizarEntrada;
}

export interface OpcoesEditavelTese {
  unica?: boolean;
  tag?: string;
  /** Atributos extras (`atributosDaParte`, do campo que ocupa mais de uma folha). */
  atributos?: string;
}

const texto = (valor: unknown): string => String(valor ?? '').trim();
const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/gu, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
));
const linhaUnica = (valor: unknown): string => String(valor ?? '').replace(/\s+/gu, ' ').trim();

function editavel(
  id: unknown,
  campo: string,
  valor: unknown,
  placeholder = '',
  { unica = false, tag = 'span', atributos = '' }: OpcoesEditavelTese = {},
): string {
  const classe = unica ? ' pretextual-uma-linha' : '';
  const attrUnica = unica ? ' data-pretextual-uma-linha="true"' : '';
  const vazio = !String(valor ?? '').trim();
  const pendente = vazio ? ' data-pretextual-pendente="true"' : '';
  const attrDica = placeholder ? ` data-dica="${esc(placeholder)}" title="${esc(placeholder)}"` : '';
  const attrPlaceholder = (vazio && placeholder) ? ` data-placeholder="${esc(placeholder)}"` : '';
  return `<${tag} class="pretextual-editavel${classe}" data-id="${esc(id)}" data-campo="${esc(campo)}"`
    + ` data-pretextual-direct="true"${atributos}${attrUnica}${pendente}${attrDica}${attrPlaceholder}`
    + ` contenteditable="true" spellcheck="false">${esc(valor).replace(/\r?\n/gu, '<br>')}</${tag}>`;
}

function autoresEditaveis(id: unknown, autores: string[]): string {
  return autores.map((autor, indice) => (
    `<div class="pretextual-linha-autor">`
    + editavel(id, `autores.${indice}`, autor, 'Nome completo do(a) autor(a)', { unica: true })
    + (autores.length > 1
      ? `<button type="button" data-pretextual-act="remover-autor" data-id="${esc(id)}" data-autor-indice="${indice}" aria-label="Remover autor ${indice + 1}">×</button>`
      : '')
    + '</div>'
  )).join('');
}

/**
 * Uma folha pré-textual. Todas saem SEM fólio: no modelo da pós nenhuma folha
 * pré-textual exibe número (a `ita.cls` usa `\thispagestyle{empty}` nelas), e a
 * contagem continua por fora.
 */
function emPagina(id: string, conteudo: string, classes = ''): PaginaIta {
  return {
    id,
    html: conteudo,
    paginaEspecial: { id, html: conteudo, classes, semFolio: true },
  };
}

/** Entrada de sumário com o gancho `data-ref-page` que o paginador preenche. */
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: string): string {
  const id = esc(bloco.id);
  // `nivel-1..4` e não o nome do tipo: é o gancho que o CSS do perfil usa
  // (`.ita-sumario .nivel-2`) e o mesmo que o mockup de conferência escreve.
  const nivel = { capitulo: 1, secao: 2, subsecao: 3, subsubsecao: 4, subsubsubsecao: 5 }[bloco.tipo ?? 'capitulo'] ?? 1;
  const semNumero = numero ? '' : ' sem-numero';
  return `<li class="nivel-${nivel}${semNumero}" data-ref-id="${id}">`
    + `<span class="num">${esc(numero)}</span>`
    + `<span class="texto">${titulo}</span>`
    + '<i class="pontilhado" aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}

function paginasDeLista(id: string, titulo: string, entradas: string[], classes: string): PaginaIta[] {
  return dividirListaIta({ entradas, titulo, classes }).map((grupo, i) => {
    const indice = i + 1;
    const continuacao = indice > 1 ? ' (continuação)' : '';
    // Mesmo cabeçalho das outras folhas sem indicativo: é o `.capitulo`
    // centralizado que o CSS do perfil já mediu contra o modelo.
    const cabecalho = indice > 1 ? ''
      : `<header class="capitulo capitulo-pos-textual"><span class="tit">${esc(titulo + continuacao)}</span></header>`;
    return emPagina(indice === 1 ? id : `${id}-${indice}`, `${cabecalho}<ul>${grupo.join('')}</ul>`, classes);
  });
}

const LISTAS_TESE = [
  { chave: 'listaFiguras', id: 'lista-figuras', titulo: 'Lista de Figuras', classes: 'lista' },
  { chave: 'listaTabelas', id: 'lista-tabelas', titulo: 'Lista de Tabelas', classes: 'lista' },
  { chave: 'listaSiglas', id: 'lista-siglas', titulo: 'Lista de Abreviaturas e Siglas', classes: 'lista siglas' },
  { chave: 'listaSimbolos', id: 'lista-simbolos', titulo: 'Lista de Símbolos', classes: 'lista siglas simbolos' },
];

/** Ligada só quando o autor marcou, ou quando já há conteúdo — igual ao TG. */
function listaAtiva(dados: DadosIta, chave: string, entradas: string[]): boolean {
  const prop = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
  return typeof dados[prop] === 'boolean' ? dados[prop] as boolean : entradas.length > 0;
}

/** Uma linha da banca: nome e vínculo, como o modelo imprime. */
function examinador(id: unknown, campo: string, valor: unknown, vinculo: unknown): string {
  return `<div class="ita-banca-item">`
    + `<span class="nome">${editavel(id, campo, valor, 'Nome do examinador')}</span>`
    + `<span class="vinculo">${editavel(id, campo === 'orientador' ? 'orientadorVinculo' : campo === 'coorientador' ? 'coorientadorVinculo' : `${campo}Vinculo`, vinculo, 'Orientador')}</span>`
    + '</div>';
}

/**
 * As folhas pré-textuais da tese, na ordem da `ita.cls`.
 *
 * Sempre gera: folha de rosto, verso, resumo, abstract e sumário. As demais
 * (dedicatória, agradecimentos, epígrafe, listas, errata) o autor liga.
 */
export function gerarPaginasPretextuaisTeseIta({
  id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = false, renderizar = renderizadorDeEntrada(),
}: OpcoesTeseIta = {}): PaginaIta[] {
  const autores = normalizarAutores(dados);
  const ed = (campo: string, valor: unknown, placeholder = '') => editavel(id, campo, valor, placeholder);
  const titulo = texto(dados.titulo) || 'Título da dissertação ou tese';
  const ano = texto(dados.ano) || String(new Date().getFullYear());
  const naturezaPadrao = `Dissertação apresentada à Pró-Reitoria de Pós-Graduação e Pesquisa do `
    + `Instituto Tecnológico de Aeronáutica, como parte dos requisitos para obtenção do título de `
    + `Mestre em Ciências no Programa de Pós-Graduação em ${texto(dados.curso) || '[programa]'}, `
    + `Área de ${texto(dados.area) || '[área de concentração]'}.`;

  const paginas: PaginaIta[] = [];

  // --- 1. Folha de rosto ----------------------------------------------------
  // A natureza do trabalho abre a página; a banca fecha, na mesma folha — é o
  // que o `\maketitle` da classe faz para msc/dsc. A capa emoldurada do TG NÃO
  // existe aqui.
  const banca = [
    examinador(id, 'orientador', dados.orientador, texto(dados.orientadorVinculo) || 'Orientador'),
    ...(temCoorientadorAtivo(dados)
      ? [examinador(id, 'coorientador', dados.coorientador, texto(dados.coorientadorVinculo) || 'Coorientador')]
      : []),
    ...(texto(dados.reitor) || texto(dados.reitorVinculo)
      ? [examinador(id, 'reitor', dados.reitor, texto(dados.reitorVinculo) || 'Pró-Reitor de Pós-Graduação e Pesquisa')]
      : []),
  ].join('');
  paginas.push(emPagina('rosto',
    `<div class="ita-rosto">`
    + `<p class="ita-rosto-natureza">${editavel(id, 'natureza', texto(dados.natureza) || naturezaPadrao, 'Natureza do trabalho', { tag: 'span' })}</p>`
    // `<div>` e não `<p>`: `autoresEditaveis` devolve `<div>` por autor, e um
    // `<div>` dentro de `<p>` faz o navegador FECHAR o parágrafo — a folha de
    // rosto inteira descia ~10 mm e o CSS conferido deixava de bater com o
    // modelo. O layout é o mesmo; só o aninhamento estava inválido.
    + `<div class="ita-rosto-autor">${autoresEditaveis(id, autores)}</div>`
    + `<p class="ita-rosto-titulo">${ed('titulo', titulo, 'Título da dissertação ou tese')}</p>`
    + `<p class="ita-rosto-aprovacao">${ed('linhaAprovacao', texto(dados.linhaAprovacao) || 'Dissertação aprovada em sua versão final pelos abaixo assinados:', 'Frase de aprovação')}</p>`
    + `<div class="ita-banca">${banca}</div>`
    + '</div>'
    + `<div class="ita-rosto-local">${ed('local', texto(dados.local) || 'São José dos Campos, SP - Brasil', 'Cidade')}<br>${ed('ano', ano, 'Ano')}</div>`,
    'ita-rosto-pagina'));

  // --- 2. Verso da folha de rosto -------------------------------------------
  // CIP + referência bibliográfica + cessão de direitos, como a classe imprime.
  // A CIP é preenchida pela Biblioteca; aqui ficam os campos que ela devolve.
  const assuntos = String(dados.fichaAssuntos ?? '').split(/\r?\n/u).map((l) => l.trim()).filter(Boolean)
    .map((l, i) => `${i + 1}. ${l}`).join(' ');
  paginas.push(emPagina('verso',
    `<div class="ita-verso">`
    + `<div class="ita-cip">`
    + `<p class="ita-cip-titulo">Dados Internacionais de Catalogação-na-Publicação (CIP)</p>`
    + `<p>Divisão de Informação e Documentação</p>`
    + `<p class="ita-cip-obra">${esc(autores[0] || 'AUTOR')}. ${editavel(id, 'titulo', titulo, 'Título')} / ${esc(autores[0] || 'AUTOR')}. São José dos Campos, ${esc(ano)}.</p>`
    + `<p class="ita-cip-extensao">${editavel(id, 'fichaPaginas', dados.fichaPaginas, '00f.')}</p>`
    + `<p class="ita-cip-natureza">${editavel(id, 'naturezaCip', dados.naturezaCip, 'Dissertação de Mestrado — Curso de ... Área de ... Orientador: ...', { tag: 'span' })}</p>`
    + `<p class="ita-cip-assuntos assuntos">${editavel(id, 'fichaAssuntos', assuntos, '1. Assunto. 2. Assunto. I. Instituto Tecnológico de Aeronáutica. II. Título.', { tag: 'span' })}</p>`
    + '</div>'
    + '<h2>REFERÊNCIA BIBLIOGRÁFICA</h2>'
    + `<p>${editavel(id, 'referenciaBibliografica', dados.referenciaBibliografica, 'SOBRENOME, Nome. Título. Ano. Dissertação (Mestrado em ...) — Instituto Tecnológico de Aeronáutica, São José dos Campos.', { tag: 'span' })}</p>`
    + '<div class="ita-cessao">'
    + '<h2>CESSÃO DE DIREITOS</h2>'
    + `<p>NOME DO AUTOR: ${editavel(id, 'autores.0', autores[0] ?? '', 'Nome', { unica: true })}</p>`
    + `<p>TÍTULO DO TRABALHO: ${editavel(id, 'titulo', titulo, 'Título', { unica: true })}</p>`
    + `<p>TIPO DO TRABALHO/ANO: ${editavel(id, 'tipoTrabalho', texto(dados.tipoTrabalho) || 'Dissertação', 'Dissertação / Tese', { unica: true })} / ${esc(ano)}</p>`
    + '<p>É concedida ao Instituto Tecnológico de Aeronáutica permissão para reproduzir cópias desta dissertação e para emprestar ou vender cópias somente para propósitos acadêmicos e científicos. A autora reserva outros direitos de publicação e nenhuma parte desta dissertação pode ser reproduzida sem a autorização da autora.</p>'
    + '</div>'
    + '</div>'
    + `<div class="ita-cesso-assinatura"><span class="linha"></span>${esc(autores[0] ?? '')}<br>${editavel(id, 'enderecoAutor', dados.enderecoAutor, 'Endereço do autor')}</div>`,
    'ita-verso-pagina'));

  // --- 3. Folhas opcionais ---------------------------------------------------
  if (dados.temDedicatoria === true) {
    paginas.push(emPagina('dedicatoria',
      `<p class="ita-dedicatoria">${editavel(id, 'dedicatoria', dados.dedicatoria, 'Dedicatória — opcional', { tag: 'span' })}</p>`,
      'dedicatoria'));
  }
  if (dados.temAgradecimentos === true) {
    paginas.push(...folhasDeTexto('agradecimentos', dados.agradecimentos, 'Agradecimentos — opcional', {
      cabecalho: '<h1>Agradecimentos</h1>',
      corpo: (campo, classe) => `<div class="ita-texto-pretextual ${classe}">${campo}</div>`,
    }));
  }
  if (dados.temEpigrafe === true) {
    paginas.push(emPagina('epigrafe',
      `<blockquote>${editavel(id, 'epigrafe', dados.epigrafe, 'Epígrafe — opcional', { tag: 'span' })}`
      + `<cite>${editavel(id, 'autorEpigrafe', dados.autorEpigrafe, 'Autor da citação', { unica: true })}</cite></blockquote>`,
      'epigrafe'));
  }

  // --- 4. Resumo e abstract --------------------------------------------------
  /** Uma folha de texto corrido, ou várias quando ele não cabe em uma. */
  function folhasDeTexto(campo: string, valor: unknown, dica: string, { cabecalho, corpo, fecho = '', fechaSemFecho = '' }: {
    cabecalho: string; corpo: (campo: string, classe: string) => string; fecho?: string; fechaSemFecho?: string;
  }): PaginaIta[] {
    const montar = ({ texto: trecho, separador }: { texto: string; separador: string }, i: number, ultima: boolean, total = i + (ultima ? 1 : 2)) => ({
      html: (i ? '' : cabecalho)
        + corpo(editavel(id, campo, trecho, dica, { tag: 'span', atributos: atributosDaParte(i, total, separador) }), classeDaParte(trecho, ultima))
        + (ultima ? fecho : fechaSemFecho),
      classes: i ? `${campo} continuacao` : campo,
    });
    const partes = dividirTextoIta({ texto: String(valor ?? ''), montar });
    return partes.map((parte, i) => {
      const { html, classes } = montar(parte, i, i === partes.length - 1, partes.length);
      return emPagina(i ? `${campo}-${i + 1}` : campo, html, classes);
    });
  }
  paginas.push(...folhasDeTexto('resumo', dados.resumo, 'Escreva aqui o resumo do trabalho.', {
    cabecalho: '<header class="capitulo capitulo-pos-textual"><span class="tit">Resumo</span></header>',
    corpo: (campo, classe) => `<div class="ita-resumo"><p class="par-literal ${classe}">${campo}</p>`,
    fecho: `<p class="par-literal palavras-chave"><b>Palavras-chave:</b> ${editavel(id, 'palavrasChave', dados.palavrasChave, 'palavra-chave 1; palavra-chave 2', { unica: true })}</p></div>`,
    fechaSemFecho: '</div>',
  }));
  paginas.push(...folhasDeTexto('abstract', dados.abstract, 'Write the abstract here.', {
    cabecalho: '<header class="capitulo capitulo-pos-textual"><span class="tit">Abstract</span></header>',
    corpo: (campo, classe) => `<div class="ita-resumo"><p class="par-literal ${classe}">${campo}</p>`,
    fecho: `<p class="par-literal palavras-chave"><b>Keywords:</b> ${editavel(id, 'keywords', dados.keywords, 'keyword 1; keyword 2', { unica: true })}</p></div>`,
    fechaSemFecho: '</div>',
  }));

  // --- 5. Listas -------------------------------------------------------------
  const listas = entradasListasIta({ blocks, dados, numeros, separador: ' – ', renderizar });
  for (const lista of LISTAS_TESE) {
    const entradas = listas[lista.chave] || [];
    if (!listaAtiva(dados, lista.chave, entradas)) continue;
    if (lista.chave === 'listaSiglas' || lista.chave === 'listaSimbolos') {
      const campo = lista.chave === 'listaSiglas' ? 'siglas' : 'simbolos';
      paginas.push(emPagina(lista.id,
        `<h1>${esc(lista.titulo)}</h1><ul class="ita-lista-dupla">${entradas.join('')}</ul>`,
        lista.classes));
      void campo;
    } else if (entradas.length) {
      paginas.push(...paginasDeLista(lista.id, lista.titulo, entradas, lista.classes));
    }
  }

  // --- 6. Sumário ------------------------------------------------------------
  // Pré-textuais NÃO entram (NBR 6027:2012 §6.3); entram os elementos textuais
  // e os pós-textuais.
  // Os blocos com `_posTextual` ficam FORA (o capítulo que abre um apêndice extra
  // não é entrada numerada): quem os representa são as linhas com LETRA
  // (APÊNDICE A, ANEXO A…), acrescentadas depois das Referências.
  const entradasSumario = blocks
    .filter((bloco) => !bloco.dados?._posTextual
      && ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'indice'].includes(bloco.tipo ?? ''))
    .map((bloco) => itemSumario(bloco, numeros.get(bloco.id ?? '') || '', renderizar(texto(bloco.dados?.titulo) || 'Sem título')));
  if (temReferencias) entradasSumario.push(itemSumario({ id: '__referencias', tipo: 'referencia' }, '', 'Referências'));
  for (const pagina of gerarPaginasPosTextuaisIta({ id, dados, blocos: blocks })) {
    entradasSumario.push(itemSumario({ id: pagina.id, tipo: 'pos-textual' }, '', renderizar(pagina.titulo)));
    for (const secao of secoesDoPosTextual(blocks, pagina.grupo)) {
      entradasSumario.push(itemSumario(secao, numeros.get(secao.id ?? '') || '', renderizar(texto(secao.dados?.titulo) || 'Sem título')));
    }
  }
  const glossario = paginaGlossarioIta({ id, dados });
  if (glossario) entradasSumario.push(itemSumario({ id: glossario.id, tipo: 'pos-textual' }, '', renderizar(glossario.titulo)));
  const entradas = entradasSumario.length
    ? entradasSumario
    : ['<li class="sumario-vazio"><span>O sumário será preenchido conforme você adicionar seções.</span></li>'];
  paginas.push(...dividirListaIta({ entradas, titulo: 'Sumário', classes: 'sumario' }).map((grupo, i) => (
    emPagina(i === 0 ? 'sumario' : `sumario-${i + 1}`,
      `${i === 0 ? '<header class="capitulo capitulo-pos-textual"><span class="tit">Sumário</span></header>' : ''}`
      + `<ul class="ita-sumario">${grupo.join('')}</ul>`,
      i === 0 ? 'sumario' : 'sumario sumario-continuacao')
  )));

  // --- 7. Errata -------------------------------------------------------------
  // Último pré-textual, como no TG do ITA (Tabela 3.1 do modelo).
  if (dados.temErrata === true) {
    const linhasErrata = String(dados.errata ?? '').split(/\r?\n/u).filter((l) => l.trim())
      .map((linha) => {
        const partes = linha.split(/\s*[—–]\s*|\s+-\s+/u);
        const local = partes.shift() || '';
        return `<li><span class="local">${esc(local)}</span><span class="correcao">${esc(partes.join(' — '))}</span></li>`;
      });
    paginas.push(emPagina('errata',
      `<header class="capitulo capitulo-pos-textual"><span class="tit">Errata</span></header>`
      + `<ul class="ita-errata">${linhasErrata.join('')}</ul>`,
      'errata'));
  }

  return paginas;
}

export const defaultsPretextuaisTeseIta = defaultsDoTipo('pretextuais-ita');

/**
 * A Folha de Registro do Documento da PÓS: o `\itaFRD` do `ita.cls`, a última
 * folha do `tese.tex` (antes do `\end{document}`). Como no TG, ela não conta na
 * numeração — quem preenche é a Biblioteca.
 */
export function paginaFolhaRegistroTeseIta({ id = '', dados = {} }: { id?: string; dados?: DadosIta } = {}): PaginaIta | null {
  if (!folhaRegistroAtiva(dados)) return null;
  const ed = (campo: string, valor: unknown, placeholder = '', opcoes: OpcoesEditavelTese = {}) =>
    editavel(id, campo, valor, placeholder, opcoes);
  const montar = (estiloResumo: string): string => htmlFolhaRegistroTeseIta({ id, dados, ed, estiloResumo });
  const pagina = emPagina('__registro', montar(estiloDoResumoNoRegistro({
    montar, classes: 'folha-registro-pagina ita-frd-pagina', seletor: '.ita-frd .valor.resumo td', alturaMm: 118,
  })), 'folha-registro-pagina ita-frd-pagina');
  pagina.paginaEspecial!.semFolio = true;
  pagina.paginaEspecial!.titulo = 'Folha de Registro do Documento';
  pagina.titulo = 'Folha de Registro do Documento';
  pagina.blocoId = id;
  return pagina;
}
