// filepath: web/src/editar.js
// ============================================================================
// EDIÇÃO NA PRÓPRIA FOLHA
//
// O texto é editado onde ele é lido: clique no parágrafo, no título da seção,
// na nota lateral, na legenda, no código — e digite. O inspetor da direita
// fica só com o que NÃO é texto (coluna, linguagem, URL da imagem).
//
// Três problemas precisam de solução, e é isso que mora aqui:
//
// 1. VAIVÉM ENTRE OS DOIS MUNDOS.
//    O bloco guarda MARCAÇÃO (`**negrito**`, `==keyterm==`, `~nota~`); a folha
//    mostra HTML. Ao editar, o navegador mexe no HTML. Então `paraMarcacao()`
//    converte o DOM de volta para marcação — é o caminho inverso do
//    `inline.js`. Sem isso, o negrito sumiria no primeiro clique fora.
//
// 2. REDESENHAR SEM PERDER O CURSOR.
//    A folha é paginada de novo a cada pausa na digitação (é o que faz o texto
//    refluir para a página seguinte). Redesenhar troca os nós do DOM, e o
//    cursor morre. `guardarCaret()` anota (bloco, campo, ocorrência, posição em
//    caracteres) e `restaurarCaret()` recoloca o cursor no nó novo. Ocorrência
//    conta porque um parágrafo cortado entre páginas aparece em dois lugares.
//
// 3. NÃO REDESENHAR NO MEIO DA DIGITAÇÃO.
//    Redesenho durante composição (tecla morta de acento, IME) come o texto.
//    `compositionstart` segura o redesenho; `compositionend` solta. No código,
//    o redesenho só acontece ao sair do campo: o realce de sintaxe é refeito
//    depois, e o cursor não teria como sobreviver à troca dos `<span>`.
// ============================================================================

import * as st from './state.ts';
import type { BlocoDoc } from './state.ts';
import { atualizarCelulaDaTabela } from './blocks/tabela.mts';
import { CAMPO_UMA_LINHA, CAMPO_TEXTO_CRU, CAMPO_NOTAS, DATA_ATTR, CLASSE_CSS } from './constants.ts';
import { registrarDiagnostico } from './diagnostico.mts';

/** Campos em que Enter confirma, inclusive células de tabela (linhas usam os botões). */
const UMA_LINHA = new Set<string>(CAMPO_UMA_LINHA);
/** Campos cujo texto vem de um `<pre>` (o código: espaço e quebra contam). */
const TEXTO_CRU = new Set<string>(CAMPO_TEXTO_CRU);
const nomeCampo = (campo: string | null | undefined) => String(campo || '').split('.').at(-1) ?? '';

/** Onde uma nota de rodapé mora na marcação (montado pelo `colherNotas` do app). */
export interface InfoNota { texto: string; id?: string; campo: string; indice: number }
export type MapaNotas = Map<number, InfoNota>;

/** Posição do cursor em coordenadas que sobrevivem ao redesenho da folha. */
interface PosicaoCaret { chave: string; ocorrencia: number; offset: number; offsetFim: number; cru: boolean }
interface SegmentoTexto { node: Node; inicio: number; fim: number }
interface MapaTexto { segmentos: SegmentoTexto[]; total: number }
interface PontoTexto { node: Node; offset: number }
interface PontoFonte extends PontoTexto { indice: number; distancia: number }

/** Cursor/seleção de um par remoto, publicado via awareness da sala. */
export interface CursorRemoto {
  clientId: number | string;
  id?: string; campo?: string;
  ancora: number; cabeca: number;
  cor: string; nome: string;
}

/** Seleção local em coordenadas do campo de marcação (não do DOM). */
export interface SelecaoLocal { id?: string; campo?: string; ancora: number | null; cabeca: number | null }

/** Estado de uma composição IME/acento capturada pelo lado colaborativo. */
export interface ComposicaoColaborativa {
  id: string; campo: string | undefined; base: string;
  remocaoOriginal: number; inicio: unknown; fim: unknown;
}

interface CampoAtivo { el: HTMLElement; id?: string; campo?: string; mudou: boolean }
interface DiagnosticoCampo { tag: string; id?: string; campo?: string; active: boolean; dentro: boolean }
interface DiagnosticoSelecao {
  rangeCount: number; active: string | null;
  anchor: DiagnosticoCampo | null; focus: DiagnosticoCampo | null;
  caracteresSelecionados: number;
}

interface OpcoesEditor {
  paginas: HTMLElement;
  redesenhar: () => void;
  notas: () => MapaNotas;
  aoSelecionar?: (id: string | undefined) => void;
  aoEditar?: (id: string, campo: string | undefined, valor: string) => void;
  podeEditar?: () => boolean;
  aoIniciarComposicao?: (id: string, campo: string | undefined, valor: string,
    inicio: number, fim: number) => ComposicaoColaborativa | null;
  aoFinalizarComposicao?: (composicao: ComposicaoColaborativa, id: string,
    campo: string | undefined, valor: string) => unknown;
  aoSelecao?: (selecao: SelecaoLocal | null) => void;
}

const campoDe = (alvo: EventTarget | null): HTMLElement | null =>
  (alvo as Element | null)?.closest?.('[data-campo]') as HTMLElement | null;

// ---------------------------------------------------------------------------
// DOM -> marcação
// ---------------------------------------------------------------------------

/**
 * Converte um nó editado de volta para a marcação do editor.
 * `<b>` vira `**`, `<em>` vira `*`, `<code>` vira crase, `.keyterm` vira `==`,
 * o marcador de nota vira `~texto~` (o texto é recuperado do mapa de notas) e
 * uma quebra de bloco vira linha em branco — que separa parágrafos no modo TeX
 * e é uma quebra de linha no modo literal.
 */
export function paraMarcacao(raiz: HTMLElement, notas: MapaNotas, literal = false) {
  // Equação: o LaTeX está no data-tex; descer no HTML do MathLive devolveria
  // uma sopa de spans. Na raiz (uma fatia que É a equação) volta o LaTeX puro;
  // como filho, volta com os cifrões que a marcação usa.
  if (raiz.hasAttribute?.(DATA_ATTR.TEX)) return raiz.dataset.tex || '';
  let saida = '';
  for (const filho of raiz.childNodes) {
    if (filho.nodeType === 3) {                       // texto
      saida += filho.nodeValue;
      continue;
    }
    if (filho.nodeType !== 1) continue;               // comentário, etc.
    const filhoEl = filho as HTMLElement;
    // Citação e referência: a fonte está no data-*, não no texto renderizado.
    if (filhoEl.hasAttribute(DATA_ATTR.CITE)) {
      const chaves = filhoEl.getAttribute(DATA_ATTR.CITE);
      saida += filhoEl.hasAttribute(DATA_ATTR.CITEONLINE) ? `\\citeonline{${chaves}}` : `\\cite{${chaves}}`;
      continue;
    }
    if (filhoEl.hasAttribute(DATA_ATTR.REF)) {
      const alvo = filhoEl.getAttribute(DATA_ATTR.REF);
      saida += filhoEl.hasAttribute(DATA_ATTR.REFEQ) ? `\\eqref{${alvo}}` : `\\ref{${alvo}}`;
      continue;
    }
    if (filhoEl.hasAttribute(DATA_ATTR.TEX)) {
      const tex = filhoEl.dataset.tex || '';
      const exibicao = filhoEl.classList.contains(CLASSE_CSS.MAT_BLOCO) || filhoEl.classList.contains(CLASSE_CSS.MAT_EXIBICAO);
      saida += exibicao ? `$$${tex}$$` : `$${tex}$`;
      continue;
    }
    const tag = filhoEl.tagName.toLowerCase();
    if (tag === 'br') { saida += '\n'; continue; }
    const dentro = paraMarcacao(filhoEl, notas, literal);
    if (tag === 'div' || tag === 'p') {
      // Limite de bloco no contenteditable: parágrafo novo (modo TeX) ou
      // simples quebra de linha (modo literal, onde cada linha é uma linha).
      const quebra = literal ? '\n' : '\n\n';
      if (saida && !saida.endsWith(quebra)) saida += quebra;
      saida += dentro;
      continue;
    }
    saida += revestir(filhoEl, dentro, notas);
  }
  return normalizar(saida, literal);
}

function revestir(el: HTMLElement, dentro: string, notas: MapaNotas) {
  const cls = el.classList;
  if (cls.contains('keyterm')) return dentro ? `==${dentro}==` : '';
  if (cls.contains('fnmark')) {
    const texto = notas?.get(Number(el.textContent))?.texto ?? '';
    return `~${texto}~`;
  }
  switch (el.tagName.toLowerCase()) {
    case 'b': case 'strong': return dentro ? `**${dentro}**` : '';
    case 'i': case 'em': return dentro ? `*${dentro}*` : '';
    case 'u': return dentro ? `__${dentro}__` : '';
    case 's': case 'strike': case 'del': return dentro ? `~~${dentro}~~` : '';
    case 'code': return dentro ? `\`${dentro}\`` : '';
    default: return dentro;                            // span neutro
  }
}

/** Tira o que o navegador inventa e o TeX ignoraria de qualquer forma. */
function normalizar(texto: string, literal: boolean) {
  const limpo = texto
    .replace(/\u200b/g, '')           // ZWSP do Enter (ver keydown)
    .replace(/\u00a0/g, ' ');         // &nbsp; que o contenteditable semeia
  if (literal) {
    // Modo literal: o que o usuário digitou é o que fica. Só o espaço do FIM
    // cai (é invisível, e o contenteditable costuma semear um).
    return limpo.replace(/[ \t]+$/, '');
  }
  const agressivo = limpo
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[\s]+/, '');
  // A linha em branco do FIM fica: é ela que guarda o parágrafo vazio criado
  // com Enter no fim do texto. Sem isso, apertar Enter e clicar fora faria o
  // parágrafo novo sumir.
  if (/\n$/.test(agressivo)) return agressivo.replace(/\n+$/, '\n\n');
  return agressivo.replace(/[ \t]+$/, '');
}

/**
 * Texto de um `<pre>` (código). Não usa `textContent` porque o navegador
 * representa a quebra de linha como `<br>` ou `<div>` ao digitar.
 */
export function textoDoPre(el: Node) {
  let saida = '';
  for (const no of el.childNodes) {
    if (no.nodeType === 3) { saida += no.nodeValue; continue; }
    if (no.nodeType !== 1) continue;
    const tag = (no as Element).tagName;
    if (tag === 'BR') { saida += '\n'; continue; }
    saida += textoDoPre(no);
    if (tag === 'DIV' || tag === 'P') saida += '\n';
  }
  return saida.replace(/\u00a0/g, ' ');
}

// ---------------------------------------------------------------------------
// Estado <- DOM
// ---------------------------------------------------------------------------

/** Troca a nota na ordem do campo, preservando sua sintaxe original. */
export function trocarNota(marcado: string, indice: number, novoTexto: string) {
  const re = /\\footnote\{|~([^~]+)~/g;
  let i = 0;
  let m;
  while ((m = re.exec(marcado)) !== null) {
    const comando = m[0] === '\\footnote{';
    const inicio = m.index + (comando ? m[0].length : 1);
    let fim = re.lastIndex - 1;
    if (comando) {
      let profundidade = 1;
      fim = inicio;
      while (fim < marcado.length && profundidade > 0) {
        if (marcado[fim] === '{') profundidade += 1;
        else if (marcado[fim] === '}') profundidade -= 1;
        if (profundidade > 0) fim += 1;
      }
      if (profundidade > 0) continue;
      re.lastIndex = fim + 1;
    }
    if (i === indice) {
      return marcado.slice(0, inicio) + novoTexto + marcado.slice(fim);
    }
    i += 1;
  }
  return marcado;
}

// ---------------------------------------------------------------------------
// Cursor
// ---------------------------------------------------------------------------

/** Anota onde o cursor está, em coordenadas que sobrevivem ao redesenho. */
export function guardarCaret(paginas: HTMLElement, _notas?: MapaNotas): PosicaoCaret | null {
  // A seleção antiga da folha não deve roubar o foco de um formulário.
  if (document.activeElement?.matches('input, textarea, select')
      && !paginas.contains(document.activeElement)) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const no = range.startContainer;
  const el = ((no.nodeType === 1 ? no : no.parentElement) as Element | null)?.closest?.('[data-campo]') as HTMLElement | null;
  if (!el || !paginas.contains(el)) return null;
  const antes = range.cloneRange();
  antes.selectNodeContents(el);
  antes.setEnd(range.startContainer, range.startOffset);
  const ateFim = range.cloneRange();
  ateFim.selectNodeContents(el);
  ateFim.setEnd(range.endContainer, range.endOffset);
  const irmaos = [...paginas.querySelectorAll(chaveDe(el))];
  return {
    chave: chaveDe(el),
    ocorrencia: Math.max(0, irmaos.indexOf(el)),
    offset: antes.toString().length,
    // Guardar o fim também: depois de aplicar negrito a seleção continua
    // selecionada, e a barra de formato pode ser usada de novo no mesmo trecho.
    offsetFim: ateFim.toString().length,
    cru: TEXTO_CRU.has(nomeCampo(el.dataset.campo)),
  };
}

function chaveDe(el: HTMLElement) {
  if (el.dataset.nota != null) return `[data-nota="${el.dataset.nota}"]`;
  if (el.hasAttribute('data-tabela-celula')) {
    return `[data-id="${el.dataset.id}"][data-tabela-linha="${el.dataset.tabelaLinha}"][data-tabela-coluna="${el.dataset.tabelaColuna}"]`;
  }
  return `[data-id="${el.dataset.id}"][data-campo="${el.dataset.campo}"]`;
}

/** Recoloca o cursor no nó novo. Devolve true se conseguiu. */
export function restaurarCaret(paginas: ParentNode, p: PosicaoCaret | null) {
  if (!p) return false;
  const candidatos = [...paginas.querySelectorAll<HTMLElement>(p.chave)];
  const alvo = candidatos[Math.min(p.ocorrencia, candidatos.length - 1)];
  if (!alvo) return false;
  const noDoOffset = (alvo: Node, alvoOffset: number): [Node, number] | null => {
    const walker = document.createTreeWalker(alvo, NodeFilter.SHOW_TEXT);
    let acc = 0;
    let no;
    while ((no = walker.nextNode())) {
      const tamanho = (no.nodeValue || '').length;
      const fim = acc + tamanho;
      if (alvoOffset <= fim) return [no, Math.max(0, Math.min(tamanho, alvoOffset - acc))];
      acc = fim;
    }
    return null;
  };
  const inicio = noDoOffset(alvo, p.offset);
  const range = document.createRange();
  if (!inicio) {
    range.selectNodeContents(alvo);
    range.collapse(false);
  } else {
    range.setStart(inicio[0], inicio[1]);
    const fim = (p.offsetFim != null && p.offsetFim > p.offset)
      ? noDoOffset(alvo, p.offsetFim) : null;
    if (fim) range.setEnd(fim[0], fim[1]);
    else range.collapse(true);
  }
  // Reaplique o foco antes da seleção: Chromium pode mover o caret para o
  // início/fim do contenteditable quando ele recebe foco depois do range.
  if (document.activeElement !== alvo) alvo.focus({ preventScroll: true });
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
  // O desenho trocou os nós: quem depende da seleção (a barra de formato)
  // precisa saber que ela foi recolocada nos nós novos.
  document.dispatchEvent(new Event('selectionchange'));
  return true;
}

// ---------------------------------------------------------------------------
// O editor
// ---------------------------------------------------------------------------

/**
 * Liga a edição na folha.
 *
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.paginas   contêiner das folhas (`#paginas`)
 * @param {() => void} opcoes.redesenhar repagina e desenha (o `renderizar`)
 * @param {() => Map} opcoes.notas       mapa número da nota -> { texto, ... }
 * @param {() => void} opcoes.aoSelecionar chamado quando um bloco é clicado
 * @returns {{redesenharComCaret:Function}}
 */
export function criarEditor({ paginas, redesenhar, notas, aoSelecionar, aoEditar, podeEditar, aoIniciarComposicao, aoFinalizarComposicao, aoSelecao }: OpcoesEditor) {
  let ativo: CampoAtivo | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let redesenhando = false;  // estamos nós trocando o DOM
  let compondo = false;      // tecla morta / IME em andamento
  let remotoPendente = false;
  let composicaoColaborativa: ComposicaoColaborativa | null = null;
  let forcarLeitura = false;
  let cursoresRemotos: CursorRemoto[] = [];
  let camadaCursores: HTMLElement | null = null;
  let quadroSelecao = 0;
  let diagnosticoSelecaoLocal: DiagnosticoSelecao | null = null;

  function leituraAtiva() { return forcarLeitura || (podeEditar && !podeEditar()); }

  function atualizarLeitura() {
    const editavel = !leituraAtiva();
    paginas.querySelectorAll('[data-campo][contenteditable]').forEach((el) => {
      const digitar = editavel && !el.hasAttribute(DATA_ATTR.TEX);
      (el as HTMLElement).contentEditable = digitar ? 'true' : 'false';
      el.setAttribute('aria-readonly', digitar ? 'false' : 'true');
    });
  }

  // --- ler o DOM e gravar no estado ---------------------------------------
  function aplicar(el: HTMLElement) {
    if (!el.isConnected && el !== ativo?.el) { /* nó já trocado: ainda dá para ler */ }
    const campo = el.dataset.campo;
    const nota = el.dataset.nota;
    const id = el.dataset.id || notas().get(Number(nota))?.id;
    const bloco = id ? st.blocoPorId(id) : null;
    if (!bloco) return;

    // Nota de rodapé: o texto mora dentro de um `~...~` no campo que a contém.
    if (nota != null) {
      const info = notas().get(Number(nota));
      if (!info) return;
      const bruto = String(bloco.dados[info.campo] ?? '');
      const novo = textoDoPre(el).replace(/\s*\n\s*/g, ' ');
      st.updateDados(bloco.id, info.campo, trocarNota(bruto, info.indice, novo));
      return;
    }

    if (el.hasAttribute('data-tabela-celula')) {
      const valor = paraMarcacao(el, notas(), st.doc.literal).replace(/\s*\n+\s*/g, ' ');
      const tabela = atualizarCelulaDaTabela(bloco.dados.tabela, Number(el.dataset.tabelaLinha), Number(el.dataset.tabelaColuna), valor);
      if (tabela) st.updateDados(bloco.id, 'tabela', tabela);
      return;
    }
    if (campo == null) return;
    if (el.hasAttribute('data-pretextual-direct')) {
      let valor = paraMarcacao(el, notas(), st.doc.literal);
      if (el.hasAttribute('data-pretextual-uma-linha') || UMA_LINHA.has(nomeCampo(campo))) {
        valor = valor.replace(/\s+/gu, ' ').trim();
      }
      st.updateDados(bloco.id, campo, valor);
      return;
    }
    if (TEXTO_CRU.has(nomeCampo(campo))) { st.updateDados(bloco.id, campo, textoDoPre(el)); return; }

    let valor = valorDoCampo(bloco, campo);
    if (UMA_LINHA.has(nomeCampo(campo))) valor = valor.replace(/\s*\n+\s*/g, ' ');
    st.updateDados(bloco.id, campo, valor);
  }

  /**
   * Texto de um campo a partir da folha INTEIRA, não só do elemento focado.
   *
   * Isto é essencial: um bloco de parágrafo com dois parágrafos vira DOIS
   * `<p data-campo="texto">`, e uma lista partida entre páginas vira DOIS
   * `<ul data-campo="itens">`. Gravar só o elemento que estava com o foco
   * apagaria os outros — foi um bug real: digitar no segundo parágrafo e sair
   * do campo apagava o primeiro.
   */
  function valorDoCampo(bloco: BlocoDoc, campo: string) {
    const seletor = `[data-id="${bloco.id}"][data-campo="${campo}"]`;
    // Só as partes de FORA: uma equação dentro do parágrafo tem o mesmo
    // data-campo do parágrafo que a contém, e entraria duas vezes na conta.
    const partes = [...paginas.querySelectorAll<HTMLElement>(seletor)]
      .filter((el) => !el.parentElement?.closest(seletor));
    if (!partes.length) return '';
    // Folhas pré-textuais espelhadas (capa, rosto, ficha, aprovação) contêm cópias
    // independentes do mesmo dado no DOM. Não são partes continuadas de parágrafo
    // e jamais devem ser concatenadas entre si.
    if (partes.some((parte) => parte.hasAttribute('data-pretextual-direct'))) {
      const alvo = (ativo?.el && partes.includes(ativo.el)) ? ativo.el : partes[0];
      let valor = paraMarcacao(alvo, notas(), st.doc.literal);
      if (alvo.hasAttribute('data-pretextual-uma-linha') || UMA_LINHA.has(nomeCampo(campo))) {
        valor = valor.replace(/\s+/gu, ' ').trim();
      }
      return valor;
    }
    if (campo === 'itens') {
      return partes
        .flatMap((parte) => [...parte.querySelectorAll('li')])
        .map((li) => paraMarcacao(li, notas(), st.doc.literal))
        .join('\n');
    }
    const separador = st.doc.literal ? '\n' : (campo === 'legenda' ? ' ' : '\n\n');
    return partes.map((parte, indice) => {
      const texto = paraMarcacao(parte, notas(), st.doc.literal);
      if (indice === 0) return texto;
      // O paginador desenha cada continuação em outro <p>. Isso é uma quebra
// visual de página, não um novo parágrafo do documento. O espaço exato
// fica no atributo porque a fatia do topo da página não o renderiza.
const espacoContinuacao = parte.dataset.continuacaoDe;
      if (espacoContinuacao != null) {
        return `${decodeURIComponent(espacoContinuacao)}${texto}`;
      }
      return `${separador}${texto}`;
    }).join('');
  }

  function offsetFonteNoCampo(el: HTMLElement, node: Node, offset: number) {
    const bloco = st.blocoPorId(el.dataset.id);
    if (!bloco) return null;
    const campo = el.dataset.campo;
    const seletor = `[data-id="${bloco.id}"][data-campo="${campo}"]`;
    const partes = el.hasAttribute('data-pretextual-direct') ? [el] : [...paginas.querySelectorAll<HTMLElement>(seletor)]
      .filter((parte) => !parte.parentElement?.closest(seletor));
    const indice = partes.indexOf(el);
    if (indice < 0) return null;
    let antes = 0;
    const separador = st.doc.literal ? '\n' : (campo === 'legenda' ? ' ' : '\n\n');
    for (let i = 0; i < indice; i += 1) {
      antes += paraMarcacao(partes[i], notas(), st.doc.literal).length;
      const continuacao = partes[i + 1].dataset.continuacaoDe;
      antes += continuacao != null ? decodeURIComponent(continuacao).length : separador.length;
    }
    const prefixo = document.createRange();
    prefixo.selectNodeContents(el);
    prefixo.setEnd(node, offset);
    const recipiente = el.cloneNode(false) as HTMLElement;
    recipiente.append(prefixo.cloneContents());
    return antes + paraMarcacao(recipiente, notas(), st.doc.literal).length;
  }

  function segmentosTexto(el: HTMLElement): MapaTexto {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const segmentos: SegmentoTexto[] = [];
    let total = 0;
    let node;
    while ((node = walker.nextNode())) {
      const tamanho = (node.nodeValue || '').length;
      segmentos.push({ node, inicio: total, fim: total + tamanho });
      total += tamanho;
    }
    return { segmentos, total };
  }

  function pontoVisivel(mapa: MapaTexto, offset: number): PontoTexto | null {
    const indice = Math.max(0, Math.min(mapa.total, offset));
    const trecho = mapa.segmentos.find((item) => indice <= item.fim);
    if (!trecho) {
      const ultimo = mapa.segmentos.at(-1);
      return ultimo ? { node: ultimo.node, offset: (ultimo.node.nodeValue || '').length } : null;
    }
    return { node: trecho.node, offset: Math.max(0, indice - trecho.inicio) };
  }

  function pontoFonte(el: HTMLElement, alvo: number): PontoFonte | null {
    const mapa = segmentosTexto(el);
    if (!mapa.segmentos.length) return null;
    let baixo = 0;
    let alto = mapa.total;
    let melhor: PontoFonte | null = null;
    while (baixo <= alto) {
      const meio = Math.floor((baixo + alto) / 2);
      const ponto = pontoVisivel(mapa, meio);
      if (!ponto) break;
      const indice = offsetFonteNoCampo(el, ponto.node, ponto.offset) ?? 0;
      const distancia = Math.abs(indice - alvo);
      if (!melhor || distancia < melhor.distancia) melhor = { ...ponto, indice, distancia };
      if (indice < alvo) baixo = meio + 1;
      else alto = meio - 1;
    }
    return melhor;
  }

  function limiteFonte(el: HTMLElement): { inicio: number | null; fim: number | null } | null {
    const mapa = segmentosTexto(el);
    if (!mapa.segmentos.length) return null;
    const inicio = pontoVisivel(mapa, 0);
    const fim = pontoVisivel(mapa, mapa.total);
    if (!inicio || !fim) return null;
    return {
      inicio: offsetFonteNoCampo(el, inicio.node, inicio.offset),
      fim: offsetFonteNoCampo(el, fim.node, fim.offset),
    };
  }

  function caixaRemota(classe: string, rect: DOMRect | null | undefined, cursor: CursorRemoto, rotulo = false) {
    if (!rect || (!rect.width && !rect.height)) return;
    const item = document.createElement('div');
    item.className = classe;
    item.dataset.clientId = String(cursor.clientId);
    item.style.setProperty('--cursor-cor', cursor.cor);
    item.style.left = `${rect.left}px`;
    item.style.top = `${rect.top}px`;
    item.style.width = `${Math.max(classe === 'cola-cursor-remoto' ? 2 : 1, rect.width)}px`;
    item.style.height = `${Math.max(1, rect.height)}px`;
    item.title = cursor.nome;
    if (rotulo) {
      const etiqueta = document.createElement('span');
      etiqueta.className = 'cola-cursor-remoto-nome';
      etiqueta.textContent = cursor.nome;
      item.append(etiqueta);
    }
    camadaCursores?.append(item);
  }

  function desenharCursoresRemotos() {
    if (!cursoresRemotos.length) {
      camadaCursores?.remove();
      camadaCursores = null;
      return;
    }
    camadaCursores ||= (() => {
      const camada = document.createElement('div');
      camada.className = 'cola-camada-cursores';
      document.body.append(camada);
      return camada;
    })();
    camadaCursores.replaceChildren();
    for (const cursor of cursoresRemotos) {
      const campos = [...paginas.querySelectorAll<HTMLElement>('[data-id][data-campo]')]
    .filter((el) => el.dataset.id === cursor.id && el.dataset.campo === cursor.campo);
      const segmentos = campos.map((el) => ({ el, ...limiteFonte(el) }))
        .filter((item): item is { el: HTMLElement; inicio: number; fim: number } =>
          Number.isFinite(item.inicio) && Number.isFinite(item.fim));
      if (cursor.ancora !== cursor.cabeca) {
        const inicio = Math.min(cursor.ancora, cursor.cabeca);
        const fim = Math.max(cursor.ancora, cursor.cabeca);
        for (const item of segmentos) {
          const de = Math.max(inicio, item.inicio);
          const ate = Math.min(fim, item.fim);
          if (ate <= de) continue;
          const a = pontoFonte(item.el, de);
          const b = pontoFonte(item.el, ate);
          if (!a || !b) continue;
          const range = document.createRange();
          range.setStart(a.node, a.offset);
          range.setEnd(b.node, b.offset);
          for (const rect of range.getClientRects()) caixaRemota('cola-selecao-remota', rect, cursor);
        }
      }
      const item = segmentos.find((parte) => cursor.cabeca >= parte.inicio && cursor.cabeca <= parte.fim);
      if (!item) continue;
      const ponto = pontoFonte(item.el, cursor.cabeca);
      if (!ponto) continue;
      const range = document.createRange();
      range.setStart(ponto.node, ponto.offset);
      range.collapse(true);
      let rect = range.getBoundingClientRect();
      if (!rect.height) rect = item.el.getBoundingClientRect();
      caixaRemota('cola-cursor-remoto', rect, cursor, true);
    }
  }

  function publicarSelecaoLocal() {
    if (!aoSelecao) return;
    const selecao = window.getSelection();
    const ancoraEl = selecao?.anchorNode
    ? ((selecao.anchorNode.nodeType === 1 ? selecao.anchorNode : selecao.anchorNode.parentElement) as Element | null)?.closest?.('[data-campo]') as HTMLElement | null
    : null;
    const cabecaEl = selecao?.focusNode
    ? ((selecao.focusNode.nodeType === 1 ? selecao.focusNode : selecao.focusNode.parentElement) as Element | null)?.closest?.('[data-campo]') as HTMLElement | null
    : null;
    const dentro = (el: HTMLElement | null) => !!el && paginas.contains(el) && document.activeElement === el;
    diagnosticoSelecaoLocal = {
      rangeCount: selecao?.rangeCount || 0,
      active: document.activeElement?.tagName || null,
      anchor: ancoraEl ? { tag: ancoraEl.tagName, id: ancoraEl.dataset.id, campo: ancoraEl.dataset.campo,
        active: document.activeElement === ancoraEl, dentro: paginas.contains(ancoraEl) } : null,
      focus: cabecaEl ? { tag: cabecaEl.tagName, id: cabecaEl.dataset.id, campo: cabecaEl.dataset.campo,
        active: document.activeElement === cabecaEl, dentro: paginas.contains(cabecaEl) } : null,
      caracteresSelecionados: selecao?.toString().length || 0,
    };
    if (!selecao?.rangeCount || !ancoraEl || !cabecaEl || !dentro(ancoraEl) || !dentro(cabecaEl)
        || ancoraEl.dataset.id !== cabecaEl.dataset.id
        || ancoraEl.dataset.campo !== cabecaEl.dataset.campo) {
      aoSelecao(null);
      return;
    }
    aoSelecao({
      id: ancoraEl.dataset.id,
      campo: ancoraEl.dataset.campo,
      ancora: offsetFonteNoCampo(ancoraEl, selecao.anchorNode!, selecao.anchorOffset),
      cabeca: offsetFonteNoCampo(cabecaEl, selecao.focusNode!, selecao.focusOffset),
    });
  }

  function agendarPublicacaoSelecao() {
    if (!aoSelecao || quadroSelecao) return;
    quadroSelecao = requestAnimationFrame(() => {
      quadroSelecao = 0;
      publicarSelecaoLocal();
    });
  }

  document.addEventListener('selectionchange', agendarPublicacaoSelecao);
  window.addEventListener('scroll', desenharCursoresRemotos, true);
  window.addEventListener('resize', desenharCursoresRemotos);

  // --- redesenho com pausa -------------------------------------------------
  function claro() { if (timer) clearTimeout(timer); }

  function agendar() {
    claro();
    timer = setTimeout(() => {
      if (compondo) return;
      const p = guardarCaret(paginas, notas());
      redesenhando = true;
      try {
        redesenhar();
        restaurarCaret(paginas, p);
      } finally {
        redesenhando = false;
      }
    }, 450);
  }

  // --- eventos -------------------------------------------------------------
  paginas.addEventListener('focusin', (e) => {
    const el = campoDe(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;   // equação: outro editor
    if (leituraAtiva()) { el.blur(); return; }
    ativo = { el, id: el.dataset.id, campo: el.dataset.campo, mudou: false };
    // Código: o realce de sintaxe atrapalha a digitação (o `<span>` do realce
    // captura a tecla). Troca pelo texto puro; o realce volta no redesenho.
    if (TEXTO_CRU.has(nomeCampo(el.dataset.campo))) {
      const b = st.blocoPorId(el.dataset.id);
      if (b) el.textContent = st.lerDados(b, el.dataset.campo ?? '') ?? '';
    }
    aoSelecionar?.(el.dataset.id);
  });

  paginas.addEventListener('input', (e) => {
    const el = campoDe(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;
    // O DOM contém texto de pré-edição enquanto o sistema compõe uma tecla
    // morta/IME. Não o grave sobre o estado que pode já conter updates remotos;
    // a composição final é aplicada pelo callback colaborativo no compositionend.
    if (compondo && composicaoColaborativa) return;
    if (leituraAtiva()) { redesenharComCaret(); return; }
    if (!ativo || ativo.el !== el) ativo = { el, id: el.dataset.id, campo: el.dataset.campo, mudou: false };
    if (!ativo.mudou) { st.checkpoint(); ativo.mudou = true; }   // um desfazer por sessão
    aplicar(el);
    const bloco = st.blocoPorId(el.dataset.id);
    if (bloco) aoEditar?.(bloco.id, el.dataset.campo, String(st.lerDados(bloco, el.dataset.campo ?? '') ?? ''));
    if (TEXTO_CRU.has(nomeCampo(el.dataset.campo))) st.salvar(); // código: só no blur
    else agendar();
  });

  // `focusout` (e não `blur`) porque ele borbulha e traz `relatedTarget`:
  // precisamos saber para ONDE o foco foi antes de decidir redesenhar.
  paginas.addEventListener('focusout', (e) => {
    const el = campoDe(e.target);
    if (!el || redesenhando || el.hasAttribute(DATA_ATTR.TEX)) return;
    aplicar(el);
    claro();
    // Passou de um campo da folha para outro: redesenhar AGORA destruiria o
// campo que acabou de receber o foco (o clique nem chega a completar).
// Nesse caso o redesenho sai na pausa, com o cursor preservado.
const proximo = campoDe(e.relatedTarget);
    if (proximo) { agendar(); return; }
    ativo = null;
    // NÃO redeselha agora. O `focusout` acontece no `mousedown`, e um desenho
    // imediato troca o nó que o usuário está clicando: o `click` seguinte cai
    // no vazio e se perde — foi assim que "clicar na lista com o cursor na
    // folha" deixou de selecionar. O texto já está gravado no estado; o
    // desenho sai quando o clique termina.
    claro();
    timer = setTimeout(() => { if (!redesenhando) redesenhar(); }, 250);
  }, true);

  paginas.addEventListener('keydown', (e) => {
    const el = campoDe(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;
    if (leituraAtiva()) { e.preventDefault(); return; }
    const campo = el.dataset.campo;
    if (e.key === 'Escape') { e.preventDefault(); el.blur(); return; }
    // Código: negrito/itálico/sublinhado não existem no `lstlisting` — e a barra
    // de formato nem aparece ali. Sem isto o navegador enfia um `<b>` no `<pre>`
    // (visível até o próximo redesenho) que não vira marca nenhuma. Só sem Shift:
    // Ctrl+Shift+I é o devtools e Ctrl+Shift+U é o unicode do IBus no Linux.
    if (TEXTO_CRU.has(nomeCampo(campo)) && (e.ctrlKey || e.metaKey) && !e.shiftKey
        && ['b', 'i', 'u'].includes(String(e.key).toLowerCase())) {
      e.preventDefault();
      return;
    }
    if (e.key !== 'Enter') return;
    if (el.hasAttribute('data-pretextual-uma-linha')) { e.preventDefault(); el.blur(); return; }
    if (UMA_LINHA.has(nomeCampo(campo)) || campo === CAMPO_NOTAS) { e.preventDefault(); el.blur(); return; }
    if (TEXTO_CRU.has(nomeCampo(campo))) return;                  // linha nova: natural
    if (st.doc.literal) return;                                  // literal: Enter = quebra de linha
    if (e.shiftKey) return;                                      // Shift+Enter: espaço
    e.preventDefault();
    // O espaço de largura zero DEPOIS das duas quebras é o que segura o
    // parágrafo novo: sem ele o Chromium come a última `<br>` quando a
    // digitação começa (o cursor precisa de um nó de texto para pousar) e o
    // texto novo voltaria para a linha de cima. A marcação ignora o ZWSP.
    document.execCommand('insertHTML', false, '<br><br>\u200b');
  });

  paginas.addEventListener('compositionstart', (e) => {
    compondo = true;
    const el = campoDe(e.target);
    const sel = window.getSelection();
    if (!el || el.hasAttribute(DATA_ATTR.TEX) || !sel?.rangeCount
        || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return;
    const bloco = st.blocoPorId(el.dataset.id);
    if (!bloco) return;
    const range = sel.getRangeAt(0);
    const inicio = offsetFonteNoCampo(el, range.startContainer, range.startOffset);
    const fim = offsetFonteNoCampo(el, range.endContainer, range.endOffset);
    if (inicio == null || fim == null) return;
    const valorBase = el.hasAttribute('data-pretextual-direct')
      ? (el.hasAttribute('data-pretextual-uma-linha') || UMA_LINHA.has(nomeCampo(el.dataset.campo))
          ? paraMarcacao(el, notas(), st.doc.literal).replace(/\s+/gu, ' ').trim()
          : paraMarcacao(el, notas(), st.doc.literal))
      : valorDoCampo(bloco, el.dataset.campo ?? '');
    registrarDiagnostico('editor', 'ime-composicao-inicio', {
    id: bloco.id, campo: el.dataset.campo, inicio, fim, tamanhoBase: valorBase.length,
});
    composicaoColaborativa = aoIniciarComposicao?.(bloco.id, el.dataset.campo, valorBase, inicio, fim) ?? null;
  });
  paginas.addEventListener('compositionend', (e) => {
    const el = campoDe(e.target);
    let aplicouComposicao = false;
    if (composicaoColaborativa && el) {
      const bloco = st.blocoPorId(el.dataset.id);
      if (bloco) {
        const valorFinal = el.hasAttribute('data-pretextual-direct')
          ? (el.hasAttribute('data-pretextual-uma-linha') || UMA_LINHA.has(nomeCampo(el.dataset.campo))
              ? paraMarcacao(el, notas(), st.doc.literal).replace(/\s+/gu, ' ').trim()
              : paraMarcacao(el, notas(), st.doc.literal))
          : valorDoCampo(bloco, el.dataset.campo ?? '');
        registrarDiagnostico('editor', 'ime-composicao-fim', {
    id: bloco.id, campo: el.dataset.campo, tamanhoFinal: valorFinal.length,
});
        aplicouComposicao = !!aoFinalizarComposicao?.(composicaoColaborativa, bloco.id, el.dataset.campo, valorFinal);
      }
    }
    composicaoColaborativa = null;
    compondo = false;
    if (remotoPendente) {
      remotoPendente = false;
      redesenharComCaret();
    }
    if (!aplicouComposicao) agendar();
  });

  function redesenharComCaret() {
    const p = guardarCaret(paginas, notas());
    redesenhando = true;
    try {
      redesenhar();
      restaurarCaret(paginas, p);
    } finally {
      redesenhando = false;
      desenharCursoresRemotos();
    }
  }

  return {
    /** Cancela um desenho agendado (quem vai desenhar agora é o chamador). */
    cancelarPendente: claro,
    /** Redesenha já, guardando e devolvendo o cursor (usado de fora). */
    redesenharComCaret() {
      redesenharComCaret();
    },
    /** Atualiza o campo após update remoto, sem trocar o DOM durante composição. */
    redesenharRemoto() {
      if (compondo) { remotoPendente = true; return; }
      redesenharComCaret();
    },
    mostrarCursoresRemotos(cursores: CursorRemoto[] | null | undefined) {
      cursoresRemotos = Array.isArray(cursores) ? cursores : [];
      desenharCursoresRemotos();
    },
    reposicionarCursoresRemotos: desenharCursoresRemotos,
    diagnosticoSelecaoLocal() { return diagnosticoSelecaoLocal; },
    /** Alterna o contenteditable ao entrar/sair da sala ou aguardar sync. */
    atualizarLeitura,
    forcarLeitura(leitura: unknown) { forcarLeitura = !!leitura; atualizarLeitura(); },
    /** Bloco em edição agora (para o inspetor não roubar o foco). */
    emEdicao() { return ativo; },
  };
}
