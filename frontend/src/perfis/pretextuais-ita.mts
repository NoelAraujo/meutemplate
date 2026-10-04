import { normalizarFigura } from '../math/figuras.ts';
import { htmlFolhasIniciaisIta, htmlFolhaRegistroIta } from './pretextuais-ita-folhas.mts';
import type { EditorFolha } from './pretextuais-ita-folhas.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';
import { tituloDaFiguraComposta } from './figura-composta-ita.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { htmlMatematica } from '../matematica.ts';

/** Dados do bloco pré-textual ITA, como o inspetor os entrega. */
export type DadosIta = Record<string, unknown>;

/** Um bloco do documento, como as listas o percorrem. */
export interface BlocoIta {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** Uma página gerada pelo perfil (especial ou comum). */
export interface PaginaIta {
  id: string;
  html?: string;
  titulo?: string;
  numero?: unknown;
  numeroImpresso?: unknown;
  capituloId?: string;
  nota?: { itens?: Array<{ f: { id: string } }> } | null;
  texto?: { itens?: Array<{ f: { id: string } }> } | null;
  prancha?: { origemId?: string } | null;
  blocoId?: string;
  paginaEspecial?: {
    id: string;
    html: string;
    classes: string;
    semFolio: boolean;
    titulo?: string;
  };
  [chave: string]: unknown;
}

export interface OpcoesEditavel {
  unica?: boolean;
  tag?: string;
  comodidade?: string;
}

const texto = (valor: unknown): string => String(valor ?? '').trim();
const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
));

const linhaUnica = (valor: unknown): string => String(valor ?? '').replace(/\s+/gu, ' ').trim();
export function normalizarAutores(dados: unknown = {}): string[] {
  const d = dados as { autores?: unknown; autor?: unknown; autor2?: unknown } | null;
  const origem = Array.isArray(dados) ? dados : Array.isArray(d?.autores)
    ? d.autores : typeof d?.autores === 'string' && d.autores.trim()
      ? d.autores.split(/\r?\n/u)
      : [d?.autor, d?.autor2].filter((valor) => valor != null && String(valor).trim());
  const autores = origem.slice(0, 5).map(linhaUnica);
  return autores.length ? autores : [''];
}
export function adicionarAutor(autores: unknown): string[] {
  const lista = normalizarAutores(autores);
  return lista.length >= 5 ? lista : [...lista, ''];
}
export function removerAutor(autores: unknown, indice: unknown): string[] {
  const lista = normalizarAutores(autores);
  if (!Number.isInteger(indice) || (indice as number) < 0 || (indice as number) >= lista.length || lista.length <= 1) return lista;
  return lista.filter((_, i) => i !== indice);
}
function editavel(id: unknown, campo: string, valor: unknown, placeholder = '', { unica = false, tag = 'span', comodidade = '' }: OpcoesEditavel = {}): string {
  const classe = unica ? ' pretextual-uma-linha' : '';
  const attrUnica = unica ? ' data-pretextual-uma-linha="true"' : '';
  const vazio = !String(valor ?? '').trim();
  const pendente = vazio ? ' data-pretextual-pendente="true"' : '';
  const textoSeguro = esc(valor).replace(/\r?\n/gu, '<br>');
  const attrDica = placeholder ? ` data-dica="${esc(placeholder)}" title="${esc(placeholder)}"` : '';
  const attrPlaceholder = (vazio && placeholder) ? ` data-placeholder="${esc(placeholder)}"` : '';
  const attrComodidade = comodidade ? ` data-comodidade="${esc(comodidade)}"` : '';
  return `<${tag} class="pretextual-editavel${classe}" data-id="${esc(id)}" data-campo="${esc(campo)}" data-pretextual-direct="true"${attrUnica}${pendente}${attrDica}${attrPlaceholder}${attrComodidade} contenteditable="true" spellcheck="false">${textoSeguro}</${tag}>`;
}
function autoresEditaveis(id: unknown, autores: string[], { controles = false }: { controles?: boolean } = {}): string {
  const html = autores.map((autor, indice) => `<div class="pretextual-linha-autor">${editavel(id, `autores.${indice}`, autor, 'Nome completo do(a) autor(a)', { unica: true })}${controles && autores.length > 1 ? `<button type="button" data-pretextual-act="remover-autor" data-id="${esc(id)}" data-autor-indice="${indice}" aria-label="Remover aluno ${indice + 1}">×</button>` : ''}</div>`).join('');
  return html + (controles ? `<button type="button" class="pretextual-adicionar-autor" data-pretextual-act="adicionar-autor" data-id="${esc(id)}"${autores.length >= 5 ? ' disabled' : ''}>Adicionar aluno (${autores.length}/5)</button>` : '');
}
function item(titulo: unknown, numero = '', referencia = ''): string {
  const ref = referencia ? ` data-ref-id="${esc(referencia)}"` : '';
  const alvo = referencia ? ` data-ref-page="${esc(referencia)}"` : '';
  return `<li${ref}><span>${esc(titulo)}</span><i aria-hidden="true"></i><b${alvo}>${esc(numero)}</b></li>`;
}
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: unknown): string {
  const id = esc(bloco.id);
  const classe = ['secao', 'subsecao', 'subsubsecao'].includes(bloco.tipo ?? '')
    ? `sumario-${bloco.tipo}` : 'sumario-capitulo';
  const semNumero = numero ? '' : ' sumario-sem-numero';
  return `<li class="${classe}${semNumero}" data-ref-id="${id}">`
    + `<span class="sumario-numero">${esc(numero)}</span>`
    + `<span class="sumario-titulo">${esc(titulo)}</span>`
    + '<i aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}
function htmlCodigoLista(valor: unknown, campo: string): string {
  if (campo !== 'simbolos') return esc(valor);
  try {
    // Scan the source directly so only valid inline/display math is rendered.
    const regex = new RegExp('\\$\\$([\\s\\S]+?)\\$\\$|\\$([^$\\n]+?)\\$', 'gu');
    let saida = '';
    let ultimo = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(String(valor ?? ''))) !== null) {
      saida += esc(String(valor).slice(ultimo, match.index));
      saida += htmlMatematica(match[1] || match[2], { exibicao: !!match[1] });
      ultimo = regex.lastIndex;
    }
    return saida + esc(String(valor ?? '').slice(ultimo));
  } catch {
    return esc(valor);
  }
}
function tabelaEditavelLista(id: unknown, campo: string, conteudo: unknown, dados: DadosIta = {}): string {
  const nome = campo === 'siglas' ? 'sigla' : 'símbolo';
  const linhasConteudo = String(conteudo || '').split(/\r?\n/u)
    .filter((linha) => linha.trim())
    .map((linha) => {
      const partes = linha.split(/\s*[—–]\s*|\s+-\s+/u);
      return [partes.shift() || '', partes.join(' — ') || ''];
    });
  if (!linhasConteudo.length) linhasConteudo.push(['', '']);
  const html = linhasConteudo.map(([codigo, descricao], indice) => (
    `<tr><td data-id="${esc(id)}" data-campo="${campo}.${indice}.codigo" aria-label="${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${htmlCodigoLista(codigo, campo)}</td>`
      + `<td data-id="${esc(id)}" data-campo="${campo}.${indice}.descricao" aria-label="Descrição do ${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${esc(descricao)}</td></tr>`
  )).join('');
  const larguraSimbolos = Math.min(50, Math.max(8, Number(dados.larguraColunaSimbolosMm) || 12.5));
  const fonteSiglas = Math.min(20, Math.max(8, Number(dados.tamanhoFonteSiglasPt) || 12));
  return `<table class="tabela-lista-sem-bordas ${campo}" style="--ita-largura-coluna-simbolos:${larguraSimbolos}mm;--ita-tamanho-fonte-siglas:${fonteSiglas}pt"><tbody>${html}</tbody></table>`
    + `<button type="button" class="pretextual-adicionar-linha-lista" data-pretextual-act="adicionar-linha-lista" data-id="${esc(id)}" data-campo-lista="${campo}">+ Adicionar ${nome}</button>`;
}
function linhas(textoMultilinha: unknown): string[] {
  return String(textoMultilinha ?? '').split(/\r?\n/u).map((linha) => linha.trim()).filter(Boolean);
}
function numeroSemTipo(valor: unknown, tipo: string, fallback: number): string {
  return String(valor || fallback).replace(new RegExp(`^${tipo}\\s+`, 'u'), '');
}
function emPagina(id: string, conteudo: string, classes = ''): PaginaIta {
  return {
    id, html: conteudo,
    paginaEspecial: { id, html: conteudo, classes, semFolio: ['capa', 'rosto', 'ficha'].includes(id) },
  };
}
function paginasDeLista(id: string, titulo: string, entradas: string[], classes = 'lista'): PaginaIta[] {
  return dividirListaIta({ entradas, titulo, classes }).map((grupo, i) => {
    const indice = i + 1;
    const continuacao = indice > 1 ? ' (continuação)' : '';
    const sumarioContinua = classes === 'sumario' && indice > 1;
    const opcional = ['lista-figuras', 'lista-tabelas', 'lista-siglas', 'lista-simbolos'].includes(id);
    const cabecalho = sumarioContinua ? '' : `<h1>${esc(titulo + continuacao)}${opcional ? ' <span class="lista-opcional">(opcional)</span>' : ''}</h1>`;
    return emPagina(indice === 1 ? id : `${id}-${indice}`,
      `${cabecalho}<ul>${grupo.join('')}</ul>`,
      sumarioContinua ? `${classes} sumario-continuacao` : classes);
  });
}

export function temCoorientadorAtivo(dados: DadosIta = {}): boolean {
  if (typeof dados.temCoorientador === 'boolean') return dados.temCoorientador;
  return Boolean(dados.coorientador && String(dados.coorientador).trim());
}

export function paginaOpcionalAtiva(dados: DadosIta = {}, chave: string): boolean {
  const prop = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
  if (typeof dados[prop] === 'boolean') return dados[prop];
  return true;
}

export const LISTAS_OPCIONAIS_ITA = [
  { chave: 'listaFiguras', id: 'lista-figuras', titulo: 'Lista de Figuras', classes: 'lista' },
  { chave: 'listaTabelas', id: 'lista-tabelas', titulo: 'Lista de Tabelas', classes: 'lista' },
  { chave: 'listaSiglas', id: 'lista-siglas', titulo: 'Lista de Abreviaturas e Siglas', classes: 'lista siglas' },
  { chave: 'listaSimbolos', id: 'lista-simbolos', titulo: 'Lista de Símbolos', classes: 'lista siglas simbolos' },
];

export const PAGINAS_POS_TEXTUAIS_ITA = [
  { chave: 'apendices', titulo: 'Apêndices', singular: 'Apêndice', tituloCampo: 'tituloApendices', campo: 'apendices' },
  { chave: 'anexos', titulo: 'Anexos', singular: 'Anexo', tituloCampo: 'tituloAnexos', campo: 'anexos' },
  { chave: 'glossario', titulo: 'Glossário', singular: 'Glossário', tituloCampo: 'tituloGlossario', campo: 'glossario' },
];

/** Seções pós-textuais opcionais do TG ITA; Referências são obrigatórias. */
export function gerarPaginasPosTextuaisIta({ id = '', dados = {} }: { id?: string; dados?: DadosIta } = {}) {
  return PAGINAS_POS_TEXTUAIS_ITA
    .filter(({ chave }) => dados[`tem${chave[0].toUpperCase()}${chave.slice(1)}`] === true)
    .map(({ chave, titulo, singular, tituloCampo, campo }) => {
      const tituloPagina = texto(dados[tituloCampo]) || titulo;
      return {
        id: `__${chave}`,
        titulo: tituloPagina,
        singular,
        tituloCampo,
        textoTitulo: String(dados[tituloCampo] || ''),
        campo,
        texto: String(dados[campo] || ''),
        blocoId: id,
      };
    });
}

/** Id da folha de registro no paginador (a última folha, fora da numeração). */
export const PAGINA_FOLHA_REGISTRO_ITA = '__registro';

/**
 * A Folha de Registro do Documento é a última folha do TG: obrigatória na versão
 * final (é o que o modelo do ITA diz), fora da numeração e do sumário. Nasce
 * junto com o bloco de páginas pré-textuais de quem tem o perfil TG ITA; o
 * interruptor `temFolhaRegistro` do inspetor desliga enquanto o trabalho é
 * rascunho. Devolve `null` quando desligada.
 */
export function folhaRegistroAtiva(dados: DadosIta = {}): boolean {
  return dados.temFolhaRegistro !== false;
}

export function paginaFolhaRegistroIta({ id = '', dados = {} }: { id?: string; dados?: DadosIta } = {}): PaginaIta | null {
  if (!folhaRegistroAtiva(dados)) return null;
  const ed: EditorFolha = (campo, valor, placeholder, opcoes) => editavel(id, campo, valor, placeholder, opcoes as OpcoesEditavel);
  const pagina = emPagina(PAGINA_FOLHA_REGISTRO_ITA,
    htmlFolhaRegistroIta({ id, dados, ed }), 'folha-registro-pagina');
  // Sem fólio: o formulário é preenchido pela Biblioteca e não conta na
  // numeração (as outras folhas sem fólio são capa, rosto e ficha).
  pagina.paginaEspecial!.semFolio = true;
  // O `titulo` é o que a folha usa como `data-nome` (e a lista de blocos e a
  // navegação leem dali): sem ele a última folha apareceria como "Páginas
  // pré-textuais · TG ITA", que é o rótulo do bloco inteiro.
  pagina.paginaEspecial!.titulo = 'Folha de Registro do Documento';
  pagina.titulo = 'Folha de Registro do Documento';
  pagina.blocoId = id;
  return pagina;
}

export function listaOpcionalAtiva(dados: DadosIta, chave: string, entradas: string[] = []): boolean {
  const prop = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
  return typeof dados[prop] === 'boolean' ? dados[prop] : entradas.length > 0;
}

export function entradasListasIta({ blocks = [], dados = {}, numeros = new Map() }: {
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
} = {}): { listaFiguras: string[]; listaTabelas: string[]; listaSiglas: string[]; listaSimbolos: string[]; [chave: string]: string[] } {
  const figuras: string[] = [];
  const tabelas: string[] = [];
  for (const bloco of blocks) {
    if (bloco.tipo === 'figura') {
      const legenda = texto(bloco.dados?.legenda);
      const imagem = texto(bloco.dados?.imagem);
      const legendaDeExemplo = ['O que o desenho mostra.', 'O desenho à esquerda.'].includes(legenda);
      if (imagem || (legenda && !legendaDeExemplo)) figuras.push(item(`Figura ${numeroSemTipo(numeros.get(bloco.id ?? ''), 'Figura', figuras.length + 1)} - ${legenda || 'sem legenda'}`, '', bloco.id));
    } else if (bloco.tipo === 'equacao' && normalizarFigura(bloco.dados?.figura)) {
      figuras.push(item(`Figura ${numeroSemTipo(numeros.get(bloco.id ?? ''), 'Figura', figuras.length + 1)} - ${texto(bloco.dados?.legenda) || 'gráfico da equação'}`, '', bloco.id));
    } else if (bloco.tipo === 'tabela') {
      const legenda = texto(bloco.dados?.legenda);
      if (legenda) tabelas.push(item(`Tabela ${numeroSemTipo(numeros.get(bloco.id ?? ''), 'Tabela', tabelas.length + 1)} - ${legenda}`, '', bloco.id));
    } else if (bloco.tipo === 'prancha') {
      if (numeros.has(bloco.id ?? '')) {
        figuras.push(item(`${numeros.get(bloco.id ?? '')} - ${tituloDaFiguraComposta(bloco.dados as Parameters<typeof tituloDaFiguraComposta>[0]) || 'sem legenda'}`, '', bloco.id));
        continue;
      }
      for (const linha of (bloco.dados?.linhas as Array<{ id?: string; figura?: { legendaFigura?: unknown; imagem?: unknown } | null }> | undefined) || []) {
        const legenda = texto(linha.figura?.legendaFigura);
        const imagem = texto(linha.figura?.imagem);
        if (linha.figura && (imagem || (legenda && !['O desenho à esquerda.', 'O que o desenho mostra.'].includes(legenda)))) {
          figuras.push(item(`Figura ${numeroSemTipo(numeros.get(`${bloco.id}:${linha.id}:figura`), 'Figura', figuras.length + 1)} - ${legenda || 'sem legenda'}`, '', bloco.id));
        }
      }
    }
  }
  const siglas = linhas(dados.siglas).map((linha) => {
    const [codigo, ...descricao] = linha.split(/[—–-]/u);
    return `<li><b>${esc(codigo.trim())}</b><span>${esc(descricao.join('—').trim())}</span></li>`;
  });
  const simbolos = linhas(dados.simbolos).map((linha) => {
    const [codigo, ...descricao] = linha.split(/[—–-]/u);
    return `<li><b>${esc(codigo.trim())}</b><span>${esc(descricao.join('—').trim())}</span></li>`;
  });

  return { listaFiguras: figuras, listaTabelas: tabelas, listaSiglas: siglas, listaSimbolos: simbolos };
}

/** Gera em cada composição as folhas iniciais usando os dados atuais do trabalho. */
export function gerarPaginasPretextuaisIta({ id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = false }: {
  id?: string;
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
} = {}): PaginaIta[] {
  const autores = normalizarAutores(dados);
  const ed: EditorFolha = (campo, valor, placeholder, opcoes) => editavel(id, campo, valor, placeholder, opcoes as OpcoesEditavel);
  const temCoorientador = temCoorientadorAtivo(dados);
  const iniciais = htmlFolhasIniciaisIta({
    id, autores, dados, ed,
    autoresHTML: autoresEditaveis(id, autores),
    autoresCapaHTML: autoresEditaveis(id, autores, { controles: true }),
    temCoorientador,
  });

  const temDedicatoria = paginaOpcionalAtiva(dados, 'dedicatoria');
  const temAgradecimentos = paginaOpcionalAtiva(dados, 'agradecimentos');
  const temEpigrafe = paginaOpcionalAtiva(dados, 'epigrafe');

  const btnOcultar = (act: string, rotulo: string): string => (
    `<button type="button" class="pretextual-ocultar-pagina" data-pretextual-act="${esc(act)}" data-id="${esc(id)}" aria-label="Ocultar ${rotulo}">Ocultar página</button>`
  );

  const paginas: PaginaIta[] = [
    emPagina('capa', iniciais.capa, `capa autores-${autores.length}`),
    emPagina('rosto', iniciais.rosto, `rosto autores-${autores.length}`),
    emPagina('ficha', iniciais.ficha, `ficha autores-${autores.length}`),
    emPagina('aprovacao', iniciais.aprovacao, 'aprovacao'),
  ];

  if (temDedicatoria) {
    paginas.push(emPagina('dedicatoria',
      `${btnOcultar('desativar-dedicatoria', 'dedicatória')}<p>${ed('dedicatoria', String(dados.dedicatoria ?? ''), 'Dedicatória — opcional', { tag: 'span' })}</p>`,
      'dedicatoria'));
  }
  if (temAgradecimentos) {
    paginas.push(emPagina('agradecimentos',
      `${btnOcultar('desativar-agradecimentos', 'agradecimentos')}<h1>Agradecimentos</h1><p>${ed('agradecimentos', String(dados.agradecimentos ?? ''), 'Agradecimentos — escreva aqui o texto.')}</p>`,
      'agradecimentos'));
  }
  if (temEpigrafe) {
    paginas.push(emPagina('epigrafe',
      `${btnOcultar('desativar-epigrafe', 'epígrafe')}<blockquote>${ed('epigrafe', String(dados.epigrafe ?? ''), 'Epígrafe — opcional')}<cite>${ed('autorEpigrafe', String(dados.autorEpigrafe ?? ''), 'Autor da citação', { unica: true })}</cite></blockquote>`,
      'epigrafe'));
  }

  registrarDiagnostico('pretextual', 'contagem-folhas', {
    qtdAntesResumo: paginas.length,
    temDedicatoria,
    temAgradecimentos,
    temEpigrafe,
  });

  paginas.push(
    emPagina('resumo', `<h1>Resumo</h1><p>${ed('resumo', String(dados.resumo ?? ''), 'Escreva aqui o resumo do trabalho.')}</p><p><b>Palavras-chave:</b> ${ed('palavrasChave', String(dados.palavrasChave ?? ''), 'palavra-chave 1. palavra-chave 2.')}</p>`, 'resumo'),
    emPagina('abstract', `<h1>Abstract</h1><p>${ed('abstract', String(dados.abstract ?? ''), 'Write the abstract here.')}</p><p><b>Keywords:</b> ${ed('keywords', String(dados.keywords ?? ''), 'keyword 1. keyword 2.')}</p>`, 'abstract'),
  );

  const listas = entradasListasIta({ blocks, dados, numeros });
  for (const lista of LISTAS_OPCIONAIS_ITA) {
    const entradas = listas[lista.chave];
    if (!listaOpcionalAtiva(dados, lista.chave, entradas)) continue;
    if (lista.chave === 'listaSiglas' || lista.chave === 'listaSimbolos') {
      const campo = lista.chave === 'listaSiglas' ? 'siglas' : 'simbolos';
      const tabela = tabelaEditavelLista(id, campo, dados[campo], dados);
      paginas.push(emPagina(lista.id, `<h1>${esc(lista.titulo)} <span class="lista-opcional">(opcional)</span></h1>${tabela}`, lista.classes));
    } else if (entradas.length) {
      paginas.push(...paginasDeLista(lista.id, lista.titulo, entradas, lista.classes));
    } else {
      paginas.push(emPagina(lista.id, `<h1>${esc(lista.titulo)}</h1>`, lista.classes));
    }
  }

  const sumario = blocks.filter((bloco) => ['capitulo', 'secao', 'subsecao', 'subsubsecao'].includes(bloco.tipo ?? ''));
  const entradasSumario = sumario.map((bloco) => {
    const nome = texto(bloco.dados?.titulo) || 'Sem título';
    const numero = numeros.get(bloco.id ?? '') || '';
    return itemSumario(bloco, numero, nome);
  });
  if (temReferencias) entradasSumario.push(itemSumario({ id: '__referencias', tipo: 'referencia' }, '', 'Referências'));
  for (const pagina of gerarPaginasPosTextuaisIta({ id, dados })) {
    entradasSumario.push(itemSumario({ id: pagina.id, tipo: 'pos-textual' }, '', pagina.titulo));
  }
  const entradas = entradasSumario.length ? entradasSumario
    : ['<li class="sumario-vazio"><span>O sumário será preenchido conforme você adicionar capítulos e seções.</span></li>'];
  paginas.push(...paginasDeLista('sumario', 'Sumário', entradas, 'sumario'));
  registrarDiagnostico('pretextual', 'paginas-geradas', {
    total: paginas.length,
    ids: paginas.map((p) => p.id),
  });
  return paginas;
}

export function atualizarPaginasReferenciadas(paginas: PaginaIta[], { numeroImpresso = false }: { numeroImpresso?: boolean } = {}): Map<string, unknown> {
  const paginaVisivel = (pagina: PaginaIta): unknown => numeroImpresso ? (pagina.numeroImpresso ?? pagina.numero) : pagina.numero;
  const porBloco = new Map<string, unknown>();
  for (const pagina of paginas) {
    if (pagina.capituloId && !porBloco.has(pagina.capituloId)) {
      porBloco.set(pagina.capituloId, paginaVisivel(pagina));
    }
    for (const coluna of [pagina.nota, pagina.texto]) {
      for (const { f } of coluna?.itens || []) if (!porBloco.has(f.id)) porBloco.set(f.id, paginaVisivel(pagina));
    }
    if (pagina.prancha?.origemId) porBloco.set(pagina.prancha.origemId, paginaVisivel(pagina));
  }
  const totalFolhas = paginas.length;
  for (const pagina of paginas) {
    if (!pagina.paginaEspecial) continue;
    if (pagina.paginaEspecial.id?.startsWith('__')) {
      porBloco.set(pagina.paginaEspecial.id, paginaVisivel(pagina));
    }
  }
  for (const pagina of paginas) {
    if (!pagina.paginaEspecial) continue;
    pagina.paginaEspecial.html = pagina.paginaEspecial.html.replace(
      /<b data-ref-page="([^"]+)"><\/b>/gu,
      (_marcacao, id: string) => `<b data-ref-page="${id}">${esc(porBloco.get(id) || '')}</b>`,
    );
    if (totalFolhas > 0) {
      pagina.paginaEspecial.html = pagina.paginaEspecial.html.replace(
        /(data-campo="folhas"[^>]*)>(\s*<\/span>)/gu,
        (_match, p1: string, p2: string) => `${p1.replace(/\s+data-pretextual-pendente="true"/gu, '')}>${totalFolhas}${p2}`,
      );
      // A Folha de Registro é a última folha e pede o total SEM se contar
      // (campo 4 do formulário): o `-1` é ela mesma.
      pagina.paginaEspecial.html = pagina.paginaEspecial.html.replace(
        /(data-campo="paginasRegistro"[^>]*)>(\s*<\/span>)/gu,
        (_match, p1: string, p2: string) => `${p1.replace(/\s+data-pretextual-pendente="true"/gu, '')}>${Math.max(0, totalFolhas - 1)}${p2}`,
      );
    }
  }
  return porBloco;
}

export const defaultsPretextuaisIta = {
  autores: [''], titulo: '', curso: '', ano: String(new Date().getFullYear()), orientador: '', coorientador: '',
  orientadorGenero: 'masculino', orientadorTitulacao: '',
  coorientadorGenero: 'masculino', coorientadorTitulacao: '',
  temCoorientador: false,
  temDedicatoria: true,
  temAgradecimentos: true,
  temEpigrafe: true,
  dataAprovacao: '',
  dedicatoria: '', agradecimentos: '', epigrafe: '', autorEpigrafe: '', resumo: '',
  palavrasChave: '', abstract: '', keywords: '', siglas: '', simbolos: '',
  larguraColunaSimbolosMm: 12.5, tamanhoFonteSiglasPt: 12,
  temApendices: false, tituloApendices: '', apendices: '',
  temAnexos: false, tituloAnexos: '', anexos: '',
  temGlossario: false, tituloGlossario: '', glossario: '',
  // A Folha de Registro é obrigatória na versão final do TG: nasce ligada.
  temFolhaRegistro: true, paginasRegistro: '', registroNacional: '', registroSigilo: '',
};

export const CURSOS_ITA = Object.freeze([
  'Curso de Engenharia Aeronáutica',
  'Curso de Engenharia Aeroespacial',
  'Curso de Engenharia Eletrônica',
  'Curso de Engenharia Mecânica-Aeronáutica',
  'Curso de Engenharia Civil-Aeronáutica',
  'Curso de Engenharia de Computação',
]);
