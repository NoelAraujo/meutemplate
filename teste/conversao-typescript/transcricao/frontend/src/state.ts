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

import { TIPO_BLOCO, TIPO_LINHA_PRANCHA } from './constants.ts';
import { PERFIL_PADRAO, VERSAO_PERFIL } from './perfis/documento.mts';

export interface BlocoDoc {
  id: string;
  tipo: string;
  dados: Record<string, any>;
  coluna?: string;
  [chave: string]: any;
}

export interface EstadoDoc {
  blocks: BlocoDoc[];
  literal: boolean;
  nocite: boolean;
  estilo: { id: string; versao: number };
  metadadosAcademicos: Record<string, string>;
}

export const doc: EstadoDoc = {
  blocks: [],      // [{ id, tipo, dados, coluna }]
  /**
   * Modo literal: preserva espaços múltiplos e quebras de linha como foram
   * digitados, dentro do mesmo bloco. Desligado (padrão), o texto é composto
   * como o LaTeX compõe: espaços colapsam e linha em branco separa parágrafos.
   * Vale para o documento inteiro; é o botão "texto literal" da barra.
   */
  literal: false,
  /**
   * `\nocite{*}` do BibTeX: lista TODAS as referências declaradas, mesmo as que
   * ninguém citou. Desligado (padrão), a página de Referências traz só as
   * citadas — que é o comportamento do abntex2cite.
   */
  nocite: false,
  estilo: { id: PERFIL_PADRAO, versao: VERSAO_PERFIL },
  metadadosAcademicos: {},
};

/** id do bloco selecionado (só um por vez), ou null. */
export let selecao: string | null = null;

let _undo: string[] = [];
let _redo: string[] = [];

const snapshot = () => JSON.stringify({
  blocks: doc.blocks, literal: doc.literal, nocite: doc.nocite,
  estilo: doc.estilo, metadadosAcademicos: doc.metadadosAcademicos,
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

export function definirEstilo(estilo: { id: string; versao: number } | null, { semHistorico = false } = {}) {
  if (!estilo || typeof estilo.id !== 'string' || !Number.isInteger(estilo.versao)) return false;
  if (doc.estilo?.id === estilo.id && doc.estilo?.versao === estilo.versao) return false;
  if (!semHistorico) checkpoint();
  doc.estilo = { id: estilo.id, versao: estilo.versao };
  return true;
}

export function atualizarMetadadosAcademicos(campo: string | string[], valor: string, { semHistorico = true } = {}) {
  if (typeof campo !== 'string' || !campo || campo.includes('.')) return false;
  if (!semHistorico) checkpoint();
  doc.metadadosAcademicos = { ...doc.metadadosAcademicos, [campo]: String(valor ?? '') };
  return true;
}

export function checkpoint() {
  _undo.push(snapshot());
  if (_undo.length > 120) _undo.shift();
  _redo.length = 0;
}

export function undo() {
  if (!_undo.length) return false;
  _redo.push(snapshot());
  const anterior = JSON.parse(_undo.pop()!);
  doc.blocks = anterior.blocks;
  doc.literal = !!anterior.literal;
  doc.nocite = !!anterior.nocite;
  doc.estilo = anterior.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = anterior.metadadosAcademicos || {};
  doc.nocite = !!anterior.nocite;
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = null;
  return true;
}

export function redo() {
  if (!_redo.length) return false;
  _undo.push(snapshot());
  const proximo = JSON.parse(_redo.pop()!);
  doc.blocks = proximo.blocks;
  doc.literal = !!proximo.literal;
  doc.nocite = !!proximo.nocite;
  doc.estilo = proximo.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = proximo.metadadosAcademicos || {};
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = null;
  return true;
}

/** Cria um bloco. `coluna` só é guardada quando difere do padrão do tipo. */
export function addBlock(tipo: string, dados?: Record<string, any>, coluna?: string) {
  return insertBlockAt(doc.blocks.length, tipo, dados, coluna);
}

/** Mantém novos blocos dentro do fluxo principal, entre a abertura e o fim. */
function limitarIndiceInsercao(indice: number, tipo: string) {
  const pretextual = doc.blocks.findIndex((bloco) => [
    TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP,
].includes(bloco.tipo));
  const primeiraReferencia = doc.blocks.findIndex((bloco) => bloco.tipo === TIPO_BLOCO.REFERENCIA);
  const minimo = pretextual < 0 || tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
    ? 0 : pretextual + 1;
  const maximo = primeiraReferencia < 0 || tipo === TIPO_BLOCO.REFERENCIA
    ? doc.blocks.length : primeiraReferencia;
  return Math.max(minimo, Math.min(maximo, indice));
}

/** Insere no fluxo na posição indicada, com o mesmo histórico de addBlock. */
export function insertBlockAt(indiceOuParams: number | { indice?: number; tipo?: string; dados?: Record<string, any>; coluna?: string; semHistorico?: boolean } | null, tipoArg?: string, dadosArg?: Record<string, any>, colunaArg?: string) {
  const { indice, tipo, dados, coluna, semHistorico }: {
    indice?: number | null; tipo?: string; dados?: Record<string, any>;
    coluna?: string; semHistorico?: boolean;
  } = (typeof indiceOuParams === 'object' && indiceOuParams !== null)
    ? indiceOuParams
    : { indice: indiceOuParams, tipo: tipoArg, dados: dadosArg, coluna: colunaArg };
  if (!semHistorico) checkpoint();
  const id = novoIdBloco();
  const bloco: BlocoDoc = { id, tipo: tipo as string, dados: dados || {} };
  if (tipo === TIPO_BLOCO.REFERENCIA && !bloco.dados.bibtex && !bloco.dados.titulo) {
    bloco.dados.chave ||= id;
    bloco.dados.modoReferencia ||= 'livro';
  }
  if (coluna) bloco.coluna = coluna;
  const solicitada = Math.max(0, Math.min(doc.blocks.length, Math.trunc(indice ?? 0) || 0));
  const posicao = limitarIndiceInsercao(solicitada, tipo as string);
  doc.blocks.splice(posicao, 0, bloco);
  selecao = id;
  return id;
}

/**
 * Remove um bloco. `semHistorico` é para quem já fez UM checkpoint e vai mexer
 * em vários blocos (o arrasto de uma célula para dentro/fora da prancha).
 */
export function removeBlock(id: string | null, { semHistorico = false } = {}) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  if (!semHistorico) checkpoint();
  doc.blocks.splice(i, 1);
  if (selecao === id) selecao = doc.blocks[Math.min(i, doc.blocks.length - 1)]?.id ?? null;
}

export function moveBlock(id: string | null, delta: number) {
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
export function reordenar(ids: string[], { semHistorico = false } = {}) {
  const restantes = new Map<string, BlocoDoc>(doc.blocks.map((b): [string, BlocoDoc] => [b.id, b]));
  const novo: BlocoDoc[] = [];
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

export function duplicateBlock(id: string | null) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  checkpoint();
  const copia = structuredClone(doc.blocks[i]);
  copia.id = novoIdBloco();
  doc.blocks.splice(i + 1, 0, copia);
  selecao = copia.id;
}

const observadoresDados = new Set<(mudanca: { bloco: BlocoDoc | null; campo: string; escopo?: string }) => void>();

/** Observa alterações locais já aplicadas, inclusive campos aninhados. */
export function observarDados(callback: (mudanca: { bloco: BlocoDoc | null; campo: string; escopo?: string }) => void) {
  observadoresDados.add(callback);
  return () => observadoresDados.delete(callback);
}

export function updateDados(id: string | null, campo: string, valor: unknown, { remoto = false } = {}) {
  const atualizado = aplicarDados(id, campo, valor);
  if (atualizado && !remoto) {
    const bloco = blocoPorId(id);
    for (const callback of observadoresDados) callback({ bloco, campo });
  }
  return atualizado;
}

function aplicarDados(id: string | null, campo: string, valor: unknown) {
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
  const indiceAutor = /^autores\.(\d+)$/u.exec(campo);
  if (indiceAutor) {
    const indice = Number(indiceAutor[1]);
    if (!Array.isArray(b.dados.autores)) {
      b.dados.autores = [b.dados.autor, b.dados.autor2].filter((autor) => autor != null && String(autor).trim()).slice(0, 5);
      if (!b.dados.autores.length) b.dados.autores = [''];
    }
    if (indice > 4 || indice >= b.dados.autores.length) return false;
    b.dados.autores[indice] = String(valor ?? '').replace(/\s+/gu, ' ').trim();
    return true;
  }
  if (campo === 'autores') {
    if (!Array.isArray(valor)) return false;
    b.dados.autores = valor.slice(0, 5).map((autor) => String(autor ?? '').replace(/\s+/gu, ' ').trim());
    if (!b.dados.autores.length) b.dados.autores = [''];
    return true;
  }
  if (campo.startsWith('linhas.')) {
    const [, linhaId, tipo, chave] = campo.split('.');
    const item = b.dados.linhas?.find((linha: {
    id: string;
}) => linha.id === linhaId)?.[tipo];
    if (!item || ![TIPO_LINHA_PRANCHA.FIGURA, TIPO_LINHA_PRANCHA.CODIGO].includes(tipo) || !Object.hasOwn(item, chave)) return false;
    item[chave] = valor;
    return true;
  }
  b.dados[campo] = valor;
  return true;
}

export function lerDados(bloco: { dados: Record<string, any> }, campo: string) {
  const parteLista = /^(abreviaturas|siglas|simbolos)\.(\d+)\.(codigo|descricao)$/u.exec(campo);
  if (parteLista) {
    const [, chave, indiceTexto, parte] = parteLista;
    const linha = String(bloco.dados[chave] || '').split(/\r?\n/u).filter((valor) => valor.trim())[Number(indiceTexto)] || '';
    const [codigo, ...descricao] = linha.split(/\s*[—–]\s*|\s+-\s+/u);
    return parte === 'codigo' ? codigo || '' : descricao.join(' — ') || '';
  }
  const indiceAutor = /^autores\.(\d+)$/u.exec(campo);
  if (indiceAutor) return bloco.dados.autores?.[Number(indiceAutor[1])];
  if (!campo.startsWith('linhas.')) return bloco.dados[campo];
  const [, linhaId, tipo, chave] = campo.split('.');
  return bloco.dados.linhas?.find((linha: { id: string }) => linha.id === linhaId)?.[tipo]?.[chave];
}

export function setColuna(id: string | null, coluna: string) {
  const b = doc.blocks.find((x) => x.id === id);
  if (!b) return;
  checkpoint();
  b.coluna = coluna;
  for (const callback of observadoresDados) callback({ bloco: b, campo: 'coluna', escopo: 'bloco' });
}

export function blocoPorId(id: string | null | undefined) { return doc.blocks.find((b) => b.id === id) || null; }

// ---------------------------------------------------------------------------
// LINHAS DA PRANCHA (as células) — o arrasto e os botões da barra lateral.
//
// Quem mexe numa linha sozinha (o ✕ e o ↗ da lista) faz o checkpoint normal. O
// ARRASTO, que mexe em várias de uma vez, faz UM checkpoint no começo e passa
// `semHistorico: true` no resto: um arrasto é UM passo do desfazer.
// ---------------------------------------------------------------------------

/** A prancha (bloco) dona da linha, ou null. */
export function pranchaDaLinha(linhaId: string | null) {
  return doc.blocks.find((b) => b.dados?.linhas?.some((l: { id?: string }) => l?.id === linhaId)) || null;
}

/** A lista VIVA das linhas da prancha (quem reescreve é o `definirLinhas`). */
export function linhasDaPrancha(id: string | null) {
  const linhas = blocoPorId(id)?.dados?.linhas;
  return Array.isArray(linhas) ? linhas : null;
}

/**
 * Tira a linha de QUALQUER prancha e devolve `{ linha, pranchaId, indice }`.
 * A busca é no documento todo porque o arrasto pode mudá-la de dona (de uma
 * prancha para outra).
 */
export function tirarLinha(linhaId: string | null, { semHistorico = false } = {}) {
  for (const b of doc.blocks) {
    const linhas = b.dados?.linhas;
    if (!Array.isArray(linhas)) continue;
    const i = linhas.findIndex((l) => l?.id === linhaId);
    if (i < 0) continue;
    if (!semHistorico) checkpoint();
    return { linha: linhas.splice(i, 1)[0], pranchaId: b.id, indice: i };
  }
  return null;
}

/** Troca todas as linhas da prancha pela lista nova (a ordem que veio do DOM). */
export function definirLinhas(pranchaId: string | null, linhas: unknown, { semHistorico = false } = {}) {
  const b = blocoPorId(pranchaId);
  if (!b || b.tipo !== TIPO_BLOCO.PRANCHA || !Array.isArray(linhas)) return false;
  if (!semHistorico) checkpoint();
  b.dados.linhas = linhas;
  return true;
}

/** Move a linha uma posição (os botões ↑↓ da lista). */
export function moverLinha(linhaId: string | null, delta: number) {
  const b = pranchaDaLinha(linhaId);
  const linhas = b?.dados?.linhas;
  if (!linhas) return false;
  const i = linhas.findIndex((l: { id: string }) => l?.id === linhaId);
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

export function salvar() {
  try { localStorage.setItem(CHAVE, snapshot()); } catch { /* cota cheia: ignora */ }
}

/**
 * @param {object} registry catálogo, para descartar tipos que não existem mais
 */
export function carregar(registry: Record<string, unknown>) {
  try {
    const cru = localStorage.getItem(CHAVE);
    if (!cru) return false;
    const anterior = JSON.parse(cru);
    if (!Array.isArray(anterior.blocks)) return false;
    doc.blocks = anterior.blocks.filter((b: { tipo: string; dados: Record<string, any> }) => b && registry[b.tipo] && typeof b.dados === 'object');
    doc.literal = !!anterior.literal;
    doc.nocite = !!anterior.nocite;
    doc.estilo = anterior.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
    doc.metadadosAcademicos = anterior.metadadosAcademicos || {};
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
export function carregarDocumento({ blocks, literal, nocite, estilo, metadadosAcademicos }: { blocks: BlocoDoc[]; literal?: boolean; nocite?: boolean; estilo?: { id: string; versao: number }; metadadosAcademicos?: Record<string, string> }) {
  doc.blocks = blocks;
  doc.literal = !!literal;
  doc.nocite = !!nocite;
  doc.estilo = estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
  doc.metadadosAcademicos = metadadosAcademicos || {};
  selecao = blocks[0]?.id ?? null;
  _undo = [];
  _redo = [];
}

export function substituir(blocks: BlocoDoc[]) {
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
export function aplicarBlocos(blocks: BlocoDoc[], { selecao: novaSelecao }: { selecao?: string | null } = {}) {
  checkpoint();
  doc.blocks = blocks;
  if (novaSelecao !== undefined) selecao = novaSelecao;
  if (!doc.blocks.some((b) => b.id === selecao)) selecao = doc.blocks[0]?.id ?? null;
}
