import { normalizarFigura } from '../math/figuras.ts';
import { htmlFolhasIniciaisIta, htmlFolhaRegistroIta } from './pretextuais-ita-folhas.mts';
import type { EditorFolha } from './pretextuais-ita-folhas.mts';
import { dividirListaIta } from './pretextuais-ita-listas.mts';
import { dividirLinhasTabela } from './pretextuais-tabela-paginas.mts';
import { atributosDaParte, classeDaParte, dividirTextoIta, estiloDoResumoNoRegistro } from './texto-em-folhas-ita.mts';
import { tituloDaFiguraComposta } from './figura-composta-ita.mts';
import { listaDeSiglasViva, listaDeSimbolosViva, larguraColunaSimbolosMm } from '../analise/siglas-revisao.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { htmlMatematica } from '../matematica.ts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { renderizadorDeEntrada } from './entrada-de-lista.mts';
import type { RenderizarEntrada } from './entrada-de-lista.mts';
import { autoresEditaveis as autoresEditaveisComum, editavel as editavelComum, esc, htmlCodigoLista as htmlCodigoListaComum, itemSumario as itemSumarioComum, texto } from './pretextuais-comum.mts';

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
    /** `false` tira a folha da CONTAGEM da numeração (a capa, por exemplo). */
    contaFolha?: boolean;
    titulo?: string;
  };
  [chave: string]: unknown;
}

export interface OpcoesEditavel {
  unica?: boolean;
  tag?: string;
  /** Atributos extras (`atributosDaParte`, do campo que ocupa mais de uma folha). */
  atributos?: string;
}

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
const CAMPOS_COM_ITALICO = new Set(['resumo', 'abstract', 'agradecimentos', 'dedicatoria']);
function editavel(id: unknown, campo: string, valor: unknown, placeholder = '', opcoes: OpcoesEditavel = {}): string {
  return editavelComum(id, campo, valor, placeholder, {
    ...opcoes,
    aceitaItalico: true,
    camposComItalico: CAMPOS_COM_ITALICO,
  });
}
function autoresEditaveis(id: unknown, autores: string[], { controles = false }: { controles?: boolean } = {}): string {
  return autoresEditaveisComum(id, autores, { controles, rotuloAutor: 'aluno' });
}
/** Entrada de lista; `titulo` já é HTML (ver `entrada-de-lista.mts`). */
function item(titulo: string, numero = '', referencia = ''): string {
  const ref = referencia ? ` data-ref-id="${esc(referencia)}"` : '';
  const alvo = referencia ? ` data-ref-page="${esc(referencia)}"` : '';
  return `<li${ref}><span>${titulo}</span><i aria-hidden="true"></i><b${alvo}>${esc(numero)}</b></li>`;
}
function itemSumario(bloco: { id?: string; tipo?: string }, numero: unknown, titulo: string): string {
  return itemSumarioComum(bloco, numero, titulo, {
    formato: 'sumario',
    semNumero: ' sumario-sem-numero',
    escaparTitulo: false,
  });
}

/** Avanços do corpo do sumário (12 pt, Latin Modern Roman): 0,5 em e 0,27778 em. */
const AVANCO_DIGITO_MM = 2.1167;
const AVANCO_PONTO_MM = 1.1759;
/** Recuo de cada nível e folga até o título, medidos no `4.Modelo_TG.pdf`. */
const RECUO_NIVEL_MM: Record<string, number> = { secao: 0, subsecao: 4.2, subsubsecao: 8.4, subsubsubsecao: 12.6 };
const FOLGA_TITULO_MM = 4;
/** Margem dos níveis 2+ no modelo do ITA: o título começa a 46,95 mm da folha. */
const MARGEM_MINIMA_MM = 16.9;

/** Largura do indicativo no corpo do sumário, em mm. */
export function larguraDoIndicativo(numero: string): number {
  let largura = 0;
  for (const caractere of numero) {
    largura += caractere === '.' ? AVANCO_PONTO_MM : AVANCO_DIGITO_MM;
  }
  return largura;
}

/**
 * A NBR 6027:2012 §5.2 recomenda alinhar os títulos pela margem do indicativo
 * MAIS EXTENSO — e o modelo do TG faz exatamente isso: medidos no
 * `4.Modelo_TG.pdf`, os títulos dos níveis 2 e 3 começam AMBOS em 46,95 mm, com
 * o indicativo recuando por nível (30,01 → 34,25 mm).
 *
 * Com um `flex-basis` fixo por nível a coluna de títulos MARCHAVA para a direita
 * a cada nível: medidos 46,89 → 55,19 → 63,59 mm. Aqui a margem sai do
 * indicativo mais largo do documento, com o valor do modelo como PISO — e o
 * cálculo (em vez do número fixo do modelo) é o que abre espaço para um
 * indicativo de dois dígitos: forçar a margem de 46,95 mm daria ao nível 3 uma
 * caixa de 12,7 mm, menor que os ~15 mm de "10.11.12", e o indicativo invadiria
 * o título.
 *
 * O nível 1 fica de fora: o modelo dá a ele a margem própria de 8,5 mm.
 */
export function margensDosIndicativos(itens: Array<{ tipo?: string; numero: string }>): {
  estilo: string; larguras: Record<string, number>;
} {
  const niveis = Object.keys(RECUO_NIVEL_MM);
  const maiores: Record<string, number> = {};
  let margem = MARGEM_MINIMA_MM;
  for (const nivel of niveis) {
    const maisLargo = itens
      .filter((item) => item.tipo === nivel && item.numero)
      .reduce((maior, item) => Math.max(maior, larguraDoIndicativo(item.numero)), 0);
    maiores[nivel] = maisLargo;
    if (maisLargo) margem = Math.max(margem, RECUO_NIVEL_MM[nivel] + maisLargo + FOLGA_TITULO_MM);
  }
  // A margem vale para todos os níveis: cada caixa é o que falta dela depois do
  // recuo, então TODAS terminam na mesma coluna e os títulos alinham.
  const larguras: Record<string, number> = {};
  for (const nivel of niveis) larguras[nivel] = arredondar(margem - RECUO_NIVEL_MM[nivel]);
  const estilo = niveis.map((nivel) => `--ita-soma-num-${nivel}:${larguras[nivel]}mm`).join(';');
  return { estilo, larguras };
}

function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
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
  try {
    return htmlCodigoListaComum(valor, campo, htmlMatematica);
  } catch {
    return esc(valor);
  }
}
interface TabelaLista { nome: string; linhas: string[]; classeTabela: string; estiloTabela: string; botao: string }
/** As linhas `<tr>` da tabela editável (cada célula leva o índice GLOBAL da linha) e o que a envolve. */
/** Corpo das listas de siglas/símbolos do modelo ITA: fixo, não é configuração do autor. */
const FONTE_SIGLAS_PT = 12;
/**
 * `somenteLeitura`: siglas e símbolos são calculados do texto (`listaDeSiglasViva`/`listaDeSimbolosViva`)
 * e editados no inspetor; só a errata segue editável na folha.
 */
function linhasDaTabelaLista(id: unknown, campo: string, conteudo: unknown, larguraSimbolosMm = 12.5, somenteLeitura = false): TabelaLista {
  // A mesma tabela de duas colunas serve siglas, símbolos e errata: à esquerda
  // a chave, à direita o texto. Na errata a chave é a LOCALIZAÇÃO do erro
  // ("Folha 32, linha 3") e o texto é a correção — é o que a UNIP pede em
  // 3.2.1.3, "lista das folhas e linhas em que ocorrem erros, seguidas das
  // devidas correções", e o que a ABNT NBR 14724:2024 lista como elemento
  // pré-textual opcional. O modelo do ITA não exemplifica a folha, então o
  // formato vem da norma e fica registrado aqui.
  const nome = campo === 'siglas' ? 'sigla' : campo === 'errata' ? 'correção' : 'símbolo';
  const linhasConteudo = String(conteudo || '').split(/\r?\n/u)
    .filter((linha) => linha.trim())
    .map((linha) => {
      const partes = linha.split(/\s*[—–]\s*|\s+-\s+/u);
      return [partes.shift() || '', partes.join(' — ') || ''];
    });
  if (!linhasConteudo.length) linhasConteudo.push(['', '']);
  const linhas = linhasConteudo.map(([codigo, descricao], indice) => (somenteLeitura
    ? `<tr><td>${htmlCodigoLista(codigo, campo)}</td><td>${htmlDescricaoLista(descricao)}</td></tr>`
    : `<tr><td data-id="${esc(id)}" data-campo="${campo}.${indice}.codigo" aria-label="${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${htmlCodigoLista(codigo, campo)}</td>`
      + `<td data-id="${esc(id)}" data-campo="${campo}.${indice}.descricao" aria-label="Descrição do ${nome} ${indice + 1}" contenteditable="true" spellcheck="false">${htmlDescricaoLista(descricao)}</td></tr>`
  ));
  return {
    nome, linhas,
    classeTabela: `tabela-lista-sem-bordas ${campo}`,
    estiloTabela: `--ita-largura-coluna-simbolos:${larguraSimbolosMm}mm;--ita-tamanho-fonte-siglas:${FONTE_SIGLAS_PT}pt`,
    botao: somenteLeitura ? '' : `<button type="button" class="pretextual-adicionar-linha-lista" data-pretextual-act="adicionar-linha-lista" data-id="${esc(id)}" data-campo-lista="${campo}">+ Adicionar ${nome}</button>`,
  };
}
function tabelaEditavelLista(id: unknown, campo: string, conteudo: unknown): string {
  const t = linhasDaTabelaLista(id, campo, conteudo);
  return `<table class="${t.classeTabela}" style="${t.estiloTabela}"><tbody>${t.linhas.join('')}</tbody></table>${t.botao}`;
}
/** Siglas/símbolos em quantas folhas forem precisas (o que não cabe segue na próxima). */
function paginasDeTabelaLista(lista: { id: string; titulo: string; classes: string }, id: unknown, campo: string, conteudo: unknown, larguraSimbolosMm = 12.5): PaginaIta[] {
  const t = linhasDaTabelaLista(id, campo, conteudo, larguraSimbolosMm, true);
  const titulo = `<h1>${esc(lista.titulo)}</h1>`;
  const grupos = dividirLinhasTabela({
    linhas: t.linhas, classesArtigo: lista.classes, classeTabela: t.classeTabela, estiloTabela: t.estiloTabela, htmlTitulo: titulo,
    classesPapel: 'papel-medicao-pretextual',
  });
  return grupos.map((grupo, i) => emPagina(
    i === 0 ? lista.id : `${lista.id}-${i + 1}`,
    `${i === 0 ? titulo : ''}<table class="${t.classeTabela}" style="${t.estiloTabela}"><tbody>${grupo.join('')}</tbody></table>${i === grupos.length - 1 ? t.botao : ''}`,
    i === 0 ? lista.classes : `${lista.classes} lista-continuacao`,
  ));
}
function linhas(textoMultilinha: unknown): string[] {
  return String(textoMultilinha ?? '').split(/\r?\n/u).map((linha) => linha.trim()).filter(Boolean);
}
/** O rótulo pronto da numeração ("Figura 2.1", "Figure 1"), ou o tipo + posição. */
function rotuloDaLista(valor: unknown, tipo: string, fallback: number): string {
  return String(valor || '') || `${tipo} ${fallback}`;
}
function emPagina(id: string, conteudo: string, classes = ''): PaginaIta {
  return {
    id, html: conteudo,
    paginaEspecial: {
      id, html: conteudo, classes,
      semFolio: ['capa', 'rosto', 'ficha'].includes(id),
      // A CAPA CONTA na numeração do ITA: o modelo oficial
      // (testes/mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf) imprime "iv"
      // na quarta folha — capa, rosto, ficha e a folha "iv". É o OPOSTO da
      // UNIFESP, cujo modelo imprime "iii" na quarta folha porque só começa a
      // contar na folha de rosto. Não unifique as duas convenções.
      contaFolha: true,
    },
  };
}
function paginasDeLista(id: string, titulo: string, entradas: string[], classes = 'lista', atributosUl = ''): PaginaIta[] {
  return dividirListaIta({ entradas, titulo, classes }).map((grupo, i) => {
    const indice = i + 1;
    const continuacao = indice > 1 ? ' (continuação)' : '';
    // A ita.cls não repete o título nas folhas seguintes de uma lista ou do sumário:
    // elas levam o cabeçalho corrente ("LISTA DE FIGURAS", "SUMÁRIO") e o número.
    const sumarioContinua = indice > 1;
    const cabecalho = sumarioContinua ? '' : `<h1>${esc(titulo + continuacao)}</h1>`;
    return emPagina(indice === 1 ? id : `${id}-${indice}`,
      `${cabecalho}<ul${atributosUl}>${grupo.join('')}</ul>`,
      sumarioContinua ? `${classes} ${classes.startsWith('sumario') ? 'sumario-continuacao' : 'lista-continuacao'}` : classes);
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
  { chave: 'apendice', titulo: 'Apêndices', singular: 'Apêndice', tituloCampo: 'tituloApendice', campo: 'conteudoApendice' },
  { chave: 'anexo', titulo: 'Anexos', singular: 'Anexo', tituloCampo: 'tituloAnexo', campo: 'conteudoAnexo' },
  { chave: 'glossario', titulo: 'Glossário', singular: 'Glossário', tituloCampo: 'tituloGlossario', campo: 'glossario' },
];

/**
 * Um elemento pós-textual do ITA (apêndice/anexo) descrito para o paginador, o
 * sumário e a lista da ESTRUTURA.
 *
 * O formato é o MESMO dos outros perfis acadêmicos de propósito: é ele que o
 * `montarFolhaPosTextual` do paginador consome, e é o que faz o apêndice do ITA
 * ganhar letra (A, B, C…) e blocos dentro — figura, tabela, o que o autor
 * quiser —, como já acontecia na UNIP, na USP e na UNIFESP.
 */
export interface PaginaPosTextualIta {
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

/** A marcação `_posTextual` que um bloco carrega quando pertence a um pós-textual. */
interface PosTextualIta {
  marcador?: unknown;
  tipoElemento?: string;
  letra?: unknown;
  grupo?: string;
}

/** Os dois elementos pós-textuais, com o rótulo e os campos de cada um. */
const POS_TEXTUAIS_ITA = [
  { tipoElemento: 'apendice', rotulo: 'APÊNDICE', tituloCampo: 'tituloApendice', campo: 'conteudoApendice', ligado: 'temApendice', semTitulo: 'Título do apêndice' },
  { tipoElemento: 'anexo', rotulo: 'ANEXO', tituloCampo: 'tituloAnexo', campo: 'conteudoAnexo', ligado: 'temAnexo', semTitulo: 'Título do anexo' },
] as const;

/**
 * Os apêndices e anexos do trabalho, na ordem das letras.
 *
 * O PRIMEIRO de cada tipo é o A e mora no próprio bloco pré-textual
 * (`temApendice` + `tituloApendice` + `conteudoApendice`); os demais são
 * capítulos com `_posTextual.marcador` (ver `app/colaboracao.ts`). Antes disto o
 * ITA tinha uma folha só de texto livre, sem letra e sem blocos dentro.
 */
export function gerarPaginasPosTextuaisIta({
  id = '', dados = {}, blocos = [], incluirDesativados = false,
}: { id?: string; dados?: DadosIta; blocos?: ReadonlyArray<BlocoIta>; incluirDesativados?: boolean } = {}): PaginaPosTextualIta[] {
  const saida: PaginaPosTextualIta[] = [];
  // Cada capítulo com `_posTextual.marcador` abre um elemento novo; os blocos que
  // apontam para ele pelo `grupo` entram dentro.
  const extras = blocos
    .map((bloco) => ({ bloco, pos: bloco?.dados?._posTextual as PosTextualIta | undefined }))
    .filter((item): item is { bloco: BlocoIta; pos: PosTextualIta } => !!item.pos?.marcador);
  for (const { tipoElemento, rotulo, tituloCampo, campo, ligado, semTitulo } of POS_TEXTUAIS_ITA) {
    if (dados[ligado] === true || incluirDesativados) {
      const titulo = texto(dados[tituloCampo]);
      saida.push({
        id: `__${tipoElemento}-ita`, grupo: `__${tipoElemento}-ita`, letra: 'A', tipoElemento,
        titulo: `${rotulo} A – ${titulo || semTitulo}`,
        tituloCampo, campo, textoTitulo: titulo,
        texto: String(dados[campo] ?? ''), blocoId: id, tituloDireto: true,
      });
    }
    const doTipo = extras
      .filter((item) => item.pos.tipoElemento === tipoElemento)
      .sort((a, b) => String(a.pos.letra).localeCompare(String(b.pos.letra)));
    for (const { bloco, pos } of doTipo) {
      if (dados[ligado] !== true && !incluirDesativados) continue;
      const letra = String(pos.letra || 'B').toLocaleUpperCase('pt-BR');
      const titulo = texto(bloco.dados?.titulo);
      saida.push({
        id: String(bloco.id), grupo: pos?.grupo || String(bloco.id), letra, tipoElemento,
        titulo: `${rotulo} ${letra} – ${titulo || semTitulo}`,
        tituloCampo: 'titulo', campo, textoTitulo: titulo, texto: '',
        blocoId: String(bloco.id), tituloDireto: false,
      });
    }
  }
  return saida;
}

/** As seções escritas dentro de um apêndice ou anexo (`A.1`, `A.1.1`…), para o sumário. */
export function secoesDoPosTextual(blocos: ReadonlyArray<BlocoIta>, grupo: string): BlocoIta[] {
  return blocos.filter((bloco) => {
    const pos = bloco.dados?._posTextual as PosTextualIta | undefined;
    return !!pos && !pos.marcador && pos.grupo === grupo
      && ['secao', 'subsecao', 'subsubsecao', 'subsubsubsecao'].includes(bloco.tipo ?? '');
  });
}

/**
 * A folha do Glossário.
 *
 * Ela é o único pós-textual do ITA que NÃO entra no mecanismo compartilhado: o
 * glossário não é apêndice nem anexo, não leva letra e não recebe blocos — é uma
 * folha de texto livre, que é o formato que os três perfis acadêmicos usam para
 * ele. Fica aqui, e não no `gerarPaginasPosTextuaisIta`, para o paginador não ter
 * de distinguir os dois casos.
 */
export function paginaGlossarioIta({ id = '', dados = {} }: { id?: string; dados?: DadosIta } = {}) {
  if (dados.temGlossario !== true) return null;
  const campo = 'glossario';
  return {
    id: '__glossario',
    titulo: texto(dados.tituloGlossario) || 'Glossário',
    singular: 'Glossário',
    tituloCampo: 'tituloGlossario',
    textoTitulo: String(dados.tituloGlossario || ''),
    campo,
    texto: String(dados[campo] || ''),
    blocoId: id,
  };
}

/** Id da folha de registro no paginador (a última folha, fora da numeração). */
export const PAGINA_FOLHA_REGISTRO_ITA = '__registro';

/**
 * A Folha de Registro do Documento é a última folha do TG: obrigatória na versão
 * final (é o que o modelo do ITA diz), fora da numeração e do sumário. Nasce
 * DESLIGADA — como as demais pós-textuais opcionais (apêndice, anexo, glossário)
 * — e o interruptor `temFolhaRegistro` do inspetor liga quando o trabalho vai
 * para a versão final. Devolve `false` quando o campo não existe.
 *
 * O padrão do CATÁLOGO é a fonte de verdade (`blocks/catalogo.mts`): aqui o campo
 * faltante vale `false`, e não "ligado". Antes esta função respondia
 * `temFolhaRegistro !== false`, então um bloco sem o campo mostrava a folha
 * enquanto o padrão do catálogo dizia o contrário — e um projeto antigo que
 * passasse pela migração mudava de comportamento sem ninguém mexer nele.
 */
export function folhaRegistroAtiva(dados: DadosIta = {}): boolean {
  return dados.temFolhaRegistro === true;
}

export function paginaFolhaRegistroIta({ id = '', dados = {} }: { id?: string; dados?: DadosIta } = {}): PaginaIta | null {
  if (!folhaRegistroAtiva(dados)) return null;
  const ed: EditorFolha = (campo, valor, placeholder, opcoes) => editavel(id, campo, valor, placeholder, opcoes as OpcoesEditavel);
  const montar = (estiloResumo: string): string => htmlFolhaRegistroIta({ id, dados, ed, estiloResumo });
  const pagina = emPagina(PAGINA_FOLHA_REGISTRO_ITA, montar(estiloDoResumoNoRegistro({
    montar, classes: 'folha-registro-pagina', seletor: '.folha-registro', alturaMm: 241,
  })), 'folha-registro-pagina');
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

export function entradasListasIta({ blocks = [], dados = {}, numeros = new Map(), separador = ' - ', renderizar = renderizadorDeEntrada(), marcarRotulo = false }: {
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
  /**
   * O vão entre a identificação e o título. A UNIP usa hífen
   * (`Figura 4.1 - Título`); os modelos do ITA e da USP, travessão (`Figura 1 – Título`).
   * Fica como parâmetro para o gerador da USP não ter de recriar a varredura dos
   * blocos só por causa de um caractere.
   */
  separador?: string;
  renderizar?: RenderizarEntrada;
  /** Envolve "Figura 1.1 –" num `<span class="lista-rotulo">` (o TG pendura o título nele). */
  marcarRotulo?: boolean;
} = {}): { listaFiguras: string[]; listaTabelas: string[]; listaSiglas: string[]; listaSimbolos: string[]; [chave: string]: string[] } {
  const figuras: string[] = [];
  const tabelas: string[] = [];
  const entrada = (rotulo: unknown, titulo: string, id?: string): string => item(marcarRotulo ? `<span class="lista-rotulo">${esc(rotulo)}${separador}</span>${renderizar(titulo)}` : `${esc(rotulo)}${separador}${renderizar(titulo)}`, '', id);
  for (const bloco of blocks) {
    if (bloco.tipo === 'figura') {
      const legenda = texto(bloco.dados?.legenda);
      const imagem = texto(bloco.dados?.imagem);
      const legendaDeExemplo = ['O que o desenho mostra.', 'O desenho à esquerda.'].includes(legenda);
      if (imagem || (legenda && !legendaDeExemplo)) figuras.push(entrada(rotuloDaLista(numeros.get(bloco.id ?? ''), 'Figura', figuras.length + 1), legenda || 'sem legenda', bloco.id));
    } else if (bloco.tipo === 'equacao' && normalizarFigura(bloco.dados?.figura)) {
      figuras.push(entrada(rotuloDaLista(numeros.get(bloco.id ?? ''), 'Figura', figuras.length + 1), texto(bloco.dados?.legenda) || 'gráfico da equação', bloco.id));
    } else if (bloco.tipo === 'tabela' || bloco.tipo === 'cronograma') {
      const legenda = texto(bloco.dados?.legenda);
      const nome = bloco.dados?.tipoTabela === 'quadro' ? 'Quadro' : 'Tabela';
      if (legenda) tabelas.push(entrada(rotuloDaLista(numeros.get(bloco.id ?? ''), nome, tabelas.length + 1), legenda, bloco.id));
    } else if (bloco.tipo === 'prancha') {
      if (numeros.has(bloco.id ?? '')) {
        figuras.push(entrada(numeros.get(bloco.id ?? ''), tituloDaFiguraComposta(bloco.dados as Parameters<typeof tituloDaFiguraComposta>[0]) || 'sem legenda', bloco.id));
        continue;
      }
      for (const linha of (bloco.dados?.linhas as Array<{ id?: string; figura?: { legendaFigura?: unknown; imagem?: unknown } | null }> | undefined) || []) {
        const legenda = texto(linha.figura?.legendaFigura);
        const imagem = texto(linha.figura?.imagem);
        if (linha.figura && (imagem || (legenda && !['O desenho à esquerda.', 'O que o desenho mostra.'].includes(legenda)))) {
          figuras.push(entrada(rotuloDaLista(numeros.get(`${bloco.id}:${linha.id}:figura`), 'Figura', figuras.length + 1), legenda || 'sem legenda', bloco.id));
        }
      }
    }
  }
  const siglas = linhas(dados.siglas).map((linha) => {
    const [codigo, ...descricao] = linha.split(/[—–-]/u);
    return `<li><b>${esc(codigo.trim())}</b><span>${esc(descricao.join('—').trim())}</span></li>`;
  });
  // O símbolo é matemática (`$\\Delta h$`): a lista da tese mostrava o LaTeX cru.
  // O separador exige espaços em volta, para não partir `$h_f-h_i$` no hífen.
  const simbolos = linhas(dados.simbolos).map((linha) => {
    const [codigo, ...descricao] = linha.split(/\s+[—–-]\s+/u);
    return `<li><b>${htmlCodigoLista(codigo.trim(), 'simbolos')}</b><span>${esc(descricao.join(' — ').trim())}</span></li>`;
  });

  return { listaFiguras: figuras, listaTabelas: tabelas, listaSiglas: siglas, listaSimbolos: simbolos };
}

/** Gera em cada composição as folhas iniciais usando os dados atuais do trabalho. */
export function gerarPaginasPretextuaisIta({ id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = false, renderizar = renderizadorDeEntrada() }: {
  id?: string;
  blocks?: BlocoIta[];
  dados?: DadosIta;
  numeros?: Map<string, unknown>;
  temReferencias?: boolean;
  /** Título ou legenda → HTML, com as citações e remissões do documento. */
  renderizar?: RenderizarEntrada;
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
  /** Uma folha de texto corrido, ou várias quando ele não cabe em uma. */
  const folhasDeTexto = (campo: string, valor: unknown, dica: string, cabecalho: string, fecho = ''): PaginaIta[] => {
    const montar = ({ texto: trecho, separador }: { texto: string; separador: string }, i: number, ultima: boolean, total = i + (ultima ? 1 : 2)) => ({
      html: `${i ? '' : cabecalho}<p class="${classeDaParte(trecho, ultima)}">${ed(campo, trecho, dica, { atributos: atributosDaParte(i, total, separador) })}</p>${ultima ? fecho : ''}`,
      classes: i ? `${campo} continuacao` : campo,
    });
    const partes = dividirTextoIta({ texto: String(valor ?? ''), montar });
    return partes.map((parte, i) => {
      const { html, classes } = montar(parte, i, i === partes.length - 1, partes.length);
      return emPagina(i ? `${campo}-${i + 1}` : campo, html, classes);
    });
  };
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
    paginas.push(...folhasDeTexto('agradecimentos', dados.agradecimentos, 'Agradecimentos — escreva aqui o texto.',
      `${btnOcultar('desativar-agradecimentos', 'agradecimentos')}<h1>Agradecimentos</h1>`));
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
    ...folhasDeTexto('resumo', dados.resumo, 'Escreva aqui o resumo do trabalho.', '<h1>Resumo</h1>',
      `<p><b>Palavras-chave:</b> ${ed('palavrasChave', String(dados.palavrasChave ?? ''), 'palavra-chave 1. palavra-chave 2.')}</p>`),
    ...folhasDeTexto('abstract', dados.abstract, 'Write the abstract here.', '<h1>Abstract</h1>',
      `<p><b>Keywords:</b> ${ed('keywords', String(dados.keywords ?? ''), 'keyword 1. keyword 2.')}</p>`),
  );

  const listas = entradasListasIta({ blocks, dados, numeros, separador: ' – ', renderizar, marcarRotulo: true });
  // Siglas e símbolos são VIVOS: calculados do texto + significados do inspetor, sem campo a regenerar.
  const siglasVivas = listaDeSiglasViva(blocks as never, dados as never);
  const simbolosVivos = listaDeSimbolosViva(blocks as never, dados as never);
  const conteudoListas: Record<string, string> = {
    siglas: siglasVivas.map((s) => `${s.sigla} — ${s.significado}`).join('\n'),
    simbolos: simbolosVivos.map((s) => `$${s.simbolo}$ — ${s.descricao}`).join('\n'),
  };
  listas.listaSiglas = siglasVivas.map((s) => s.sigla);
  listas.listaSimbolos = simbolosVivos.map((s) => s.simbolo);
  const larguraSimbolos = larguraColunaSimbolosMm(simbolosVivos.map((s) => s.simbolo));
  for (const lista of LISTAS_OPCIONAIS_ITA) {
    const entradas = listas[lista.chave];
    if (!listaOpcionalAtiva(dados, lista.chave, entradas)) continue;
    if (lista.chave === 'listaSiglas' || lista.chave === 'listaSimbolos') {
      const campo = lista.chave === 'listaSiglas' ? 'siglas' : 'simbolos';
      paginas.push(...paginasDeTabelaLista(lista, id, campo, conteudoListas[campo], larguraSimbolos));
    } else if (entradas.length) {
      paginas.push(...paginasDeLista(lista.id, lista.titulo, entradas, lista.classes));
    } else {
      paginas.push(emPagina(lista.id, `<h1>${esc(lista.titulo)}</h1>`, lista.classes));
    }
  }

  // Os blocos com `_posTextual` ficam FORA: o capítulo que abre um apêndice extra
  // não é uma entrada numerada do sumário — quem o representa é a linha
  // "APÊNDICE B – …", acrescentada logo abaixo, com a letra dele.
  const sumario = blocks.filter((bloco) => !bloco.dados?._posTextual
    // A ita.cls fixa `tocdepth` em 3: o sumário para na subseção (2.4.1).
    && ['capitulo', 'secao', 'subsecao', 'indice'].includes(bloco.tipo ?? ''));
  const itensSumario = sumario.map((bloco) => ({
    tipo: bloco.tipo, numero: texto(numeros.get(bloco.id ?? '')),
  }));
  const entradasSumario = sumario.map((bloco) => {
    const nome = texto(bloco.dados?.titulo) || 'Sem título';
    const numero = numeros.get(bloco.id ?? '') || '';
    return itemSumario(bloco, numero, renderizar(nome));
  });
  if (temReferencias) entradasSumario.push(itemSumario({ id: '__referencias', tipo: 'referencia' }, '', 'Referências'));
  // Os apêndices e anexos entram no sumário pela LETRA (APÊNDICE A, B…), como os
  // outros perfis — e o glossário, que não tem letra, vem depois deles.
  for (const pagina of gerarPaginasPosTextuaisIta({ id, dados, blocos: blocks })) {
    entradasSumario.push(itemSumario({ id: pagina.id, tipo: 'pos-textual' }, '', renderizar(pagina.titulo)));
    for (const secao of secoesDoPosTextual(blocks, pagina.grupo)) {
      entradasSumario.push(itemSumario(secao, numeros.get(secao.id ?? '') || '', renderizar(texto(secao.dados?.titulo) || 'Sem título')));
    }
  }
  const glossario = paginaGlossarioIta({ id, dados });
  if (glossario) entradasSumario.push(itemSumario({ id: glossario.id, tipo: 'pos-textual' }, '', renderizar(glossario.titulo)));
  const entradas = entradasSumario.length ? entradasSumario
    : ['<li class="sumario-vazio"><span>O sumário será preenchido conforme você adicionar capítulos e seções.</span></li>'];
  // As larguras saem de TODAS as entradas: o sumário pode ocupar mais de uma
  // folha, e uma margem por folha faria a coluna de títulos pular de uma para a
  // outra.
  const { estilo: medidaSumario } = margensDosIndicativos(itensSumario);
  paginas.push(...paginasDeLista('sumario', 'Sumário', entradas, 'sumario', ` style="${medidaSumario}"`));

  // Errata: na Tabela 3.1 do modelo do ITA ela é o ÚLTIMO elemento pré-textual,
  // depois do Sumário — diferente da ABNT e da UNIP, que a põem logo após a
  // folha de rosto. Vale a ordem da instituição.
  // `dados.temErrata` direto, e NÃO `paginaOpcionalAtiva`: aquela função assume
  // `true` para campo ausente, o que serve às folhas que nascem ligadas
  // (dedicatória, agradecimentos, epígrafe). A errata nasce DESLIGADA, e um
  // projeto salvo antes deste campo existir traria `undefined` — a folha
  // apareceria sozinha em todo documento antigo.
  if (dados.temErrata === true) {
    paginas.push(emPagina('errata',
      `${btnOcultar('desativar-errata', 'errata')}<h1>Errata</h1>`
      + tabelaEditavelLista(id, 'errata', dados.errata),
      'errata'));
  }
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
      for (const { f } of coluna?.itens || []) {
        for (const id of (f as { membros?: string[] }).membros ?? [f.id]) {
          if (!porBloco.has(id)) porBloco.set(id, paginaVisivel(pagina));
        }
      }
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
      /<b\b(?=[^>]*\bdata-ref-page="([^"]+)")[^>]*><\/b>/gu,
      (marcacao, id: string) => `${marcacao.slice(0, -4)}${esc(porBloco.get(id) || '')}</b>`,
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

export const defaultsPretextuaisIta = defaultsDoTipo('pretextuais-ita');
