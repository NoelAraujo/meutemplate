// filepath: web/src/ui/listas-render.ts
// ============================================================================
// A RENDERIZAÇÃO DA LISTA — o HTML das linhas, dos grupos e das células.
//
// Fica separado do wiring (`ui/listas.ts`): as funções daqui produzem
// elementos/HTML a partir de dados, sem guardar estado nem registrar eventos.
// O único estado que precisam vem no `ContextoDeRender` (seleção, numeros do
// paginador, célula escolhida, metadados do material e perfil ativo).
//
// O texto do autor sempre entra escapado por `esc`.
// ============================================================================

import { esc } from '../esc.ts';
import { textoSimples } from '../inline.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { blocks } from '../blocks/registry.ts';
import {
  ROTULO_PAPEL, blocoVisivel, materialDoDocumento, nomeDoGrupo, papelDoBloco,
} from '../material.mts';
import type { LinhaPrancha } from '../blocks/prancha.mts';
import type { BlocoDaLista, CelulaEscolhida } from './listas-plano.mts';

/** A seta de abrir/fechar de uma linha com filhos. */
const SETA_DA_LINHA = '<button type="button" class="chev" aria-expanded="false" '
  + 'aria-label="Abrir ou fechar" title="Abrir ou fechar"></button>';

/** Os botões de ação de uma linha (bloco, capítulo ou seção — é o mesmo). */
const ACOES_DA_LINHA = '<span class="acoes">'
  + '<button class="icone" data-act="dup"  title="Duplicar">⎘</button>'
  + '<button class="icone" data-act="del"  title="Excluir">✕</button>'
  + '</span>';

/** A numeração do paginador, por chave de quadro. */
export type Numeros = Map<string, unknown>;

/** O que a lista lê da definição de um bloco (o catálogo é montado de módulos). */
export interface DefinicaoDaLista {
  label: string;
  foraDoFluxo?: unknown;
  resumo?: (b: BlocoDaLista | undefined, ctx: { numeros: Numeros }) => string;
}

/** Acesso indexado ao catálogo: o tipo de cada entrada vem do módulo do bloco. */
export const definicaoDaLista = (tipo: string): DefinicaoDaLista | undefined =>
  (blocks as Record<string, DefinicaoDaLista | undefined>)[tipo];

/** O que desce para as linhas (estado vivo do desenho, não lido de globais). */
export interface ContextoDeRender {
  numeros: Numeros;
  selecao?: string | null;
  celulaAtual?: CelulaEscolhida | null;
  metadadosAcademicos?: unknown;
  estiloId?: string;
}

/**
 * Um grupo da lista do fluxo: o cabeçalho da página e a lista dos blocos que
 * começam nela. Sem página conhecida (paginação falhou), sai sem cabeçalho.
 */
export function grupoDePagina(
  pagina: number | null | undefined,
  linhas: HTMLLIElement[],
  { posTextual = null, titulo = null, selecao = null }: {
    posTextual?: { id: string; campo?: string; grupo?: string; letra?: string; tipoElemento?: string; marcadorId?: string } | null;
    titulo?: string | null;
    selecao?: string | null;
  } = {},
): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'pagina-grupo nivel';
  // A chave do abrir/fechar é o PRIMEIRO bloco do grupo, e não o número da
  // página: o número muda a cada edição (o paginador refaz as páginas), e a
  // página aberta fecharia sozinha no meio do trabalho.
  li.dataset.grupo = linhas[0]?.dataset.id || `p${pagina}`;
  if (posTextual) {
    li.classList.add('pagina-grupo-pos-textual');
    li.dataset.posTextualId = posTextual.id;
    li.dataset.posTextualCampo = posTextual.campo;
    li.dataset.posTextualGrupo = posTextual.grupo;
    li.dataset.posTextualLetra = posTextual.letra;
    li.dataset.posTextualTipo = posTextual.tipoElemento;
    if (posTextual.marcadorId) li.dataset.posTextualMarcador = posTextual.marcadorId;
  }
  if (linhas.some((linha) => linha.dataset.id === selecao)) li.classList.add('pagina-atual');
  if (pagina !== null || posTextual?.marcadorId) {
    li.dataset.pagina = String(pagina);
    const nome = titulo || `Página ${String(pagina).padStart(2, '0')}`;
    li.innerHTML = SETA_DA_LINHA
      + `<button type="button" class="pagina-cabecalho" title="${posTextual?.marcadorId ? 'Selecionar elemento pós-textual' : 'Ir para esta página'}">`
      + `<span class="pagina-titulo">${esc(nome)}</span><span class="pagina-seta" aria-hidden="true">›</span>`
      + '</button>';
  } else if (titulo) {
    li.innerHTML = SETA_DA_LINHA
      + `<div class="pagina-cabecalho pagina-cabecalho-pos-textual"><span class="pagina-titulo">${esc(titulo)}</span></div>`;
  } else {
    // Sem cabeçalho não há como reabrir: o grupo fica aberto para sempre.
    li.classList.add('aberto');
  }
  const ol = document.createElement('ol');
  ol.className = 'pagina-blocos';
  if (pagina !== null) ol.setAttribute('aria-label', `Blocos da página ${pagina}`);
  for (const linha of linhas) ol.appendChild(linha);
  // O envelope `.filhos` é quem anima a altura ao abrir e fechar (ver ui.css).
  const filhos = document.createElement('div');
  filhos.className = 'filhos';
  filhos.appendChild(ol);
  li.appendChild(filhos);
  return li;
}

/**
 * As marcas do material na linha: o papel do bloco e o grupo a que ele
 * pertence. Sem marcação não há marca — a lista não inventa categoria.
 */
export function marcaMaterial(b: BlocoDaLista): string {
  const papel = papelDoBloco(b);
  const grupo = nomeDoGrupo(b);
  return (papel
    ? `<span class="marca marca-papel" title="Papel marcado pelo autor no material">${esc(ROTULO_PAPEL[papel])}</span> `
    : '')
    + (grupo
      ? `<span class="marca marca-grupo" title="Blocos com este nome formam um grupo (exercício)">${esc(grupo)}</span> `
      : '');
}

/** Uma linha da lista de blocos (serve para as duas listas). */
export function linhaDeBloco({ b, ordem, ctx, citadas }: {
  b: BlocoDaLista | undefined;
  ordem: number;
  ctx: ContextoDeRender;
  citadas: Set<unknown>;
}): HTMLLIElement {
  const def = definicaoDaLista(b!.tipo)!;
  let resumo = '';
  try { resumo = def.resumo ? def.resumo(b, ctx) : ''; } catch { resumo = ''; }
  // Na linha de uma referência, diga se ela está citada: sem citação, a entrada
  // NÃO aparece na página de Referências.
  let marca = '';
  if (b!.tipo === TIPO_BLOCO.REFERENCIA) {
    const citada = citadas.has(String(b!.dados.chave || '').trim());
    marca = citada
      ? '<span class="marca marca-citada" title="Citada: entra na página de Referências">citada</span>'
      : '<span class="marca marca-nao" title="Ninguém citou esta chave: ela não entra na página de Referências">não citada</span>';
  }
  const li = document.createElement('li');
  li.dataset.id = b!.id;
  if (b!.dados?._oculto === true) li.classList.add('bloco-oculto');
  // A versão do material pode omitir o bloco da folha sem tirá-lo do projeto:
  // a linha continua aqui, apagada, com o papel e o grupo que o autor marcou.
  if (!blocoVisivel(b!, materialDoDocumento(ctx.metadadosAcademicos))) {
    li.classList.add('bloco-fora-da-versao');
  }
  li.setAttribute('aria-selected', String(b!.id === ctx.selecao));
  const nomeBloco = b!.tipo === TIPO_BLOCO.PRANCHA && ctx.estiloId !== 'artbook'
    ? 'Figura composta' : def.label;
  li.innerHTML = `<span class="ord" title="Arraste para mover">${ordem}</span>`
    + `<span class="rot">${b!.dados?._oculto === true ? '<span class="marca marca-oculto" title="Não aparece na folha nem na impressão">oculto</span> ' : ''}${marcaMaterial(b!)}${marca} ${b!.tipo === TIPO_BLOCO.REFERENCIA ? '' : `<b>${esc(nomeBloco)}</b> `}<span>${esc(resumo)}</span></span>`
    + ACOES_DA_LINHA;
  // A prancha abre a sublista das células dela embaixo do próprio nome.
  if (b!.tipo === TIPO_BLOCO.PRANCHA) li.appendChild(listaDeCelulas(b!, ctx));
  return li;
}

/**
 * A sublista com as LINHAS da prancha (as células dela, na ordem da página).
 * É a lista que recebe e devolve blocos no arrasto.
 */
function listaDeCelulas(b: BlocoDaLista, ctx: ContextoDeRender): HTMLOListElement {
  const ol = document.createElement('ol');
  ol.className = 'prancha-filhos';
  ol.dataset.dona = b.id;
  ol.setAttribute('aria-label', 'Conteúdo da prancha');
  (b.dados.linhas || []).forEach((linha, i) => ol.appendChild(linhaDeCelula(b, linha, i + 1, ctx)));
  return ol;
}

/** Uma linha (célula) dentro da prancha, na lista da barra. */
export function linhaDeCelula(b: BlocoDaLista, linha: LinhaPrancha, ordem: number, ctx: ContextoDeRender): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'linha-filha';
  li.dataset.linha = linha.id;
  li.dataset.dona = b.id;
  // A linha do modelo Livre pode ter figura E código: o rótulo diz os dois.
  const nome = linha.figura && linha.codigo ? 'Figura + Programa'
    : (linha.figura ? 'Figura' : (linha.codigo ? 'Programa' : 'Célula'));
  const atual = ctx.celulaAtual;
  li.setAttribute('aria-selected', String(!!atual && atual.id === b.id && atual.linha === linha.id));
  li.innerHTML = `<span class="ord" title="Arraste para mover dentro da prancha">${ordem}</span>`
    + `<span class="rot"><b>${esc(nome)}</b> <span>${esc(resumoDaLinha(b, linha, ctx))}</span></span>`
    + '<span class="acoes">'
    + '<button class="icone" data-act="up"   title="Subir na prancha">↑</button>'
    + '<button class="icone" data-act="down" title="Descer na prancha">↓</button>'
    + '<button class="icone" data-act="out"  title="Tirar da prancha (vira bloco do fluxo)">↗</button>'
    + '<button class="icone" data-act="del"  title="Remover da prancha">✕</button>'
    + '</span>';
  return li;
}

/**
 * O resumo de uma linha da prancha: o número que ela tem na folha (Figura 3,
 * Programa 2 — vem do paginador, igual ao do PDF) e o começo do texto.
 */
export function resumoDaLinha(
  b: BlocoDaLista,
  linha: LinhaPrancha,
  ctx: { numeros: Numeros },
): string {
  const partes: string[] = [];
  if (linha.figura) {
    const nome = String(ctx.numeros.get(`${b.id}:${linha.id}:figura`) || 'Figura');
    const texto = textoSimples(linha.figura.legendaFigura || '').slice(0, 30);
    partes.push(texto ? `${nome} · ${texto}` : nome);
  }
  if (linha.codigo) {
    const nome = String(ctx.numeros.get(`${b.id}:${linha.id}:codigo`) || 'Programa');
    const primeira = String(linha.codigo.codigo || '').split('\n')[0].slice(0, 24);
    partes.push(`${nome} · ${linha.codigo.linguagem || 'texto'}${primeira ? ` · ${primeira}` : ''}`);
  }
  return partes.join('  +  ') || 'célula vazia';
}
