// ============================================================================
// PÁGINAS PRÉ-TEXTUAIS DA TESE/DISSERTAÇÃO DA UNIFESP
//
// Fonte: *Normas para formatação de dissertações e teses* da Biblioteca
// Antônio Rubino de Azevedo (Campus São Paulo), 6.ª ed., 2026 — seção 4.1 e
// subseções. O `.docx` oficial (`Template_2_sem_paginas_divisorias`) serve de
// exemplo visual; onde ele contraria a norma escrita, vale a norma, e o desvio
// fica registrado em `frontend/css/tese-unifesp.css`.
//
// ORDEM (4.1.1 a 4.1.16): capa · folha de rosto · ficha catalográfica (no VERSO
// da folha de rosto) · errata · folha de identificação · folha de aprovação ·
// dedicatória · agradecimentos · declaração de uso de IA generativa · epígrafe ·
// resumo estruturado · abstract estruturado · sumário · lista de figuras e
// tabelas · lista de abreviaturas, siglas e símbolos.
//
// FÓLIO: a norma 4.1.6 diz que "a numeração das páginas pré-textuais será
// impressa a partir desta página" — a folha de identificação. Antes dela,
// nenhuma folha exibe número. O paginador já converte as pré-textuais para
// algarismos romanos; o que decide se a folha mostra o número é `semFolio`.
// ============================================================================

import { entradasListasIta, normalizarAutores, temCoorientadorAtivo } from './pretextuais-ita.mts';
import type { BlocoIta, DadosIta, PaginaIta } from './pretextuais-ita.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';
import type { RenderizarEntrada } from './entrada-de-lista.mts';

export interface OpcoesTeseUnifesp {
  id?: string;
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
  /** Legenda → HTML nas listas, com as citações e remissões do documento. */
  renderizar?: RenderizarEntrada;
}

export interface OpcoesEditavelUnifesp {
  unica?: boolean;
  tag?: string;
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
  { unica = false, tag = 'span' }: OpcoesEditavelUnifesp = {},
): string {
  const classe = unica ? ' pretextual-uma-linha' : '';
  const attrUnica = unica ? ' data-pretextual-uma-linha="true"' : '';
  const vazio = !String(valor ?? '').trim();
  const pendente = vazio ? ' data-pretextual-pendente="true"' : '';
  const attrDica = placeholder ? ` data-dica="${esc(placeholder)}" title="${esc(placeholder)}"` : '';
  const attrPlaceholder = (vazio && placeholder) ? ` data-placeholder="${esc(placeholder)}"` : '';
  return `<${tag} class="pretextual-editavel${classe}" data-id="${esc(id)}" data-campo="${esc(campo)}"`
    + ` data-pretextual-direct="true"${attrUnica}${pendente}${attrDica}${attrPlaceholder}`
    + ` contenteditable="true" spellcheck="false">${esc(valor).replace(/\r?\n/gu, '<br>')}</${tag}>`;
}

/**
 * Autores editáveis. Devolve `<div>` por autor — quem for usar isto NÃO pode
 * embrulhar em `<p>`: o navegador fecha o parágrafo antes do `<div>` e a folha
 * inteira desce (aconteceu na capa e na aprovação; ver o teste de regressão).
 */
function autoresEditaveis(id: unknown, autores: string[], { controles = false }: { controles?: boolean } = {}): string {
  const html = autores.map((autor, indice) => `<div class="pretextual-linha-autor">`
    + `${editavel(id, `autores.${indice}`, autor, 'Nome completo do(a) autor(a)', { unica: true })}`
    + `${controles && autores.length > 1 ? `<button type="button" data-pretextual-act="remover-autor" data-id="${esc(id)}" data-autor-indice="${indice}" aria-label="Remover autor ${indice + 1}">×</button>` : ''}`
    + '</div>').join('');
  return html + (controles ? `<button type="button" class="pretextual-adicionar-autor" data-pretextual-act="adicionar-autor" data-id="${esc(id)}"${autores.length >= 5 ? ' disabled' : ''}>Adicionar autor (${autores.length}/5)</button>` : '');
}

/**
 * Uma folha pré-textual da UNIFESP.
 *
 * `comFolio` é a única diferença entre as folhas iniciais (capa, rosto, ficha,
 * errata — sem número) e as demais: a norma 4.1.6 manda imprimir a numeração
 * "a partir desta página", a folha de identificação.
 */
function pagina(
  id: string,
  html: string,
  classes: string,
  { comFolio = true, titulo, contaFolha = true }: { comFolio?: boolean; titulo?: string; contaFolha?: boolean } = {},
): PaginaIta {
  return {
    id,
    paginaEspecial: { id, html, classes, semFolio: !comFolio, contaFolha, ...(titulo ? { titulo } : {}) },
  };
}

/** O texto da natureza do trabalho, montado como a norma 4.1.1 exemplifica.
 *  Exportado: o `.tex` (`pretextuais-unifesp-tex.mts`) usa o mesmo texto. */
export function naturezaDoTrabalho(dados: DadosIta): string {
  const tipo = texto(dados.tipoTrabalho) || 'Dissertação';
  const unidade = texto(dados.unidade) || 'Escola Paulista de Medicina';
  const titulo = texto(dados.tituloObtido) || 'Mestre(a) em Ciências';
  const programa = texto(dados.programa);
  const complemento = programa ? ` ${programa}` : '';
  return `${tipo} apresentada à Universidade Federal de São Paulo – ${unidade}, `
    + `para obtenção do título de ${titulo}.${complemento}`;
}

/** Entrada de sumário com o gancho que o paginador preenche. */
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: unknown): string {
  const id = esc(bloco.id);
  const nivel = { capitulo: 1, secao: 2, subsecao: 3, subsubsecao: 4, subsubsubsecao: 5 }[bloco.tipo ?? 'capitulo'] ?? 1;
  const semNumero = numero ? '' : ' sem-numero';
  // `indicativo` marca a entrada que TEM número de seção: é o gancho que o CSS
  // usa para o negrito, a caixa alta e o vão de 2,11 mm das seções primárias.
  // Ele já existia no mockup medido (`testes/mockup-tcc/tese-unifesp/`) — o
  // gerador é que não o emitia, então a regra só valia no mockup.
  const indicativo = numero ? ' indicativo' : '';
  return `<li class="nivel-${nivel}${indicativo}${semNumero}" data-ref-id="${id}">`
    + `<span class="num">${esc(numero)}</span>`
    + `<span class="texto">${esc(titulo)}</span>`
    + '<i class="pontilhado" aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}

function paginasDeLista(id: string, titulo: string, entradas: string[]): PaginaIta[] {
  return dividirListaIta({ entradas, titulo, classes: 'sumario' }).map((grupo, i) => pagina(
    i === 0 ? id : `${id}-${i + 1}`,
    `<header class="capitulo capitulo-pos-textual"><span class="tit">${esc(titulo)}${i > 0 ? '' : ''}</span></header>`
    + `<ul class="unifesp-lista">${grupo.join('')}</ul>`,
    'unifesp-lista-pagina',
  ));
}

/**
 * As QUATRO subdivisões do resumo estruturado, na ordem da norma 4.1.12:
 * "Objetivo, Métodos, Resultados e Conclusão".
 *
 * O rótulo da quarta é **"Conclusões"**, no PLURAL, e não é descuido: a norma
 * 4.1.12 lista no singular, mas o EXEMPLO dela (p.37) imprime "Conclusões:" e os
 * DOIS templates oficiais imprimem "Conclusões:" no resumo e "Conclusões" no
 * título da seção final (medido no `word/document.xml` dos dois `.docx`). O
 * produto reproduz o modelo que a instituição publica, e aqui o exemplo da norma
 * e o modelo concordam contra a lista — o inglês acompanha ("Conclusions").
 */
const SECOES_RESUMO = [
  { campo: 'resumoObjetivo', en: 'abstractObjective', rotulo: 'Objetivo', rotuloEn: 'Objective' },
  { campo: 'resumoMetodos', en: 'abstractMethods', rotulo: 'Métodos', rotuloEn: 'Methods' },
  { campo: 'resumoResultados', en: 'abstractResults', rotulo: 'Resultados', rotuloEn: 'Results' },
  { campo: 'resumoConclusao', en: 'abstractConclusion', rotulo: 'Conclusões', rotuloEn: 'Conclusions' },
];

function resumoEstruturado(id: unknown, dados: DadosIta, ingles: boolean, titulo: string): string {
  const corpo = SECOES_RESUMO.map(({ campo, en, rotulo, rotuloEn }) => {
    const chave = ingles ? en : campo;
    const nome = ingles ? rotuloEn : rotulo;
    return `<p class="par"><b>${nome}:</b> ${editavel(id, chave, dados[chave], `${nome} do resumo`, { tag: 'span' })}</p>`;
  }).join('');
  const campoChave = ingles ? 'keywords' : 'palavrasChave';
  const rotuloChave = ingles ? 'Keywords' : 'Palavras-chave';
  return `<header class="capitulo capitulo-pos-textual"><span class="tit">${esc(titulo)}</span></header>`
    + `<div class="unifesp-resumo">${corpo}`
    + `<p class="par unifesp-palavras-chave"><b>${rotuloChave}:</b> ${editavel(id, campoChave, dados[campoChave], 'palavra-chave 1; palavra-chave 2', { unica: true })}</p></div>`;
}

/** A declaração de uso de IA generativa, obrigatória (norma 4.1.10). */
function declaracaoIA(id: unknown, dados: DadosIta): string {
  const positiva = texto(dados.declaracaoIA)
    || 'Durante a elaboração deste trabalho, o(s) autor(es) utilizou(aram) a ferramenta '
    + '[nome e versão, ex.: ChatGPT-4o, OpenAI] com a finalidade de [tarefa, ex.: revisão de '
    + 'linguagem e tradução de trechos do capítulo 2]. Após esse uso, o(s) autor(es) '
    + 'revisou(aram) e editou(aram) o conteúdo conforme necessário e assume(m) integral '
    + 'responsabilidade pelo conteúdo do trabalho.';
  const negativa = 'Os autores declaram que não utilizaram ferramentas de IAG na elaboração deste trabalho.';
  return `<header class="capitulo capitulo-pos-textual"><span class="tit">Declaração sobre o uso de Inteligência Artificial Generativa</span></header>`
    + `<div class="unifesp-texto-pretextual">`
    + `<p class="par">${editavel(id, 'declaracaoIA', positiva, 'Declaração de uso de IAG', { tag: 'span' })}</p>`
    + `<p class="par">${editavel(id, 'declaracaoIANegativa', negativa, 'Declaração negativa', { tag: 'span' })}</p>`
    + '</div>';
}

/**
 * As folhas pré-textuais da tese, na ordem da norma 4.1.
 *
 * Sempre gera: capa, folha de rosto, ficha, folha de identificação, folha de
 * aprovação, declaração de IA, resumo, abstract e sumário. Dedicatória,
 * agradecimentos, epígrafe, errata e listas o autor liga.
 */
export function gerarPaginasPretextuaisTeseUnifesp({
  id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = false, renderizar,
}: OpcoesTeseUnifesp = {}): PaginaIta[] {
  const autores = normalizarAutores(dados);
  const ed = (campo: string, valor: unknown, placeholder = '', opcoes: OpcoesEditavelUnifesp = {}) =>
    editavel(id, campo, valor, placeholder, opcoes);
  const titulo = texto(dados.titulo) || 'Título da tese ou dissertação';
  const subtitulo = texto(dados.subtitulo);
  const cidade = texto(dados.cidade) || 'São Paulo';
  const ano = texto(dados.ano) || String(new Date().getFullYear());
  const natureza = texto(dados.natureza) || naturezaDoTrabalho(dados);
  const paginas: PaginaIta[] = [];

  // --- 4.1.1 Capa -----------------------------------------------------------
  paginas.push(pagina('capa',
    `<div class="unifesp-capa">`
    + `<div class="unifesp-capa-autor">${autoresEditaveis(id, autores, { controles: true })}</div>`
    + `<p class="unifesp-capa-titulo"><strong>${ed('titulo', titulo, 'Título da tese ou dissertação')}</strong>`
    + `<span>${ed('subtitulo', subtitulo, 'Subtítulo, se houver')}</span></p>`
    + `<p class="unifesp-capa-natureza">${editavel(id, 'natureza', natureza, 'Natureza do trabalho', { tag: 'span' })}</p>`
    + `<p class="unifesp-capa-local"><span>${ed('cidade', cidade, 'Cidade', { unica: true })}</span>`
    + `<span>${ed('ano', ano, 'Ano', { unica: true })}</span></p>`
    + '</div>',
    // A capa é a parte EXTERNA: não entra na contagem da numeração (norma 2.6).
    'unifesp-capa', { comFolio: false, contaFolha: false }));

  // --- 4.1.3 Folha de rosto -------------------------------------------------
  // Mesma composição da capa mais o orientador e o coorientador (e, se houver,
  // o número do volume).
  const orientacao = `<p class="unifesp-rosto-orientacao">${ed('orientador', dados.orientador, 'Orientador(a)')}`
    + `${temCoorientadorAtivo(dados) ? `<br>${ed('coorientador', dados.coorientador, 'Coorientador(a)')}` : ''}</p>`;
  paginas.push(pagina('folha-de-rosto',
    `<div class="unifesp-rosto">`
    + `<div class="unifesp-rosto-autor">${autoresEditaveis(id, autores)}</div>`
    + `<p class="unifesp-rosto-titulo">${ed('titulo', titulo, 'Título da tese ou dissertação')}`
    + `<span class="unifesp-rosto-subtitulo">${ed('subtitulo', subtitulo, 'Subtítulo, se houver')}</span></p>`
    + `<p class="unifesp-rosto-natureza">${editavel(id, 'natureza', natureza, 'Natureza do trabalho', { tag: 'span' })}</p>`
    + orientacao
    + '</div>'
    + `<div class="unifesp-rosto-local">${ed('cidade', cidade, 'Cidade', { unica: true })}<br>${ed('ano', ano, 'Ano', { unica: true })}</div>`,
    'unifesp-folha-rosto', { comFolio: false }));

  // --- 4.1.4 Ficha catalográfica -------------------------------------------
  // A norma manda imprimi-la no VERSO da folha de rosto; a Biblioteca a gera e
  // o autor cola o PDF. Aqui ficam os campos que a ficha devolve.
  paginas.push(pagina('ficha-catalografica',
    `<div class="unifesp-ficha"><div class="unifesp-ficha-quadro">`
    + `<p class="autor">${esc(autores[0] || 'SOBRENOME, Nome')}</p>`
    + `<p>${editavel(id, 'fichaTitulo', texto(dados.fichaTitulo) || titulo, 'Título e subtítulo', { tag: 'span' })} / ${esc(autores[0] || '')}. – ${esc(cidade)}, ${esc(ano)}.</p>`
    + `<p>${editavel(id, 'fichaPaginas', dados.fichaPaginas, '00 f.', { tag: 'span' })}</p>`
    + `<p>${editavel(id, 'fichaNatureza', dados.fichaNatureza, 'Dissertação (mestrado) – Universidade Federal de São Paulo. Programa de Pós-Graduação em ...', { tag: 'span' })}</p>`
    + `<p>${editavel(id, 'fichaTituloIngles', dados.fichaTituloIngles, 'Título em inglês: ...', { tag: 'span' })}</p>`
    + `<p>${editavel(id, 'fichaAssuntos', dados.fichaAssuntos, '1. Assunto. 2. Assunto.', { tag: 'span' })}</p>`
    + '</div></div>',
    'unifesp-ficha', { comFolio: false }));

  // --- 4.1.5 Errata ---------------------------------------------------------
  // "Lista das folhas e linhas em que ocorrem erros, seguidas das devidas
  // correções", inserida logo após a folha de rosto (e da ficha, que fica no
  // verso dela).
  if (dados.temErrata === true) {
    const linhasErrata = String(dados.errata ?? '').split(/\r?\n/u).filter((l) => l.trim())
      .map((linha) => {
        const partes = linha.split(/\s*[—–]\s*|\s+-\s+/u);
        const local = partes.shift() || '';
        return `<li><span class="local">${esc(local)}</span><span class="correcao">${esc(partes.join(' — '))}</span></li>`;
      });
    paginas.push(pagina('errata',
      `<header class="capitulo capitulo-pos-textual"><span class="tit">Errata</span></header>`
      + `<ul class="unifesp-errata">${linhasErrata.join('')}</ul>`,
      'unifesp-errata', { comFolio: false }));
  }

  // --- 4.1.6 Folha de identificação ----------------------------------------
  // A partir DESTA folha a numeração pré-textual é impressa (norma 4.1.6), em
  // romanos minúsculos e centralizada no pé (norma 2.6).
  const chefia = [
    { rotulo: 'Chefe do Departamento:', campo: 'chefeDepartamento', opcional: true },
    { rotulo: 'Coordenador(a) do Curso de Pós-graduação:', campo: 'coordenadorCurso', opcional: false },
  ].map(({ rotulo, campo }) => `<div class="unifesp-cargo"><p class="rotulo">${rotulo}</p>`
    + `<p class="assinar"><span>${ed(campo, dados[campo], 'Nome por extenso do(a) responsável', { unica: true })}</span><i class="pontilhado"></i></p></div>`).join('');
  paginas.push(pagina('folha-de-identificacao',
    `<div class="unifesp-identificacao">`
    + `<p class="instituicao">Universidade Federal de São Paulo</p>`
    + `<p class="instituicao">${ed('unidade', texto(dados.unidade) || 'Escola Paulista de Medicina', 'Escola Paulista de Medicina', { unica: true })}</p>`
    + `<p class="complemento">(ou Escola Paulista de Enfermagem)</p>`
    + `<p class="instituicao">${ed('programa', texto(dados.programa) || 'Programa de Pós-Graduação em...', 'Nome do Programa de Pós-Graduação', { unica: true })}</p>`
    + `<p class="complemento">(Nome do Programa de Pós-Graduação)</p>`
    + chefia
    + '</div>',
    'unifesp-identificacao'));

  // --- 4.1.7 Folha de aprovação --------------------------------------------
  // Composição do `.docx` oficial (p.5): nome do pós-graduando, título,
  // "Presidente da Banca:" com o orientador, "Banca Examinadora:" com os
  // demais membros e a data de aprovação. A norma 4.1.7 pede os mesmos dados,
  // sem fixar posições.
  const membros = [0, 1, 2, 3, 4]
    .map((n) => ({ nome: dados[`banca${n}`], id: n }))
    .filter(({ nome }) => texto(nome))
    .map(({ nome, id: n }) => `<p class="membro">${ed(`banca${n}`, nome, 'Prof(a). Dr(a).', { unica: true })}`
      + `<span class="instituicao">${ed(`banca${n}Instituicao`, dados[`banca${n}Instituicao`], 'Instituição de origem', { unica: true })}</span></p>`)
    .join('');
  paginas.push(pagina('folha-de-aprovacao',
    `<div class="unifesp-aprovacao">`
    + `<div class="unifesp-aprovacao-autor">${autoresEditaveis(id, autores)}</div>`
    + `<h1>${ed('titulo', titulo, 'Título da tese ou dissertação')}</h1>`
    + `<p class="rotulo presidente">Presidente da Banca:</p>`
    + `<p class="membro">${ed('orientador', dados.orientador, 'Prof(a). Dr(a).', { unica: true })}`
    + `<span class="instituicao">${ed('orientadorInstituicao', dados.orientadorInstituicao, 'Instituição de origem', { unica: true })}</span></p>`
    + `<p class="rotulo examinadora">Banca Examinadora:</p>`
    + membros
    + `<p class="unifesp-aprovacao-data">Data de aprovação: ${ed('dataAprovacao', dados.dataAprovacao, 'Dia/Mês/Ano', { unica: true })}</p>`
    + '</div>',
    'unifesp-aprovacao'));

  // --- 4.1.8 a 4.1.11: folhas opcionais e a declaração obrigatória ----------
  if (dados.temDedicatoria === true) {
    paginas.push(pagina('dedicatoria',
      `<p class="unifesp-dedicatoria">${editavel(id, 'dedicatoria', dados.dedicatoria, 'Dedicatória — opcional', { tag: 'span' })}</p>`,
      'unifesp-dedicatoria'));
  }
  if (dados.temAgradecimentos === true) {
    paginas.push(pagina('agradecimentos',
      `<header class="capitulo capitulo-pos-textual"><span class="tit">Agradecimentos</span></header>`
      + `<div class="unifesp-texto-pretextual"><p class="par">${editavel(id, 'agradecimentos', dados.agradecimentos, 'Agradecimentos — cite a fonte de fomento e o número do processo, quando houver.', { tag: 'span' })}</p></div>`,
      'unifesp-agradecimentos'));
  }
  // A declaração de IAG é OBRIGATÓRIA (4.1.10), mas o autor pode não ter usado
  // IAG — por isso a folha sai por padrão e traz as duas declarações.
  if (dados.temDeclaracaoIA !== false) {
    paginas.push(pagina('declaracao-ia', declaracaoIA(id, dados), 'unifesp-declaracao-ia'));
  }
  if (dados.temEpigrafe === true) {
    // "entre aspas, com indicação de autoria, na metade inferior da página e
    // alinhada à direita" (norma 4.1.11).
    paginas.push(pagina('epigrafe',
      `<div class="unifesp-epigrafe"><blockquote>${editavel(id, 'epigrafe', dados.epigrafe, 'Epígrafe — opcional')}`
      + `<cite>${editavel(id, 'autorEpigrafe', dados.autorEpigrafe, 'Autor da citação', { unica: true })}</cite></blockquote></div>`,
      'unifesp-epigrafe'));
  }

  // --- 4.1.12 e 4.1.13: resumo e abstract ESTRUTURADOS ----------------------
  paginas.push(pagina('resumo', resumoEstruturado(id, dados, false, 'Resumo'), 'unifesp-resumo-pagina'));
  paginas.push(pagina('abstract', resumoEstruturado(id, dados, true, 'Abstract'), 'unifesp-resumo-pagina'));

  // --- 4.1.14 Sumário -------------------------------------------------------
  const entradasSumario = blocks
    .filter((bloco) => ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'indice'].includes(bloco.tipo ?? ''))
    .map((bloco) => itemSumario(bloco, numeros.get(bloco.id ?? '') || '', texto(bloco.dados?.titulo) || 'Sem título'));
  if (temReferencias) entradasSumario.push(itemSumario({ id: '__referencias', tipo: 'referencia' }, '', 'REFERÊNCIAS'));
  const entradas = entradasSumario.length
    ? entradasSumario
    : ['<li class="sumario-vazio"><span>O sumário será preenchido conforme você adicionar seções.</span></li>'];
  paginas.push(...dividirListaIta({ entradas, titulo: 'Sumário', classes: 'sumario' }).map((grupo, i) => pagina(
    i === 0 ? 'sumario' : `sumario-${i + 1}`,
    `${i === 0 ? '<header class="capitulo capitulo-pos-textual"><span class="tit">Sumário</span></header>' : ''}`
    + `<ul class="unifesp-sumario">${grupo.join('')}</ul>`,
    'unifesp-sumario-pagina',
  )));

  // --- 4.1.15 e 4.1.16: listas ----------------------------------------------
  // "Devem ser elaboradas quando houver cinco ou mais figuras ou tabelas"
  // (4.1.15) — daí o `>= 5` no lugar do "tem conteúdo" das outras listas.
  const listas = entradasListasIta({ blocks, dados, numeros, renderizar });
  const temCinco = (entradas: string[]): boolean => entradas.length >= 5;
  if (dados.temListaFiguras === true || (dados.temListaFiguras == null && temCinco(listas.listaFiguras))) {
    paginas.push(...paginasDeLista('lista-de-figuras', 'Lista de figuras', listas.listaFiguras));
  }
  if (dados.temListaTabelas === true || (dados.temListaTabelas == null && temCinco(listas.listaTabelas))) {
    paginas.push(...paginasDeLista('lista-de-tabelas', 'Lista de tabelas', listas.listaTabelas));
  }
  const abreviaturas = String(dados.abreviaturas ?? '').split(/\r?\n/u).filter((l) => l.trim())
    .map((linha) => {
      const [codigo, ...resto] = linha.split(/\s*[—–]\s*|\s+-\s+/u);
      return `<li><b>${esc(codigo.trim())}</b><span class="pontilhado"></span><span>${esc(resto.join(' — ').trim())}</span></li>`;
    });
  if (dados.temAbreviaturas === true || (dados.temAbreviaturas == null && abreviaturas.length > 0)) {
    paginas.push(...paginasDeLista('lista-de-abreviaturas', 'Lista de abreviaturas, siglas e símbolos', abreviaturas));
  }

  return paginas;
}

/**
 * Os elementos pós-textuais da UNIFESP: **Apêndice 1** e **Anexo 1**.
 *
 * A norma 4.3.1 e a 4.3.2 divergem da ABNT num ponto: o elemento é "precedido da
 * palavra Apêndice, identificado por **números consecutivos**, travessão e pelo
 * respectivo título" — `Apêndice 1 – Questionário inicial (maternidade)`. A ABNT
 * usa LETRAS maiúsculas (`APÊNDICE A –`), e é a mesma divergência que a UNIP
 * segue com o seu mecanismo.
 *
 * O mecanismo é o da UNIP, de propósito: os campos têm os MESMOS nomes
 * (`temApendice`, `tituloApendice`, `conteudoApendice`…) e os elementos extras
 * continuam vindo de `_posTextual`, que é o que permite vários apêndices com
 * blocos dentro. O que muda aqui é o rótulo e o esquema de numeração, que é
 * arábico e consecutivo.
 */
export interface PaginaPosTextualUnifesp {
  id: string;
  grupo: string;
  numero: string;
  tipoElemento: 'apendice' | 'anexo';
  titulo: string;
  tituloCampo: string;
  campo: 'conteudoApendice' | 'conteudoAnexo';
  textoTitulo: string;
  texto: string;
  blocoId: string;
  tituloDireto: boolean;
}

/** Os dois elementos pós-textuais e os campos de onde saem. */
const POS_TEXTUAIS_UNIFESP = [
  { chave: 'apendice', tipoElemento: 'apendice', rotulo: 'Apêndice', tituloCampo: 'tituloApendice', campo: 'conteudoApendice' },
  { chave: 'anexo', tipoElemento: 'anexo', rotulo: 'Anexo', tituloCampo: 'tituloAnexo', campo: 'conteudoAnexo' },
] as const;

/** O primeiro elemento de cada tipo vem do bloco pré-textual; os outros, dos `_posTextual`. */
export function gerarPaginasPosTextuaisUnifesp({
  id = '', dados = {}, blocos = [], incluirDesativados = false,
}: { id?: string; dados?: Record<string, unknown>; blocos?: ReadonlyArray<any>; incluirDesativados?: boolean } = {}): PaginaPosTextualUnifesp[] {
  const saida: PaginaPosTextualUnifesp[] = [];
  for (const { chave, tipoElemento, rotulo, tituloCampo, campo } of POS_TEXTUAIS_UNIFESP) {
    const ligado = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
    const grupo = `__${tipoElemento}-unifesp`;
    if (dados[ligado] !== true && !incluirDesativados) continue;
    const titulo = String(dados[tituloCampo] ?? '');
    saida.push({
      id: grupo, grupo, numero: '1', tipoElemento,
      // O rótulo é "Apêndice 1" (norma 4.3.1), com travessão e o título editável.
      titulo: `${rotulo} 1 – ${titulo.trim() || `Título do ${tipoElemento}`}`,
      tituloCampo, campo, textoTitulo: titulo,
      texto: String(dados[campo] ?? ''), blocoId: id, tituloDireto: true,
    });
  }
  // Os elementos EXTRAS: cada linha com `_posTextual` do tipo abre uma página,
  // numerada em seguida (2, 3, …), como a norma manda.
  for (const { tipoElemento, rotulo, campo } of POS_TEXTUAIS_UNIFESP) {
    const extras = blocos
      .filter((b) => b?.dados?._posTextual?.tipoElemento === tipoElemento)
      .map((b) => ({ b, ordem: Number(String(b.dados?._posTextual?.letra ?? '').trim()) || 0 }))
      .sort((a, c) => a.ordem - c.ordem);
    for (const { b, ordem } of extras) {
      const titulo = String(b.dados?.titulo ?? '');
      saida.push({
        id: b.id, grupo: b.dados?._posTextual?.grupo || b.id, numero: String(ordem || 2),
        tipoElemento,
        titulo: `${rotulo} ${ordem || 2} – ${titulo.trim() || `Título do ${tipoElemento}`}`,
        tituloCampo: 'titulo', campo, textoTitulo: titulo, texto: '', blocoId: b.id, tituloDireto: false,
      });
    }
  }
  return saida;
}
