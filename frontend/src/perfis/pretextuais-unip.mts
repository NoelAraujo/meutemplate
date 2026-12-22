// filepath: frontend/src/perfis/pretextuais-unip.mts
import { apresentacaoOrientador } from './orientacao-ita.mts';
import type { DadosOrientacaoIta, GeneroOrientacao } from './orientacao-ita.mts';
import { htmlMatematica } from '../matematica.ts';
import { normalizarAutores } from './pretextuais-ita.mts';
import { formatarNomeReferencia } from './pretextuais-ita-folhas.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { autoresEditaveis as autoresEditaveisComum, editavel as editavelComum, esc, htmlCodigoLista as htmlCodigoListaComum, texto } from './pretextuais-comum.mts';
import { atributosDaParte, classeDaParte, dividirTextoIta } from './texto-em-folhas-ita.mts';
import { dividirLinhasTabela } from './pretextuais-tabela-paginas.mts';
import { listaDeSiglasViva, listaDeSimbolosViva, larguraColunaSimbolosMm } from '../analise/siglas-revisao.mts';

/** Dados do bloco pré-textual UNIP. O schema é dinâmico; os campos de
 *  orientação têm tipo próprio porque `apresentacaoOrientador` os consome. */
export interface DadosPretextuaisUnip {
  [campo: string]: unknown;
  orientacaoPessoa?: 'orientador' | 'coorientador';
  orientadorGenero?: GeneroOrientacao;
  coorientadorGenero?: GeneroOrientacao;
  orientadorTitulacao?: string;
  coorientadorTitulacao?: string;
}

/** Linha (célula) de uma prancha, como o perfil UNIP a consulta. */
interface LinhaPranchaPretextual {
  id?: string;
  figura?: { imagem?: unknown };
}

/** Referência pós-textual gravada nos dados de um bloco. */
interface PosTextualUnip {
  marcador?: unknown;
  tipoElemento?: string;
  letra?: unknown;
  grupo?: string;
  campo?: string;
}

/** Bloco do documento consultado pelo perfil (só o que este módulo lê). */
export interface BlocoPretextual {
  id: string;
  tipo: string;
  dados?: {
    [campo: string]: unknown;
    linhas?: LinhaPranchaPretextual[];
    _posTextual?: PosTextualUnip;
  };
}

/** Uma folha pré-textual gerada para o paginador. */
interface PaginaPretextualUnip {
  id: string;
  paginaEspecial: {
    id: string;
    titulo: string;
    html: string;
    classes: string;
    blocoId: string;
    semFolio: boolean;
    contaFolha: boolean;
    paridadeAlvo: string;
  };
}

/** Um elemento pós-textual (apêndice/anexo) descrito para a lista e o sumário. */
export interface PaginaPosTextualUnip {
  id: string;
  grupo: string;
  letra: string;
  tipoElemento: string;
  titulo: string;
  tituloCampo: string;
  campo: string;
  textoTitulo: string;
  texto: string;
  blocoId: string;
  tituloDireto: boolean;
}

interface OpcoesPaginasUnip {
  id?: string;
  blocks?: BlocoPretextual[];
  dados?: DadosPretextuaisUnip;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
}

interface OpcoesPosTextuaisUnip {
  id?: string;
  dados?: DadosPretextuaisUnip;
  blocos?: BlocoPretextual[];
  incluirDesativados?: boolean;
}

const CAMPOS_COM_ITALICO = new Set(['resumo', 'abstract', 'agradecimentos', 'dedicatoria']);

function editavel(id: string, campo: string, valor: unknown, dica: string, tag = 'span', atributos = ''): string {
  return editavelComum(id, campo, valor, dica, {
    tag,
    atributos,
    aceitaItalico: true,
    camposComItalico: CAMPOS_COM_ITALICO,
    dicaNoTitulo: false,
    placeholderAntesDoPendente: true,
  });
}

function campoPalavrasChave(id: string, campo: string, valor: unknown, dica: string): string {
  return editavel(id, campo, valor, dica)
    .replace('class="pretextual-editavel"', 'class="pretextual-editavel unip-campo-palavras-chave" data-pretextual-uma-linha="true" aria-label="Palavras-chave; clique para editar"');
}

function pagina(id: string, blocoId: string, html: string, classes = '', paridadeAlvo?: string): PaginaPretextualUnip {
  return {
    id,
    paginaEspecial: {
      id, titulo: `TCC UNIP · ${id}`, html, classes, blocoId,
      semFolio: true,
      contaFolha: !['capa', 'ficha-catalografica'].includes(id),
      paridadeAlvo: paridadeAlvo ?? (id === 'ficha-catalografica' ? 'par' : 'impar'),
    },
  };
}

/** Uma entrada de lista/sumário da UNIP: indicativo (opcional) e texto. */
interface EntradaListaUnip { numero?: string; texto: string; ref?: string }

/**
 * Uma linha de lista no desenho que o template oficial da UNIP compila:
 * indicativo em coluna própria, texto, PONTILHADO e página à direita.
 *
 * As classes são as que o `tcc-unip.css` já estilizava (`.unip-lista-numero`
 * com 5 em de coluna, `.unip-pontilhado` de pontilhado, `.unip-lista-pagina`) e
 * que o gerador NÃO emitia — sem elas não havia pontilhado nenhum, que é o
 * `\cftdotfill` do `configurações.tex` (l.51).
 *
 * Medido no `main.pdf` compilado do próprio template (com a Liberation Sans no
 * lugar da Arial, que não existe nesta máquina — as larguras são as mesmas):
 *   sumário  p.13 — indicativo em 30,00 mm, título em 36,32 mm, página em 185,31;
 *   lista    p.7  — "Figura 1." em 36,33 mm, título em 57,41 mm, página em 185,32.
 * A coluna do indicativo tem 5 em (21,1 mm) e as ENTRADAS da lista começam 1,5 em
 * (6,35 mm) depois da mancha — o sumário começa na mancha, porque o
 * `configurações.tex` zera `\cftsecindent` para todos os níveis e não mexe nos
 * recuos de figura e tabela.
 */
function linhaLista(entrada: EntradaListaUnip, ref = ''): string {
  const alvo = ref ? ` data-ref-id="${esc(ref)}"` : '';
  const destino = ref ? ` data-ref-page="${esc(ref)}"` : '';
  const numero = entrada.numero
    ? `<span class="unip-lista-numero">${esc(entrada.numero)}</span>` : '';
  return `<li${alvo}>${numero}<span class="unip-lista-texto">${esc(entrada.texto)}</span>`
    + '<i class="unip-pontilhado" aria-hidden="true"></i>'
    + `<b class="unip-lista-pagina"${destino}></b></li>`;
}

/** Itens da primeira folha (com o título) e das seguintes, fora do navegador. */
const ITENS_LISTA_PRIMEIRA = 28;
const ITENS_LISTA_SEGUINTE = 32;

/**
 * Parte a lista pela altura real da mancha. Sem navegador, usa um teto
 * conservador: a folha com título cabe ~30 linhas de 21,67 pt em 247 mm, e
 * a continuação um pouco mais. O guia (3.2.1.14) conclui o sumário no verso.
 */
function gruposLista(linhasHtml: string[], classesUl: string, titulo: string): string[][] {
  const fallback = (): string[][] => {
    const grupos: string[][] = [];
    if (!linhasHtml.length) return grupos;
    grupos.push(linhasHtml.slice(0, ITENS_LISTA_PRIMEIRA));
    for (let i = ITENS_LISTA_PRIMEIRA; i < linhasHtml.length; i += ITENS_LISTA_SEGUINTE) {
      grupos.push(linhasHtml.slice(i, i + ITENS_LISTA_SEGUINTE));
    }
    return grupos;
  };
  if (typeof globalThis.document?.body?.append !== 'function') return fallback();
  const papel = document.createElement('section');
  papel.className = 'papel papel-pretextual';
  papel.style.cssText = 'position:fixed;left:-10000px;top:0;';
  const article = document.createElement('article');
  article.className = 'pagina-pretextual unip-lista-pagina';
  const heading = document.createElement('h1');
  heading.className = 'unip-lista-titulo';
  heading.textContent = titulo;
  const lista = document.createElement('ul');
  lista.className = classesUl;
  article.append(heading, lista);
  papel.append(article);
  document.body.append(papel);
  try {
    const caixa = papel.getBoundingClientRect();
    if (caixa.height < 100) return fallback();
    const fim = caixa.bottom - 20 * 96 / 25.4;
    const grupos: string[][] = [[]];
    for (const entrada of linhasHtml) {
      lista.insertAdjacentHTML('beforeend', entrada);
      if (lista.getBoundingClientRect().bottom > fim + .5 && grupos.at(-1)!.length) {
        lista.replaceChildren();
        heading.remove();
        grupos.push([]);
        lista.insertAdjacentHTML('beforeend', entrada);
      }
      grupos.at(-1)!.push(entrada);
    }
    return grupos;
  } finally {
    papel.remove();
  }
}

function paginasLista(
  id: string,
  titulo: string,
  linhas: EntradaListaUnip[],
  classesUl = 'unip-lista',
): PaginaPretextualUnip[] {
  if (!linhas.length) return [];
  const linhasHtml = linhas.map((linha) => linhaLista(linha, linha.ref));
  return gruposLista(linhasHtml, classesUl, titulo).map((grupo, i) => pagina(
    i === 0 ? id : `${id}-${i + 1}`,
    '',
    `${i === 0 ? `<h1 class="unip-lista-titulo">${esc(titulo)}</h1>` : ''}<ul class="${classesUl}">${grupo.join('')}</ul>`,
    i === 0 ? 'unip-lista-pagina' : 'unip-lista-pagina unip-lista-continuacao',
    i === 0 ? undefined : 'qualquer',
  ));
}

/** Descrição de sigla/símbolo/errata: `$…$` vira matemática renderizada (como o código ao lado). */
function htmlDescricaoLista(valor: unknown): string {
  try {
    return htmlCodigoListaComum(valor, 'simbolos', htmlMatematica);
  } catch {
    return esc(valor);
  }
}
function htmlCodigoLista(valor: unknown, campo: string): string {
  return htmlCodigoListaComum(valor, campo, htmlMatematica);
}

interface TabelaListaUnip { nome: string; linhas: string[]; classeTabela: string; estilo: string; botao: string }
function linhasDaTabelaListaUnip(id: string, campo: string, conteudo: unknown, somenteLeitura = false, larguraSimbolosMm = 18): TabelaListaUnip {
  const nome = campo === 'siglas' ? 'sigla' : campo === 'abreviaturas' ? 'abreviatura' : campo === 'errata' ? 'correção' : 'símbolo';
  const itens = String(conteudo || '').split(/\r?\n/u).filter((linha) => linha.trim()).map((linha) => {
    const partes = linha.split(/\s*[—–]\s*|\s+-\s+/u);
    return [partes.shift() || '', partes.join(' — ') || ''];
  });
  if (!itens.length) itens.push(['', '']);
  const linhas = itens.map(([codigo, descricao], indice) => somenteLeitura
    ? `<tr><td>${htmlCodigoLista(codigo, campo)}</td><td>${htmlDescricaoLista(descricao)}</td></tr>`
    : `<tr>`
    + `<td data-id="${esc(id)}" data-campo="${campo}.${indice}.codigo" aria-label="${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${htmlCodigoLista(codigo, campo)}</td>`
    + `<td data-id="${esc(id)}" data-campo="${campo}.${indice}.descricao" aria-label="Descrição de ${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${htmlDescricaoLista(descricao)}</td>`
    + '</tr>');
  return {
    nome, linhas, classeTabela: `tabela-lista-unip ${campo}`,
    estilo: campo === 'simbolos' ? `--unip-largura-simbolos:${larguraSimbolosMm}mm` : '',
    botao: somenteLeitura ? '' : `<button type="button" class="pretextual-adicionar-linha-lista" data-pretextual-act="adicionar-linha-lista" data-id="${esc(id)}" data-campo-lista="${campo}">+ Adicionar ${nome}</button>`,
  };
}

function tabelaListaEditavel(id: string, campo: string, conteudo: unknown): string {
  const t = linhasDaTabelaListaUnip(id, campo, conteudo);
  return `<table class="${t.classeTabela}"><tbody>${t.linhas.join('')}</tbody></table>${t.botao}`;
}

/** Abreviaturas, siglas e símbolos em quantas folhas forem precisas. */
function paginasTabelaListaUnip(id: string, chave: string, titulo: string, conteudo: unknown, somenteLeitura = false, larguraSimbolosMm = 18): PaginaPretextualUnip[] {
  const t = linhasDaTabelaListaUnip(id, chave, conteudo, somenteLeitura, larguraSimbolosMm);
  const estiloTabela = t.estilo ? ` style="${t.estilo}"` : '';
  const cabecalho = `<h1>${titulo}</h1>`;
  const grupos = dividirLinhasTabela({
    linhas: t.linhas, classesArtigo: 'unip-lista-pagina unip-lista-textual', classeTabela: t.classeTabela,
    htmlTitulo: cabecalho,
  });
  return grupos.map((grupo, i) => pagina(
    i === 0 ? `lista-de-${chave}` : `lista-de-${chave}-${i + 1}`, id,
    `${i === 0 ? cabecalho : ''}<div class="unip-lista-editavel"><table class="${t.classeTabela}"${estiloTabela}><tbody>${grupo.join('')}</tbody></table>${i === grupos.length - 1 ? t.botao : ''}</div>`,
    i === 0 ? 'unip-lista-pagina unip-lista-textual' : 'unip-lista-pagina unip-lista-textual unip-lista-continuacao',
    i === 0 ? undefined : 'qualquer',
  ));
}

function autoresEditaveis(id: string, dados: DadosPretextuaisUnip, { controles = false }: { controles?: boolean } = {}): string {
  const autores = normalizarAutores(dados) as string[];
  return autoresEditaveisComum(id, autores, {
    controles,
    campo: { unica: false, dicaNoTitulo: false, placeholderAntesDoPendente: true },
  });
}

const INSTITUTOS_UNIP = [
  {
    nome: 'Instituto de Ciência Exatas e Tecnologia',
    cursos: ['Análise e Desenvolvimento de Sistemas', 'Arquitetura e Urbanismo', 'Automação Industrial',
      'Ciência da Computação', 'Design de Interiores', 'Engenharia', 'Engenharia Aeronáutica',
      'Engenharia Civil', 'Engenharia da Computação', 'Engenharia de Controle e Automação (Mecatrônica)',
      'Engenharia de Petróleo', 'Engenharia de Produção', 'Engenharia de Produção Mecânica',
      'Engenharia Elétrica (Eletrônica)', 'Engenharia Elétrica (Eletrotécnica)', 'Engenharia Mecânica',
      'Gestão da Tecnologia da Informação', 'Matemática', 'Redes de Computadores', 'Sistemas de Informação'],
  },
  {
    nome: 'Instituto de Ciências da Saúde',
    cursos: ['Biomedicina', 'Ciências Biológicas', 'Ciências Biológicas (Bacharelado)',
      'Ciências Biológicas (Licenciatura)', 'Educação Física (Graduação Plena)',
      'Educação Física (Licenciatura)', 'Enfermagem', 'Farmácia', 'Fisioterapia',
      'Medicina Veterinária', 'Nutrição', 'Odontologia', 'Radiologia'],
  },
  {
    nome: 'Instituto de Ciências Humanas',
    cursos: ['Design de Moda', 'Gastronomia', 'Pedagogia', 'Psicologia', 'Secretariado Executivo',
      'Serviço Social', 'Turismo'],
  },
  {
    nome: 'Instituto de Ciências Sociais e Comunicação',
    cursos: ['Administração', 'Ciências Contábeis', 'Ciências Econômicas', 'Comércio Exterior',
      'Comunicação Social(Jornalismo)', 'Comunicação Social(Publicidade e Propaganda)',
      'Design de Produto', 'Design Gráfico', 'Estética e Cosmética', 'Fotografia', 'Gestão Comercial',
      'Gestão da Qualidade', 'Gestão de Recursos Humanos', 'Gestão de Segurança Privada',
      'Gestão Financeira', 'Gestão Portuária', 'Jornalismo', 'Letras (Bach em Tradução Port/Inglês)',
      'Letras (Bacharelado) Tradutor e Interprete', 'Letras (Licenciatura em Português/Inglês)',
      'Logística', 'Marketing', 'Processos Gerenciais', 'Produção Audiovisual',
      'Propaganda e Marketing', 'Publicidade e Propaganda', 'Relações Internacionais'],
  },
  { nome: 'Instituto de Ciências Jurídicas', cursos: ['Direito'] },
];

function institutoDoCurso(curso: unknown): string {
  const normalizado = texto(curso).replace(/^Curso\s+de\s+/iu, '').toLocaleLowerCase('pt-BR');
  return INSTITUTOS_UNIP.find((instituto) => instituto.cursos.some(
    (nome) => nome.toLocaleLowerCase('pt-BR') === normalizado,
  ))?.nome || '';
}

function assuntoDaFicha(valor: unknown): string[] {
  return String(valor || '').split(/[;\n]/u).map((assunto) => assunto.trim().replace(/[.\s]+$/u, '')).filter(Boolean);
}

function fichaCatalografica(id: string, dados: DadosPretextuaisUnip, blocks: BlocoPretextual[]): string {
  const autores = (normalizarAutores(dados) as string[]).map((autor) => texto(autor)).filter(Boolean);
  const nomePrincipal = autores[0] ? formatarNomeReferencia(autores[0], { maiusculas: false }) : '';
  const autoresNoTitulo = autores.length > 3 ? `${autores.slice(0, 3).join('; ')} et al.` : autores.join('; ');
  const tituloComSubtitulo = [texto(dados.titulo), texto(dados.subtitulo)].filter(Boolean).join(': ');
  const curso = texto(dados.curso);
  const instituto = institutoDoCurso(curso);
  const cidade = texto(dados.cidade);
  const ano = texto(dados.ano);
  const orientador = texto(dados.orientador);
  const dadosOrientador: DadosOrientacaoIta = { ...dados, orientacaoPessoa: 'orientador' };
  const orientacao = apresentacaoOrientador(dadosOrientador);
  const tituloOrientador = orientacao.titulo.replace(/^Profa\./u, 'Prof.ª').replace(/^Profa\s/u, 'Prof.ª ');
  const designacaoOrientador = orientacao.papel.toLocaleLowerCase('pt-BR');
  const assuntos = assuntoDaFicha(dados.fichaAssuntos || dados.palavrasChave);
  const temIlustracao = blocks.some((bloco) => (
    (bloco.tipo === 'figura' && Boolean(texto(bloco.dados?.imagem)))
    || (bloco.tipo === 'equacao' && Boolean(bloco.dados?.figura))
    || (bloco.tipo === 'prancha' && (bloco.dados?.linhas || []).some((linha) => Boolean(linha.figura?.imagem)))
  ));
  const natureza = `Trabalho de Conclusão de Curso (Graduação) apresentado ao${instituto ? ` ${instituto} da` : ''} Universidade Paulista${cidade ? `, ${cidade}` : ''}${ano ? `, ${ano}` : ''}.`;
  const referenciaOrientador = orientador
    ? `${formatarNomeReferencia(orientador, { maiusculas: false })} (${designacaoOrientador})`
    : '';
  const indiceOrientador = referenciaOrientador ? ` I. ${referenciaOrientador}.` : '';
  const indiceCoorientador = dados.temCoorientador && texto(dados.coorientador)
    ? ` II. ${formatarNomeReferencia(dados.coorientador, { maiusculas: false })} (coorientador).` : '';
  const indiceTitulo = `${referenciaOrientador ? (indiceCoorientador ? ' III.' : ' II.') : ' I.'} Título.`;
  const assuntosHtml = assuntos.length
    ? assuntos.map((assunto, i) => `${i + 1}. ${esc(assunto)}.`).join(' ')
    : `<span class="pretextual-editavel" data-id="${esc(id)}" data-campo="fichaAssuntos" data-pretextual-direct="true" data-placeholder="Assuntos separados por ponto e vírgula" contenteditable="true" spellcheck="false"></span>`;
  const dadosArea = texto(dados.fichaAreaConcentracao);
  const areaHtml = `<span class="pretextual-editavel" data-id="${esc(id)}" data-campo="fichaAreaConcentracao" data-pretextual-direct="true"${dadosArea ? '' : ' data-placeholder="Área de concentração"'} contenteditable="true" spellcheck="false">${esc(dadosArea)}</span>`;
  const creditos = 'Elaborada pelo Sistema de Geração Automática de Ficha Catalográfica da Universidade Paulista com os dados fornecidos pelo(a) autor(a).';
  return '<div class="unip-ficha-catalografica">'
    + '<div class="unip-ficha-cabecalho">CIP - Catalogação na Publicação</div>'
    + '<div class="unip-ficha-quadro">'
    + `<p class="unip-ficha-autor">${esc(nomePrincipal)}.</p>`
    + `<p class="unip-ficha-obra"><span data-id="${esc(id)}" data-campo="titulo" data-pretextual-direct="true" contenteditable="true" spellcheck="false">${esc(tituloComSubtitulo)}</span>${autoresNoTitulo ? ` / ${esc(autoresNoTitulo)}` : ''}${ano ? `. – ${esc(ano)}.` : '.'}</p>`
    + `<p class="unip-ficha-extensao"><span data-id="${esc(id)}" data-campo="folhas"></span> f.${temIlustracao ? ' : il.' : ''}</p>`
    + `<p class="unip-ficha-natureza">${esc(natureza)}</p>`
    + `<p class="unip-ficha-area">Área de Concentração: ${areaHtml}.</p>`
    + (orientador ? `<p class="unip-ficha-orientador">${esc(orientacao.papel)}: ${esc(tituloOrientador ? `${tituloOrientador} ` : '')}${esc(orientador)}.</p>` : '')
    + `<p class="unip-ficha-assuntos">${assuntosHtml}${indiceOrientador}${indiceCoorientador}${indiceTitulo}</p>`
    + '</div>'
    + `<div class="unip-ficha-creditos">${esc(creditos)}</div>`
    + '</div>';
}

export function gerarPaginasPretextuaisUnip({ id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = true }: OpcoesPaginasUnip = {}): PaginaPretextualUnip[] {
  const ed = (campo: string, dica: string, tag = 'span') => editavel(id, campo, dados[campo], dica, tag);
  const orientacao = (pessoa: 'orientador' | 'coorientador') => {
    const info = apresentacaoOrientador({ ...dados, orientacaoPessoa: pessoa });
    const nome = pessoa === 'coorientador' ? 'coorientador' : 'orientador';
    const tratamento = info.titulo ? `${info.titulo} ` : '';
    return `${info.papel}: ${tratamento}${ed(nome, `Nome do(a) ${nome}`)}`;
  };
  const temCoorientador = typeof dados.temCoorientador === 'boolean'
    ? dados.temCoorientador : Boolean(texto(dados.coorientador));
  const coorientacaoAcao = temCoorientador
    ? `<button type="button" class="pretextual-remover-coorientador" data-pretextual-act="remover-coorientador" data-id="${esc(id)}" aria-label="Remover coorientador(a)">×</button>`
    : `<button type="button" class="pretextual-adicionar-coorientador" data-pretextual-act="adicionar-coorientador" data-id="${esc(id)}">+ Adicionar coorientador(a)</button>`;
  const grausGraduacao: Record<string, string> = {
    bacharelado: 'bacharel',
    licenciatura: 'licenciado',
    tecnologia: 'tecnólogo',
  };
  const grauGraduacao = dados.grauGraduacao === 'outro'
    ? ed('tituloGraduacao', 'Informe o título')
    : (grausGraduacao[String(dados.grauGraduacao)] || 'graduação');
  const naturezaRosto = texto(dados.natureza) && !dados.grauGraduacao
    ? ed('natureza', 'Trabalho de conclusão de curso para obtenção do título de graduação em [curso] apresentado à Universidade Paulista – UNIP.', 'div')
    : `Trabalho de conclusão de curso para obtenção do título de ${grauGraduacao} em ${ed('curso', 'Selecione o curso no inspetor')} apresentado à Universidade Paulista – UNIP.`;
  const paginas: PaginaPretextualUnip[] = [
    pagina('capa', id,
      `<div class="unip-capa-instituicao">UNIVERSIDADE PAULISTA – UNIP</div>`
      + `<div class="unip-capa-autores">${autoresEditaveis(id, dados, { controles: true })}</div>`
      + `<div class="unip-capa-titulo"><strong>${ed('titulo', 'Título do trabalho')}</strong><span>${ed('subtitulo', 'Subtítulo, se houver')}</span></div>`
      + `<div class="unip-capa-local"><strong>${ed('cidade', 'Cidade')}</strong><span>${ed('ano', 'Ano')}</span></div>`, 'unip-capa'),
    pagina('folha-de-rosto', id,
      `<div class="unip-rosto-autores">${autoresEditaveis(id, dados)}</div>`
      + `<h1>${ed('titulo', 'Título do trabalho')}<small>${ed('subtitulo', 'Subtítulo, se houver')}</small></h1>`
      + `<div class="unip-rosto-natureza">${naturezaRosto}</div>`
      + `<div class="unip-rosto-orientacao">${orientacao('orientador')}`
      + `${temCoorientador ? `<br>${orientacao('coorientador')} ${coorientacaoAcao}` : `<br>${coorientacaoAcao}`}</div>`
      + `<div class="unip-rosto-local">${ed('cidade', 'Cidade')}<br>${ed('ano', 'Ano')}</div>`, 'unip-folha-rosto'),
    pagina('ficha-catalografica', id, fichaCatalografica(id, dados, blocks), 'unip-ficha'),
    // Errata "logo após a folha de rosto" (guia UNIP 3.2.1.3). A ficha fica no
    // VERSO da folha de rosto, então a errata vem depois dela.
    ...(dados.temErrata ? [pagina('errata', id,
      `<h1>ERRATA</h1><div class="unip-lista-editavel">${tabelaListaEditavel(id, 'errata', dados.errata)}</div>`,
      'unip-errata')] : []),
    pagina('folha-de-aprovacao', id,
      `<div class="unip-aprovacao-autores">${autoresEditaveis(id, dados)}</div>`
      + `<h1>${ed('titulo', 'Título do trabalho')}<small>${ed('subtitulo', 'Subtítulo, se houver')}</small></h1>`
      + `<div class="unip-aprovacao-natureza">${ed('natureza', 'Trabalho de conclusão de curso apresentado à Universidade Paulista – UNIP.', 'div')}</div>`
      + `<p class="unip-aprovacao-data">Aprovado(a) em: ${ed('dataAprovacao', '____/____/________')}</p>`
      + '<h2>BANCA EXAMINADORA</h2>'
      + `<div class="unip-banca">${[0, 1, 2].map((n) => `<div><hr><span>${ed(`banca${n}`, 'Nome e titulação do(a) examinador(a)')}</span><small>Universidade Paulista – UNIP</small></div>`).join('')}</div>`, 'unip-aprovacao'),
  ];

  if (dados.temDedicatoria) paginas.push(pagina('dedicatoria', id,
    `<p class="unip-dedicatoria">${ed('dedicatoria', 'Dedicatória')}</p>`, 'unip-dedicatoria'));
  /** Uma folha de texto corrido, ou várias quando ele não cabe acima da margem inferior (20 mm). */
  const folhasDeTexto = (campo: string, dica: string, titulo: string, fecho: string, classes: string, idBase = campo): PaginaPretextualUnip[] => {
    const montar = ({ texto: trecho, separador }: { texto: string; separador: string }, i: number, ultima: boolean, total = i + (ultima ? 1 : 2)) => ({
      html: `${i ? '' : `<h1>${titulo}</h1>`}<div class="unip-texto-pretextual ${classeDaParte(trecho, ultima)}">${editavel(id, campo, trecho, dica, 'div', atributosDaParte(i, total, separador))}</div>${ultima ? fecho : ''}`,
      classes: i ? `${classes} continuacao` : classes,
    });
    const partes = dividirTextoIta({ texto: String(dados[campo] ?? ''), montar, margemInferiorMm: 20, seletor: '.unip-texto-pretextual, .unip-palavras-chave' });
    return partes.map((parte, i) => {
      const { html, classes: cls } = montar(parte, i, i === partes.length - 1, partes.length);
      return pagina(i ? `${idBase}-${i + 1}` : idBase, id, html, cls);
    });
  };
  if (dados.temAgradecimentos) paginas.push(...folhasDeTexto('agradecimentos', 'Agradecimentos', 'AGRADECIMENTOS', '', 'unip-agradecimentos'));
  if (dados.temEpigrafe) paginas.push(pagina('epigrafe', id,
    `<blockquote>${ed('epigrafe', 'Epígrafe', 'div')}<cite>${ed('autorEpigrafe', 'Autor')}</cite></blockquote>`, 'unip-epigrafe'));

  paginas.push(
    ...folhasDeTexto('resumo', 'Resumo em parágrafo único, de 150 a 500 palavras.', 'RESUMO',
      `<p class="unip-palavras-chave"><strong>Palavras-chave:</strong> ${campoPalavrasChave(id, 'palavrasChave', dados.palavrasChave, 'Palavra-chave 1; palavra-chave 2; palavra-chave 3.')}</p>`, 'unip-resumo'),
    ...folhasDeTexto('abstract', 'Abstract em parágrafo único.', 'ABSTRACT',
      `<p class="unip-palavras-chave"><strong>Keywords:</strong> ${campoPalavrasChave(id, 'keywords', dados.keywords, 'Keyword 1; keyword 2; keyword 3.')}</p>`, 'unip-resumo'),
  );

  const figuras: EntradaListaUnip[] = [];
  const tabelas: EntradaListaUnip[] = [];
  for (const bloco of blocks) {
    const legenda = texto(bloco.dados?.legenda);
    // O indicativo ("Figura 1 –") vai para a COLUNA própria e a legenda para o
    // texto, como no exemplo do Guia de Normalização UNIP (3.2.1.10, p.26):
    // "Gráfico 1 – Título", a 2ª linha sob o título. O template LaTeX antigo
    // escrevia "Figura 1." — o manual prevalece.
    const semRotulo = (valor: unknown, rotulo: string): string => String(valor || '').replace(new RegExp(`^${rotulo}\\s*`, 'u'), '');
    if (bloco.tipo === 'figura' && legenda) figuras.push({ numero: `Figura ${semRotulo(numeros.get(bloco.id), 'Figura')} –`, texto: legenda, ref: bloco.id });
    if ((bloco.tipo === 'tabela' || bloco.tipo === 'cronograma') && legenda) {
      const nome = bloco.dados?.tipoTabela === 'quadro' ? 'Quadro' : 'Tabela';
      tabelas.push({ numero: `${nome} ${semRotulo(numeros.get(bloco.id), nome)} –`, texto: legenda, ref: bloco.id });
    }
  }
  // `unip-lista-ilustracoes`: no guia (p.26) as entradas começam na margem,
  // sem pontilhado, e a página fica na última linha da entrada. O sumário
  // (p.28) é que leva pontilhado.
  if (dados.temListaFiguras) paginas.push(...paginasLista('lista-de-ilustracoes', 'LISTA DE ILUSTRAÇÕES', figuras, 'unip-lista unip-lista-ilustracoes'));
  if (dados.temListaTabelas) paginas.push(...paginasLista('lista-de-tabelas', 'LISTA DE TABELAS', tabelas, 'unip-lista unip-lista-ilustracoes'));
  for (const [chave, titulo] of [
    ['abreviaturas', 'LISTA DE ABREVIATURAS'],
    ['siglas', 'LISTA DE SIGLAS'],
    ['simbolos', 'LISTA DE SÍMBOLOS'],
  ]) {
    if (!dados[`tem${chave[0].toUpperCase()}${chave.slice(1)}`]) continue;
    if (chave === 'abreviaturas') {
      paginas.push(...paginasTabelaListaUnip(id, chave, titulo, dados[chave]));
      continue;
    }
    // Siglas e símbolos são VIVOS: calculados do texto + significados do inspetor; só leitura na folha.
    if (chave === 'siglas') {
      const conteudo = listaDeSiglasViva(blocks as never, dados as never).map((x) => `${x.sigla} — ${x.significado}`).join('\n');
      paginas.push(...paginasTabelaListaUnip(id, chave, titulo, conteudo, true));
    } else {
      const vivos = listaDeSimbolosViva(blocks as never, dados as never);
      const conteudo = vivos.map((x) => `$${x.simbolo}$ — ${x.descricao}`).join('\n');
      paginas.push(...paginasTabelaListaUnip(id, chave, titulo, conteudo, true, larguraColunaSimbolosMm(vivos.map((x) => x.simbolo))));
    }
  }

  // O indicativo fica na COLUNA e o título no texto — como o template compila
  // (p.13: "1" em 30,00 mm, "INTRODUÇÃO" em 36,32 mm). Sem indicativo (REFERÊNCIAS,
  // apêndice) a coluna simplesmente não existe.
  const itens: EntradaListaUnip[] = blocks.filter((b) => !b.dados?._posTextual && ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao', 'indice'].includes(b.tipo))
    .map((b) => ({ numero: String(numeros.get(b.id) || ''), texto: texto(b.dados?.titulo), ref: b.id }));
  if (temReferencias) itens.push({ texto: 'REFERÊNCIAS', ref: '__referencias' });
  for (const pagina of gerarPaginasPosTextuaisUnip({ id, dados, blocos: blocks })) {
    itens.push({ texto: pagina.titulo, ref: pagina.id });
    const filhos = blocks.filter((b) => {
      const pos = b.dados?._posTextual;
      return pos && !pos.marcador && (pos.grupo || (pos.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip')) === pagina.grupo
        && ['secao', 'subsecao', 'subsubsecao', 'subsubsubsecao'].includes(b.tipo);
    });
    for (const filho of filhos) itens.push({
      numero: String(numeros.get(filho.id) || ''), texto: texto(filho.dados?.titulo), ref: filho.id,
    });
  }
  const linhasSumario = itens.length ? itens : [{ texto: 'Adicione seções ao trabalho para preencher o sumário.', ref: '' }];
  paginas.push(...paginasLista('sumario', 'SUMÁRIO', linhasSumario, 'unip-lista unip-lista-sumario'));

  return paginas;
}

export function gerarPaginasPosTextuaisUnip({ id = '', dados = {}, blocos = [], incluirDesativados = false }: OpcoesPosTextuaisUnip = {}): PaginaPosTextualUnip[] {
  const saida: PaginaPosTextualUnip[] = [];
  const extras = blocos.filter((b) => b?.dados?._posTextual?.marcador);
  if (dados.temApendice || incluirDesativados) saida.push({
    id: '__apendice-unip', grupo: '__apendice-unip', letra: 'A', tipoElemento: 'apendice',
    titulo: `APÊNDICE A – ${texto(dados.tituloApendice) || 'Título do apêndice'}`,
    tituloCampo: 'tituloApendice', campo: 'conteudoApendice', textoTitulo: String(dados.tituloApendice || ''),
    texto: String(dados.conteudoApendice || ''), blocoId: id, tituloDireto: true,
  });
  for (const bloco of extras.filter((b) => b.dados?._posTextual?.tipoElemento === 'apendice')
    .sort((a, b) => String(a.dados?._posTextual?.letra).localeCompare(String(b.dados?._posTextual?.letra)))) {
    const pos = bloco.dados?._posTextual;
    if (!pos) continue;
    const letra = String(pos.letra || 'B').toLocaleUpperCase('pt-BR');
    if (!dados.temApendice && !incluirDesativados) continue;
    saida.push({ id: bloco.id, grupo: pos.grupo || bloco.id, letra, tipoElemento: 'apendice',
      titulo: `APÊNDICE ${letra} – ${texto(bloco.dados?.titulo) || 'Título do apêndice'}`,
      tituloCampo: 'titulo', campo: 'conteudoApendice', textoTitulo: String(bloco.dados?.titulo || ''),
      texto: '', blocoId: bloco.id, tituloDireto: false });
  }
  if (dados.temAnexo || incluirDesativados) saida.push({
    id: '__anexo-unip', grupo: '__anexo-unip', letra: 'A', tipoElemento: 'anexo',
    titulo: `ANEXO A – ${texto(dados.tituloAnexo) || 'Título do anexo'}`,
    tituloCampo: 'tituloAnexo', campo: 'conteudoAnexo', textoTitulo: String(dados.tituloAnexo || ''),
    texto: String(dados.conteudoAnexo || ''), blocoId: id, tituloDireto: true,
  });
  for (const bloco of extras.filter((b) => b.dados?._posTextual?.tipoElemento === 'anexo')
    .sort((a, b) => String(a.dados?._posTextual?.letra).localeCompare(String(b.dados?._posTextual?.letra)))) {
    const pos = bloco.dados?._posTextual;
    if (!pos) continue;
    const tipoElemento = pos.tipoElemento || 'anexo';
    const campo = 'conteudoAnexo';
    if (!dados.temAnexo && !incluirDesativados) continue;
    const rotulo = 'ANEXO';
    const letra = String(pos.letra || 'B').toLocaleUpperCase('pt-BR');
    saida.push({
      id: bloco.id, grupo: pos.grupo || bloco.id, letra, tipoElemento,
      titulo: `${rotulo} ${letra} – ${texto(bloco.dados?.titulo) || `Título do ${tipoElemento}`}`,
      tituloCampo: 'titulo', campo, textoTitulo: String(bloco.dados?.titulo || ''), texto: '',
      blocoId: bloco.id, tituloDireto: false,
    });
  }
  return saida;
}

export const defaultsPretextuaisUnip = defaultsDoTipo('pretextuais-unip');
