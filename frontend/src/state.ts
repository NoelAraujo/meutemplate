// filepath: web/src/state.js
// ============================================================================
// ESTADO — os blocos na ordem do livro + pilha de desfazer.
//
// Mudança em relação à versão anterior: a NUMERAÇÃO deixou de ser congelada no
// bloco. Os números (1.1, Programa 3, Figura 2) são calculados a cada
// renderização por `paginar.js`, como o LaTeX faz. Assim, mover ou apagar um
// bloco renumera o resto — que é o comportamento esperado num editor e o único
// jeito de o .tex exportado bater com o que está na tela.
//
// O que continua guardado no bloco é a COLUNA (a grade do .cls tem duas).
// ============================================================================

import { medir } from './perf.mts';
import { TIPO_BLOCO, TIPO_LINHA_PRANCHA } from './constants.ts';
import { PERFIL_PADRAO, VERSAO_PERFIL } from './perfis/documento.mts';
import { acompanharTexto } from './latex/paragrafo-impresso.mts';
import { areasDaFolha, folhaDoBloco } from './ui/inspetor-folha.mts';

export interface BlocoEstado {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
  /** Caminho no projeto LaTeX, como `capitulos/01-introducao.tex`. Ausente: `main.tex`. */
  arquivo?: string;
}

interface LinhaPranchaEstado {
  id?: string;
  figura?: Record<string, unknown> | null;
  codigo?: Record<string, unknown>;
  [campo: string]: unknown;
}

interface EstiloEstado { id: string; versao: number }
interface OpcoesHistorico { semHistorico?: boolean }
interface EventoObservadorDados { bloco: BlocoEstado | null; campo: string; escopo?: 'bloco' }
type ObservadorDados = (evento: EventoObservadorDados) => void;
type DadosSnapshot = EstadoDocumento;
interface OpcoesInsercao {
  indice: number; tipo: string; dados?: Record<string, unknown>; coluna?: string; semHistorico?: boolean;
}
interface BlocoDeEntrada { id?: string; tipo?: string; dados?: Record<string, unknown>; coluna?: string }
interface OpcoesDocumento extends Partial<Omit<EstadoDocumento, 'blocks' | 'estilo' | 'metadadosAcademicos'>> {
  blocks: BlocoDeEntrada[];
  estilo?: EstiloEstado | null;
  metadadosAcademicos?: Record<string, unknown> | null;
}

interface EstadoDocumento {
  blocks: BlocoEstado[];
  literal: boolean;
  nocite: boolean;
  estilo: EstiloEstado;
  metadadosAcademicos: Record<string, unknown>;
  /** Extensões do cabeçalho NDJSON desconhecidas pelo editor atual. */
  extrasCabecalho: Record<string, unknown>;
}

export const doc = {
  blocks: [] as BlocoEstado[],
  /**
   * Modo literal: preserva espaços múltiplos e quebras de linha como foram
   * digitados, dentro do mesmo bloco. Desligado (padrão), o texto é composto
   * como o LaTeX compõe: espaços colapsam e linha em branco separa parágrafos.
   * Vale para o documento inteiro; é o botão "texto literal" da barra.
   */
  literal: false as boolean,
  /**
   * `\nocite{*}` do BibTeX: lista TODAS as referências declaradas, mesmo as que
   * ninguém citou. Desligado (padrão), a página de Referências traz só as
   * citadas — que é o comportamento do abntex2cite.
   */
  nocite: false as boolean,
  estilo: { id: PERFIL_PADRAO, versao: VERSAO_PERFIL } as EstiloEstado,
  metadadosAcademicos: {} as Record<string, unknown>,
  extrasCabecalho: {} as Record<string, unknown>,
} satisfies EstadoDocumento;

/** id do bloco selecionado (só um por vez), ou null. */
export let selecao: string | null = null;

// O texto pode conter comandos ainda incompletos, ausentes dos blocos.
export interface FonteHistorico { arquivo: string; texto: string; cursor: number }
export interface EdicaoFonte { antes: FonteHistorico; depois: FonteHistorico }
interface PassoHistorico { documento: string; fonte?: EdicaoFonte }
let _undo: PassoHistorico[] = [];
let _redo: PassoHistorico[] = [];
export let fonteRestaurada: FonteHistorico | undefined;

const snapshot = () => JSON.stringify({
  blocks: doc.blocks, literal: doc.literal, nocite: doc.nocite,
  estilo: doc.estilo, metadadosAcademicos: doc.metadadosAcademicos,
  extrasCabecalho: doc.extrasCabecalho,
});

/**
 * Id de bloco novo. Exportado porque o arrasto monta o PLANO antes de gravar:
 * ele precisa dos ids para montar o documento temporário da prévia.
 */
export const novoIdBloco = () => 'b' + Math.random().toString(36).slice(2, 10);

export function selecionar(id: string | null) { selecao = id; }

/** Liga/desliga o modo literal. Devolve o novo valor. */
export function alternarLiteral() {
  checkpoint();
  doc.literal = !doc.literal;
  return doc.literal;
}

/** Liga/desliga o "listar todas as referências" (o `\nocite{*}`). */
export function alternarNocite() {
  checkpoint();
  doc.nocite = !doc.nocite;
  return doc.nocite;
}

export function definirEstilo(estilo: EstiloEstado | null | undefined, { semHistorico = false }: OpcoesHistorico = {}) {
  if (!estilo || typeof estilo.id !== 'string' || !Number.isInteger(estilo.versao)) return false;
  if (doc.estilo?.id === estilo.id && doc.estilo?.versao === estilo.versao) return false;
  if (!semHistorico) checkpoint();
  doc.estilo = { id: estilo.id, versao: estilo.versao };
  return true;
}

export function atualizarMetadadosAcademicos(campo: string, valor: unknown, { semHistorico = true }: OpcoesHistorico = {}) {
  if (typeof campo !== 'string' || !campo || campo.includes('.')) return false;
  if (!semHistorico) checkpoint();
  doc.metadadosAcademicos = { ...doc.metadadosAcademicos, [campo]: String(valor ?? '') };
  return true;
}

/** Quem mostra "dá para desfazer/refazer?" (os botões da barra) ouve aqui. */
const _ouvintesHistorico = new Set<() => void>();
export function observarHistorico(fn: () => void): () => void {
  _ouvintesHistorico.add(fn);
  return () => _ouvintesHistorico.delete(fn);
}
function avisarHistorico() { for (const fn of _ouvintesHistorico) fn(); }
export const podeDesfazer = () => _undo.length > 0;
export const podeRefazer = () => _redo.length > 0;

export function checkpoint(fonte?: EdicaoFonte) {
  _undo.push({ documento: medir('state.snapshot', snapshot), fonte });
  if (_undo.length > 120) _undo.shift();
  _redo.length = 0;
  avisarHistorico();
}

export function undo(): boolean {
  const passo = _undo.pop();
  if (!passo) return false;
  _redo.push({ documento: snapshot(), fonte: passo.fonte });
  fonteRestaurada = passo.fonte?.antes;
  const serializado = passo.documento;
  const anterior = JSON.parse(serializado) as DadosSnapshot;
  doc.blocks = anterior.blocks;
  doc.literal = !!anterior.literal;
  doc.nocite = !!anterior.nocite;
  doc.estilo = anterior.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = anterior.metadadosAcademicos || {};
  doc.extrasCabecalho = anterior.extrasCabecalho || {};
  doc.nocite = !!anterior.nocite;
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = null;
  avisarHistorico();
  return true;
}

export function redo(): boolean {
  const passo = _redo.pop();
  if (!passo) return false;
  _undo.push({ documento: snapshot(), fonte: passo.fonte });
  fonteRestaurada = passo.fonte?.depois;
  const serializado = passo.documento;
  const proximo = JSON.parse(serializado) as DadosSnapshot;
  doc.blocks = proximo.blocks;
  doc.literal = !!proximo.literal;
  doc.nocite = !!proximo.nocite;
  doc.estilo = proximo.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = proximo.metadadosAcademicos || {};
  doc.extrasCabecalho = proximo.extrasCabecalho || {};
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = null;
  avisarHistorico();
  return true;
}

/** Cria um bloco. `coluna` só é guardada quando difere do padrão do tipo. */
export function addBlock(tipo: string, dados: Record<string, unknown>, coluna?: string) {
  return insertBlockAt(doc.blocks.length, tipo, dados, coluna);
}

/** Mantém novos blocos dentro do fluxo principal, entre a abertura e o fim. */
function limitarIndiceInsercao(indice: number, tipo: string): number {
  const tiposPretextuais: string[] = [
    TIPO_BLOCO.PRETEXTUAIS_FAPESP,
    TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP,
    TIPO_BLOCO.PRETEXTUAIS_UNIFESP, TIPO_BLOCO.PRETEXTUAIS_USP_IFSC,
  ];
  const pretextual = doc.blocks.findIndex((bloco) => tiposPretextuais.includes(bloco.tipo));
  const primeiraReferencia = doc.blocks.findIndex((bloco) => bloco.tipo === TIPO_BLOCO.REFERENCIA);
  const minimo = pretextual < 0 || tiposPretextuais.includes(tipo)
    ? 0 : pretextual + 1;
  const maximo = primeiraReferencia < 0 || tipo === TIPO_BLOCO.REFERENCIA
    ? doc.blocks.length : primeiraReferencia;
  return Math.max(minimo, Math.min(maximo, indice));
}

/** Etiqueta curta e estável para um objeto recém-inserido. */
function etiquetaAutomatica(tipo: string): string | null {
  const prefixo = tipo === TIPO_BLOCO.FIGURA ? 'fig'
    : tipo === TIPO_BLOCO.EQUACAO ? 'eq'
      : tipo === TIPO_BLOCO.TABELA ? 'tab' : null;
  if (!prefixo) return null;
  const usadas = new Set(doc.blocks.map((bloco) => String(bloco.dados.etiqueta ?? '').trim()));
  let numero = 1;
  while (usadas.has(`${prefixo}-${numero}`)) numero++;
  return `${prefixo}-${numero}`;
}

/** Mantém as chamadas cruzadas no texto ligadas quando uma etiqueta é renomeada. */
function renomearCitacoes(etiquetaAntiga: string, etiquetaNova: string): Map<BlocoEstado, Set<string>> {
  const alteracoes = new Map<BlocoEstado, Set<string>>();
  if (!etiquetaAntiga || etiquetaAntiga === etiquetaNova) return alteracoes;
  const comando = /\\(eqref|autoref|pageref|ref)\{([^{}]*)\}/gu;
  const trocar = (valor: unknown, bloco: BlocoEstado, campoRaiz: string): unknown => {
    if (typeof valor === 'string') return valor.replace(comando, (chamada, tipo: string, etiqueta: string) => {
      if (etiqueta !== etiquetaAntiga) return chamada;
      const campos = alteracoes.get(bloco) || new Set<string>();
      campos.add(campoRaiz);
      alteracoes.set(bloco, campos);
      return etiquetaNova ? `\\${tipo}{${etiquetaNova}}` : '';
    });
    if (Array.isArray(valor)) return valor.map((item) => trocar(item, bloco, campoRaiz));
    if (valor && typeof valor === 'object') {
      for (const chave of Object.keys(valor)) (valor as Record<string, unknown>)[chave] = trocar((valor as Record<string, unknown>)[chave], bloco, campoRaiz);
    }
    return valor;
  };
  for (const bloco of doc.blocks) {
    for (const [campo, valor] of Object.entries(bloco.dados)) {
      if (campo.startsWith('_revisao')) continue;
      const novo = trocar(valor, bloco, campo);
      if (novo !== valor) bloco.dados[campo] = novo;
    }
  }
  return alteracoes;
}

/** Insere no fluxo na posição indicada, com o mesmo histórico de addBlock. */
export function insertBlockAt(
  indiceOuParams: number | OpcoesInsercao,
  tipoArg?: string,
  dadosArg?: Record<string, unknown>,
  colunaArg?: string,
) {
  const { indice, tipo, dados, coluna, semHistorico } = (typeof indiceOuParams === 'object' && indiceOuParams !== null)
    ? indiceOuParams
    : { indice: indiceOuParams, tipo: tipoArg, dados: dadosArg, coluna: colunaArg };
  if (typeof tipo !== 'string') return null;
  if (!semHistorico) checkpoint();
  const id = novoIdBloco();
  const bloco: BlocoEstado = { id, tipo, dados: dados || {} };
  if (tipo === TIPO_BLOCO.REFERENCIA && !bloco.dados.bibtex && !bloco.dados.titulo) {
    bloco.dados.chave ||= id;
    bloco.dados.modoReferencia ||= 'livro';
  }
  if ((tipo === TIPO_BLOCO.FIGURA || tipo === TIPO_BLOCO.EQUACAO || tipo === TIPO_BLOCO.TABELA)
      && !String(bloco.dados.etiqueta ?? '').trim()) {
    bloco.dados.etiqueta = etiquetaAutomatica(tipo);
    if (tipo === TIPO_BLOCO.EQUACAO) bloco.dados.numerada = 'sim';
  }
  if (coluna) bloco.coluna = coluna;
  const solicitada = Math.max(0, Math.min(doc.blocks.length, Math.trunc(indice) || 0));
  const posicao = limitarIndiceInsercao(solicitada, tipo);
  doc.blocks.splice(posicao, 0, bloco);
  _mapaPorId = null;
  selecao = id;
  return id;
}

/**
 * Remove um bloco. `semHistorico` é para quem já fez UM checkpoint e vai mexer
 * em vários blocos (o arrasto de uma célula para dentro/fora da prancha).
 */
export function removeBlock(id: string, { semHistorico = false }: OpcoesHistorico = {}) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  if (!semHistorico) checkpoint();
  doc.blocks.splice(i, 1);
  _mapaPorId = null;
  if (selecao === id) selecao = doc.blocks[Math.min(i, doc.blocks.length - 1)]?.id ?? null;
}

export function moveBlock(id: string, delta: number) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= doc.blocks.length) return;
  checkpoint();
  [doc.blocks[i], doc.blocks[j]] = [doc.blocks[j], doc.blocks[i]];
}

/**
 * Reordena os blocos segundo a lista de ids (o que não estiver na lista vai
 * para o fim, na ordem em que já estava). É o que o arrasto da barra lateral
 * chama depois de soltar.
 */
export function reordenar(ids: string[], { semHistorico = false }: OpcoesHistorico = {}) {
  const restantes = new Map(doc.blocks.map((b) => [b.id, b]));
  const novo = [];
  for (const id of ids) {
    const b = restantes.get(id);
    if (b) { novo.push(b); restantes.delete(id); }
  }
  for (const b of restantes.values()) novo.push(b);
  if (novo.length !== doc.blocks.length) return false;
  if (!semHistorico) checkpoint();
  doc.blocks = novo;
  return true;
}

export function duplicateBlock(id: string) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  checkpoint();
  const copia = structuredClone(doc.blocks[i]);
  copia.id = novoIdBloco();
  doc.blocks.splice(i + 1, 0, copia);
  _mapaPorId = null;
  selecao = copia.id;
}

const observadoresDados = new Set<ObservadorDados>();

/** Observa alterações locais já aplicadas, inclusive campos aninhados. */
export function observarDados(callback: ObservadorDados): () => boolean {
  observadoresDados.add(callback);
  return () => observadoresDados.delete(callback);
}

function linhasDe(b: BlocoEstado): LinhaPranchaEstado[] {
  return Array.isArray(b.dados.linhas) ? b.dados.linhas as LinhaPranchaEstado[] : [];
}

export function updateDados(id: string | null | undefined, campo: string, valor: unknown, { remoto = false }: { remoto?: boolean } = {}) {
  const blocoAntes = blocoPorId(id);
  const ehEtiqueta = campo === 'etiqueta' || /^linhas\.[^.]+\.figura\.etiqueta$/u.test(campo);
  const etiquetaAntiga = ehEtiqueta && blocoAntes ? String(lerDados(blocoAntes, campo) ?? '').trim() : '';
  const atualizado = aplicarDados(id, campo, valor);
  if (atualizado && !remoto && ehEtiqueta) {
    const alteracoes = renomearCitacoes(etiquetaAntiga, String(valor ?? '').trim());
    for (const [bloco, campos] of alteracoes) {
      for (const campoAlterado of campos) {
        for (const callback of observadoresDados) callback({ bloco, campo: campoAlterado });
      }
    }
  }
  if (atualizado && !remoto) {
    const bloco = blocoPorId(id);
    for (const callback of observadoresDados) callback({ bloco, campo });
  }
  return atualizado;
}

function aplicarDados(id: string | null | undefined, campo: string, valor: unknown): boolean {
  const b = doc.blocks.find((x) => x.id === id);
  if (!b) return false;
  const parteLista = /^(abreviaturas|siglas|simbolos)\.(\d+)\.(codigo|descricao)$/u.exec(campo);
  if (parteLista) {
    const [, chave, indiceTexto, parte] = parteLista;
    const indice = Number(indiceTexto);
    const linhas = String(b.dados[chave] || '').split(/\r?\n/u).filter((linha) => linha.trim())
      .map((linha) => {
        const [codigo, ...descricao] = linha.split(/\s*[—–]\s*|\s+-\s+/u);
        return [codigo || '', descricao.join(' — ') || ''];
      });
    while (linhas.length <= indice) linhas.push(['', '']);
    linhas[indice][parte === 'codigo' ? 0 : 1] = String(valor ?? '').replace(/\s+/gu, ' ').trim();
    b.dados[chave] = linhas.map(([codigo, descricao]) => `${codigo} — ${descricao}`).join('\n');
    return true;
  }
  const descricaoCronograma = /^descricoes\.(\d+)$/u.exec(campo);
  if (b.tipo === 'cronograma' && descricaoCronograma) {
    const indice = Number(descricaoCronograma[1]);
    const quantidade = String(b.dados.atividades ?? '').split(/\r?\n/).filter(l => l.trim()).length;
    if (indice >= quantidade) return false;
    const descricoes = Array.isArray(b.dados.descricoes) ? [...b.dados.descricoes] : [];
    while (descricoes.length <= indice) descricoes.push('');
    descricoes[indice] = String(valor ?? '');
    b.dados.descricoes = descricoes;
    return true;
  }
  const indiceAutor = /^autores\.(\d+)$/u.exec(campo);
  if (indiceAutor) {
    const indice = Number(indiceAutor[1]);
    const autores: unknown[] = Array.isArray(b.dados.autores) ? b.dados.autores
      : [b.dados.autor, b.dados.autor2].filter((autor) => autor != null && String(autor).trim()).slice(0, 5);
    if (!autores.length) autores.push('');
    if (!Array.isArray(b.dados.autores)) {
      b.dados.autores = autores;
    }
    if (indice > 4 || indice >= autores.length) return false;
    autores[indice] = String(valor ?? '').replace(/\s+/gu, ' ').trim();
    return true;
  }
  if (campo === 'autores') {
    if (!Array.isArray(valor)) return false;
    const autores = valor.slice(0, 5).map((autor) => String(autor ?? '').replace(/\s+/gu, ' ').trim());
    if (!autores.length) autores.push('');
    b.dados.autores = autores;
    return true;
  }
  if (campo.startsWith('linhas.')) {
    const [, linhaId, tipo, chave] = campo.split('.');
    if (!linhaId || !chave || (tipo !== TIPO_LINHA_PRANCHA.FIGURA && tipo !== TIPO_LINHA_PRANCHA.CODIGO)) return false;
    const linhas = Array.isArray(b.dados.linhas) ? b.dados.linhas as LinhaPranchaEstado[] : [];
    const item = linhas.find((linha) => linha.id === linhaId)?.[tipo];
    if (!item || typeof item !== 'object') return false;
    // `tikz` is optional in documents and figure cells created before TikZ
    // support. Allow the editor to add it when it compiles a drawing; requiring
    // the property to exist made the PNG appear while silently discarding its
    // source code (so reopening/editing the drawing did not work). `imagem` is
    // optional too: a TikZ cell written by the agent has only the source, and
    // the PNG compiled from it had nowhere to go.
    if (!Object.hasOwn(item, chave)
        && !(tipo === TIPO_LINHA_PRANCHA.FIGURA && ['tikz', 'grafico', 'imagem'].includes(chave))) return false;
    item[chave] = valor;
    return true;
  }
  // Marcações do material: vazio é "sem marcação", então a chave SAI do bloco
  // em vez de virar string vazia — o schema só aceita `_papel` com um dos
  // valores e o arquivo não precisa carregar campo sem informação.
  if ((campo === '_papel' || campo === '_grupo') && String(valor ?? '').trim() === '') {
    delete b.dados[campo];
    return true;
  }
  // A área da folha segue a mesma regra: vazio (ou a área padrão 'a' num
  // modelo de área única, como `caixas`) não é informação e SAI do bloco. Num
  // modelo de várias áreas, 'a' é uma escolha explícita e fica guardada.
  if (campo === '_area') {
    const escolhida = String(valor ?? '').trim();
    const folha = folhaDoBloco(doc.blocks, b.id);
    const areas = folha ? areasDaFolha(folha) : [];
    const areaUnicaPadrao = areas.length === 1 && areas[0]?.id === 'a';
    if (escolhida === '' || (escolhida === 'a' && areaUnicaPadrao)) {
      delete b.dados._area;
      return true;
    }
  }
  // Página compilada: cada trecho impresso acompanha o seu pedaço do texto.
  if (campo === 'texto' && b.dados.posLatex && valor !== b.dados.texto) {
    b.dados.posLatex = acompanharTexto(b.dados.posLatex as Parameters<typeof acompanharTexto>[0], String(b.dados.texto ?? ''), String(valor ?? ''));
  }
  b.dados[campo] = valor;
  return true;
}

export function lerDados(bloco: BlocoEstado, campo: string | undefined): unknown {
  if (!campo) return undefined;
  const parteLista = /^(abreviaturas|siglas|simbolos)\.(\d+)\.(codigo|descricao)$/u.exec(campo);
  if (parteLista) {
    const [, chave, indiceTexto, parte] = parteLista;
    const linha = String(bloco.dados[chave] || '').split(/\r?\n/u).filter((valor) => valor.trim())[Number(indiceTexto)] || '';
    const [codigo, ...descricao] = linha.split(/\s*[—–]\s*|\s+-\s+/u);
    return parte === 'codigo' ? codigo || '' : descricao.join(' — ') || '';
  }
  const descricaoCronograma = /^descricoes\.(\d+)$/u.exec(campo);
  if (bloco.tipo === 'cronograma' && descricaoCronograma) {
    return Array.isArray(bloco.dados.descricoes) ? bloco.dados.descricoes[Number(descricaoCronograma[1])] ?? '' : '';
  }
  const indiceAutor = /^autores\.(\d+)$/u.exec(campo);
  if (indiceAutor) {
    const autores = bloco.dados.autores;
    return Array.isArray(autores) ? autores[Number(indiceAutor[1])] : undefined;
  }
  if (!campo.startsWith('linhas.')) return bloco.dados[campo];
  const [, linhaId, tipo, chave] = campo.split('.');
  if (!linhaId || !chave || (tipo !== TIPO_LINHA_PRANCHA.FIGURA && tipo !== TIPO_LINHA_PRANCHA.CODIGO)) return undefined;
  const linhas = Array.isArray(bloco.dados.linhas) ? bloco.dados.linhas as LinhaPranchaEstado[] : [];
  const item = linhas.find((linha) => linha.id === linhaId)?.[tipo];
  return item && typeof item === 'object' ? item[chave] : undefined;
}

export function setColuna(id: string, coluna: string) {
  const b = blocoPorId(id);
  if (!b) return;
  checkpoint();
  b.coluna = coluna;
  for (const callback of observadoresDados) callback({ bloco: b, campo: 'coluna', escopo: 'bloco' });
}

// Remover e inserir no mesmo passo (atalhos de texto) preserva a referência
// e o tamanho do array. Cada splice precisa invalidar também o índice por id.
let _mapaPorId: Map<string, BlocoEstado> | null = null;
let _blocksRef: BlocoEstado[] | null = null;
let _blocksLen = -1;

export function blocoPorId(id: string | null | undefined): BlocoEstado | null {
  if (!id) return null;
  if (!_mapaPorId || _blocksRef !== doc.blocks || _blocksLen !== doc.blocks.length) {
    _mapaPorId = new Map(doc.blocks.map((b) => [b.id, b]));
    _blocksRef = doc.blocks;
    _blocksLen = doc.blocks.length;
  }
  return _mapaPorId.get(id) ?? null;
}

// ---------------------------------------------------------------------------
// LINHAS DA PRANCHA (as células) — o arrasto e os botões da barra lateral.
//
// Quem mexe numa linha sozinha (o ✕ e o ↗ da lista) faz o checkpoint normal. O
// ARRASTO, que mexe em várias de uma vez, faz UM checkpoint no começo e passa
// `semHistorico: true` no resto: um arrasto é UM passo do desfazer.
// ---------------------------------------------------------------------------

/** A prancha (bloco) dona da linha, ou null. */
export function pranchaDaLinha(linhaId: string | undefined): BlocoEstado | null {
  if (!linhaId) return null;
  return doc.blocks.find((b) => linhasDe(b).some((l) => l.id === linhaId)) || null;
}

/** A lista VIVA das linhas da prancha (quem reescreve é o `definirLinhas`). */
export function linhasDaPrancha(id: string | undefined): LinhaPranchaEstado[] | null {
  const linhas = blocoPorId(id)?.dados?.linhas;
  return Array.isArray(linhas) ? linhas as LinhaPranchaEstado[] : null;
}

/**
 * Tira a linha de QUALQUER prancha e devolve `{ linha, pranchaId, indice }`.
 * A busca é no documento todo porque o arrasto pode mudá-la de dona (de uma
 * prancha para outra).
 */
export function tirarLinha(linhaId: string | undefined, { semHistorico = false }: OpcoesHistorico = {}) {
  if (!linhaId) return null;
  for (const b of doc.blocks) {
    const linhas = linhasDe(b);
    if (!linhas.length) continue;
    const i = linhas.findIndex((l) => l?.id === linhaId);
    if (i < 0) continue;
    if (!semHistorico) checkpoint();
    return { linha: linhas.splice(i, 1)[0], pranchaId: b.id, indice: i };
  }
  return null;
}

/** Troca todas as linhas da prancha pela lista nova (a ordem que veio do DOM). */
export function definirLinhas(pranchaId: string, linhas: LinhaPranchaEstado[], { semHistorico = false }: OpcoesHistorico = {}) {
  const b = blocoPorId(pranchaId);
  if (!b || b.tipo !== TIPO_BLOCO.PRANCHA || !Array.isArray(linhas)) return false;
  if (!semHistorico) checkpoint();
  b.dados.linhas = linhas;
  return true;
}

/** Move a linha uma posição (os botões ↑↓ da lista). */
export function moverLinha(linhaId: string | undefined, delta: number) {
  if (!linhaId) return false;
  const b = pranchaDaLinha(linhaId);
  const linhas = b ? linhasDe(b) : null;
  if (!linhas) return false;
  const i = linhas.findIndex((l) => l?.id === linhaId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= linhas.length) return false;
  checkpoint();
  [linhas[i], linhas[j]] = [linhas[j], linhas[i]];
  return true;
}

// ---------------------------------------------------------------------------
// Persistência (sobrevive ao F5).
// A chave mudou de `artbook-doc` para `artbook-doc-v2`: o formato antigo tinha
// `numero` congelado e `counters`, que não existem mais.
// ---------------------------------------------------------------------------
const CHAVE = 'artbook-doc-v2';

let _timerSalvar: number | null = null;

export function salvar() {
  if (_timerSalvar !== null) {
    clearTimeout(_timerSalvar);
    _timerSalvar = null;
  }
  try { localStorage.setItem(CHAVE, snapshot()); } catch { /* cota cheia: ignora */ }
}

/** O texto gravado, se for exatamente o documento em memória (senão, null). */
export function textoSalvo(): string | null {
  if (_timerSalvar !== null) salvar();
  try {
    const cru = localStorage.getItem(CHAVE);
    return cru !== null && doc.blocks.length > 0 && cru === snapshot() ? cru : null;
  } catch { return null; }
}

/** Versão com debounce para não serializar documentos grandes a cada render. */
export function agendarSalvar() {
  if (_timerSalvar !== null) clearTimeout(_timerSalvar);
  _timerSalvar = window.setTimeout(() => {
    _timerSalvar = null;
    salvar();
  }, 800);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (_timerSalvar !== null) salvar();
  });
}

/**
 * @param {object} registry catálogo, para descartar tipos que não existem mais
 */
export function carregar(registry: Record<string, unknown>): boolean {
  try {
    const cru = localStorage.getItem(CHAVE);
    if (!cru) return false;
    const anterior = JSON.parse(cru) as Partial<EstadoDocumento>;
    if (!Array.isArray(anterior.blocks)) return false;
    doc.blocks = anterior.blocks.filter((b): b is BlocoEstado => !!b && typeof b.id === 'string'
      && typeof b.tipo === 'string' && !!registry[b.tipo] && typeof b.dados === 'object' && b.dados !== null);
    doc.literal = !!anterior.literal;
    doc.nocite = !!anterior.nocite;
    doc.estilo = anterior.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
    doc.metadadosAcademicos = anterior.metadadosAcademicos || {};
    doc.extrasCabecalho = anterior.extrasCabecalho || {};
    selecao = doc.blocks[0]?.id ?? null;
    return doc.blocks.length > 0;
  } catch { return false; }
}

export function limpar() {
  checkpoint();
  doc.blocks = [];
  selecao = null;
}

/**
 * Troca o documento inteiro por outro (um projeto aberto do disco) e começa um
 * histórico novo: Ctrl+Z depois de abrir não pode trazer de volta o conteúdo
 * do projeto anterior — o salvamento automático o gravaria no projeto aberto.
 */
export function carregarDocumento({ blocks, literal, nocite, estilo, metadadosAcademicos, extrasCabecalho }: OpcoesDocumento) {
  const blocosValidos = blocks.filter((bloco): bloco is BlocoEstado => typeof bloco.id === 'string'
    && typeof bloco.tipo === 'string' && !!bloco.dados && typeof bloco.dados === 'object');
  if (blocosValidos.length !== blocks.length) throw new TypeError('Documento contém bloco sem id, tipo ou dados válidos.');
  doc.blocks = blocosValidos;
  doc.literal = !!literal;
  doc.nocite = !!nocite;
  doc.estilo = estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = metadadosAcademicos || {};
  doc.extrasCabecalho = extrasCabecalho || {};
  selecao = blocosValidos[0]?.id ?? null;
  fonteRestaurada = undefined;
  _undo = [];
  _redo = [];
  avisarHistorico();
}

export function substituir(blocks: BlocoEstado[]) {
  checkpoint();
  doc.blocks = blocks;
  selecao = blocks[0]?.id ?? null;
}

/**
 * Instala um documento inteiro de uma vez, com UM checkpoint — é o commit do
 * arrasto, que monta o plano antes (`planoDaArvore`, em `ui/listas.js`) e só
 * aqui encosta no estado. Diferente de `substituir`, respeita a seleção que o
 * plano decidiu (o bloco novo que chegou do fluxo, ou a prancha que recebeu a
 * célula).
 */
export function aplicarBlocos(blocks: BlocoEstado[], { selecao: novaSelecao, semHistorico }: { selecao?: string | null; semHistorico?: boolean } = {}) {
  if (!semHistorico) checkpoint();
  doc.blocks = blocks;
  if (novaSelecao !== undefined) selecao = novaSelecao;
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = doc.blocks[0]?.id ?? null;
}
