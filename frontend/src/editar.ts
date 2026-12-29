import { editarReferencia } from './referencia-na-folha.mts';
import type { EstiloCitacao } from './perfis/estilo-citacao.mts';
import { tamanhoInline } from './tamanhos-inline.mts';
import { fonteInline } from './fontes-inline.mts';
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
import { renomearAtividade } from './blocks/cronograma.mts';
import { atualizarCelulaDaTabela } from './blocks/tabela.mts';
import { CAMPO_UMA_LINHA, CAMPO_TEXTO_CRU, CAMPO_NOTAS, DATA_ATTR, CLASSE_CSS } from './constants.ts';
import { registrarDiagnostico } from './diagnostico.mts';
import { criarMapeamentoRevisoes } from './revisoes/mapeamento.ts';
import { trazerFolhaDe } from './ui/folha-unica.mts';
import { parteDaPosicao, posicaoNoTodo, type ParteDeTexto } from './caret-partes.mts';

export type Nota = { id?: string; texto?: string; campo: string; indice: number };
export type MapaNotas = ReadonlyMap<number, Nota>;
export type PontoCaret = {
  chave: string; ocorrencia: number; offset: number; offsetFim: number; cru: boolean; aposMarca?: boolean;
  /** Posição no texto inteiro, quando o campo pode se partir entre folhas (ver caret-partes.mts). */
  noTodo?: { inicio: number; fim: number };
};
type BlocoEditavel = { id: string; tipo: string; dados: Record<string, unknown> };
type CampoAtivo = { id: string | undefined; campo: string | undefined; el: HTMLElement; mudou: boolean };
type SegmentoTexto = { node: Text; inicio: number; fim: number };
type MapaTexto = { segmentos: SegmentoTexto[]; total: number };
type PontoTexto = { node: Text; offset: number };
type PontoFonte = PontoTexto & { indice: number; distancia: number };
export type CursorRemoto = {
  id: string;
  campo?: string;
  ancora: number;
  cabeca: number;
  clientId: number;
  cor: string;
  nome: string;
};
export type SelecaoLocal = { id: string; campo: string; ancora: number | null; cabeca: number | null };
type OpcoesEditor = {
  paginas: HTMLElement;
  redesenhar: () => void;
  notas: () => MapaNotas;
  aoSelecionar?: (id: string | undefined) => void;
  avisar?: (texto: string) => void;
  aoEditar?: (id: string, campo: string | undefined, valor: string) => void;
  podeEditar?: () => boolean;
  aoIniciarComposicao?: (id: string, campo: string | undefined, valor: string, inicio: number, fim: number) => unknown;
  aoFinalizarComposicao?: (composicao: unknown, id: string, campo: string | undefined, valor: string) => boolean;
  aoSelecao?: (selecao: SelecaoLocal | null) => void;
};

type DiagnosticoSelecao = {
  rangeCount: number;
  active: string | null;
  anchor: Record<string, unknown> | null;
  focus: Record<string, unknown> | null;
  caracteresSelecionados: number;
};

function blocoEditavelPorId(id: string | undefined): BlocoEditavel | null {
  if (!id) return null;
  const valor: unknown = st.blocoPorId(id);
  if (!valor || typeof valor !== 'object') return null;
  const registro = valor as Record<string, unknown>;
  if (typeof registro.id !== 'string' || typeof registro.tipo !== 'string'
      || !registro.dados || typeof registro.dados !== 'object') return null;
  return { id: registro.id, tipo: registro.tipo, dados: registro.dados as Record<string, unknown> };
}

function campoEditavelDoEvento(alvo: EventTarget | null): HTMLElement | null {
  return alvo instanceof Element ? alvo.closest<HTMLElement>('[data-campo]') : null;
}

function campoEditavelDaSelecao(no: Node | null): HTMLElement | null {
  const elemento = no?.nodeType === Node.ELEMENT_NODE ? no as Element : no?.parentElement;
  return elemento?.closest<HTMLElement>('[data-campo]') ?? null;
}

/** Campos em que Enter confirma, inclusive células de tabela (linhas usam os botões). */
const UMA_LINHA = new Set<string>(CAMPO_UMA_LINHA);
/** Campos cujo texto vem de um `<pre>` (o código: espaço e quebra contam). */
const TEXTO_CRU = new Set<string>(CAMPO_TEXTO_CRU);
const nomeCampo = (campo: string | undefined): string => String(campo || '').split('.').at(-1) ?? '';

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
export function paraMarcacao(raiz: HTMLElement, notas: MapaNotas, literal = false, suave = false): string {
  // Equação: o LaTeX está no data-tex; descer no HTML do MathLive devolveria
  // uma sopa de spans. Na raiz (uma fatia que É a equação) volta o LaTeX puro;
  // como filho, volta com os cifrões que a marcação usa.
  if (raiz.hasAttribute?.(DATA_ATTR.TEX)) return raiz.dataset.tex || '';
  let saida = '';
  // Fim do último `\\tamanho{…}{…}` escrito: a folha desenha palavra por palavra, e
  // vizinhas do mesmo tamanho voltam a ser um trecho só (com o espaço dentro).
  let anterior = { pt: 0, fim: 0 };
  for (const filho of raiz.childNodes) {
    if (filho.nodeType === 3) {                       // texto
      saida += filho.nodeValue;
      continue;
    }
    if (filho.nodeType !== 1) continue;               // comentário, etc.
    const elemento = filho as HTMLElement;
    // A proposta é uma camada de revisão; o campo continua serializando só
    // o texto original até o autor aceitar a mudança.
    if (elemento.hasAttribute('data-revisao-novo') || elemento.hasAttribute('data-revisao-ui')) continue;
    // Citação e referência: a fonte está no data-*, não no texto renderizado.
    if (elemento.hasAttribute(DATA_ATTR.CITE)) {
      const chaves = elemento.getAttribute(DATA_ATTR.CITE);
      saida += elemento.hasAttribute(DATA_ATTR.CITEONLINE) ? `\\citeonline{${chaves}}` : `\\cite{${chaves}}`;
      continue;
    }
    if (elemento.hasAttribute('data-lacuna')) {
      saida += `{{${elemento.getAttribute('data-lacuna')}}}`;
      continue;
    }
    if (elemento.hasAttribute(DATA_ATTR.REF)) {
      const alvo = elemento.getAttribute(DATA_ATTR.REF);
      saida += elemento.hasAttribute(DATA_ATTR.REFEQ) ? `\\eqref{${alvo}}` : `\\ref{${alvo}}`;
      continue;
    }
    if (elemento.hasAttribute(DATA_ATTR.TEX)) {
      const tex = elemento.dataset.tex || '';
      const exibicao = elemento.classList.contains(CLASSE_CSS.MAT_BLOCO) || elemento.classList.contains(CLASSE_CSS.MAT_EXIBICAO);
      saida += exibicao ? `$$${tex}$$` : `$${tex}$`;
      continue;
    }
    const tag = elemento.tagName.toLowerCase();
    if (tag === 'br') { saida += '\n'; continue; }
    // Trecho de página compilada: o espaço na ponta dele separa palavras do parágrafo.
    const dentro = paraMarcacao(elemento, notas, literal, suave || elemento.classList.contains('linha-latex'));
    if (tag === 'div' || tag === 'p') {
      // Limite de bloco no contenteditable: parágrafo novo (modo TeX) ou
      // simples quebra de linha (modo literal, onde cada linha é uma linha).
      const quebra = literal ? '\n' : '\n\n';
      if (saida && !saida.endsWith(quebra)) saida += quebra;
      saida += dentro;
      continue;
    }
    const pt = dentro ? tamanhoInline(elemento.dataset.tamanhoInline) : undefined;
    if (pt && pt === anterior.pt && /^ *$/u.test(saida.slice(anterior.fim))) {
      saida = `${saida.slice(0, anterior.fim - 1)}${saida.slice(anterior.fim)}${dentro}}`;
    } else saida += revestir(elemento, dentro, notas);
    if (pt) anterior = { pt, fim: saida.length };
  }
  return normalizar(saida, literal, suave);
}

function revestir(el: HTMLElement, dentro: string, notas: MapaNotas): string {
  const fonte = fonteInline(el.dataset.fonteInline);
  if (fonte) return dentro ? `\\fonte{${fonte.id}}{${dentro}}` : '';
  const tamanho = tamanhoInline(el.dataset.tamanhoInline);
  if (tamanho) return dentro ? `\\tamanho{${tamanho}}{${dentro}}` : '';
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

/**
 * Tira o que o navegador inventa e o TeX ignoraria de qualquer forma.
 *
 * `suave` é o modo de DIGITAÇÃO: só o ZWSP sai e o &nbsp; vira espaço. Colapsar espaços no meio enquanto a pessoa digita apagava o segundo
 * espaço antes de ela terminar de pensar — o texto era normalizado a cada
 * tecla. A composição do LaTeX (espaços colapsados, linha em branco separando
 * parágrafos) acontece quando o cursor SAI do bloco.
 */
function normalizar(texto: string, literal: boolean, suave = false): string {
  const limpo = texto
    .replace(/\u200b/g, '')           // ZWSP do Enter (ver keydown)
    .replace(/\u00a0/g, ' ');         // &nbsp; que o contenteditable semeia
  if (literal || suave) {
    // O espaço final também pertence à edição: a próxima palavra vem depois dele.
    return limpo;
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
export function textoDoPre(el: HTMLElement): string {
  let saida = '';
  for (const no of el.childNodes) {
    if (no.nodeType === 3) { saida += no.nodeValue; continue; }
    if (no.nodeType !== 1) continue;
    const elemento = no as HTMLElement;
    if (elemento.hasAttribute('data-revisao-novo') || elemento.hasAttribute('data-revisao-ui')) continue;
    const tag = elemento.tagName;
    if (tag === 'BR') { saida += '\n'; continue; }
    saida += textoDoPre(elemento);
    if (tag === 'DIV' || tag === 'P') saida += '\n';
  }
  return saida.replace(/\u00a0/g, ' ');
}

// ---------------------------------------------------------------------------
// Estado <- DOM
// ---------------------------------------------------------------------------

/** Troca a nota na ordem do campo, preservando sua sintaxe original. */
export function trocarNota(marcado: string, indice: number, novoTexto: string): string {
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

const semAncora = (texto: string): string => texto.replace(/\u200b/g, '');

/**
 * As partes de um campo que se divide entre folhas, na ordem. `null` para o que
 * só repete o mesmo dado (espelhos da capa e do rosto, notas, células).
 */
function partesDoCampo(irmaos: HTMLElement[], el: HTMLElement): HTMLElement[] | null {
  if (el.dataset.nota != null || el.hasAttribute('data-tabela-celula') || el.hasAttribute('data-cronograma-atividade')) return null;
  if (el.hasAttribute('data-parte-pretextual')) return irmaos.filter((parte) => parte.hasAttribute('data-parte-pretextual'));
  if (irmaos.some((parte) => parte.hasAttribute('data-pretextual-direct'))) return null;
  return irmaos.filter((parte) => !irmaos.some((outro) => outro !== parte && outro.contains(parte)));
}

const medirPartes = (partes: HTMLElement[]): ParteDeTexto[] => partes.map((parte) => ({
  tamanho: semAncora(parte.textContent ?? '').length,
  corte: decodeURIComponent(parte.dataset.continuacaoDe ?? '').length,
}));

/** Anota onde o cursor está, em coordenadas que sobrevivem ao redesenho.
 *  O mapa de notas fica na assinatura por simetria com quem restaura o caret,
 *  mas os offsets são medidos no DOM — ele não é lido aqui. */
export function guardarCaret(paginas: HTMLElement, _notas: MapaNotas): PontoCaret | null {
  // A seleção antiga da folha não deve roubar o foco de um formulário.
  if (document.activeElement?.matches('input, textarea, select')
      && !paginas.contains(document.activeElement)) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const no = range.startContainer;
  const base = no.nodeType === 1 ? no as Element : no.parentElement;
  const el = base?.closest<HTMLElement>('[data-campo]') ?? null;
  if (!el || !paginas.contains(el)) return null;
  const antes = range.cloneRange();
  antes.selectNodeContents(el);
  antes.setEnd(range.startContainer, range.startOffset);
  const ateFim = range.cloneRange();
  ateFim.selectNodeContents(el);
  ateFim.setEnd(range.endContainer, range.endOffset);
  const irmaos = [...paginas.querySelectorAll<HTMLElement>(chaveDe(el))];
  const offset = semAncora(antes.toString()).length;
  // Guardar o fim também: depois de aplicar negrito a seleção continua
  // selecionada, e a barra de formato pode ser usada de novo no mesmo trecho.
  const offsetFim = semAncora(ateFim.toString()).length;
  const partes = partesDoCampo(irmaos, el);
  const indice = partes?.indexOf(el) ?? -1;
  const medidas = partes && indice >= 0 ? medirPartes(partes) : null;
  return {
    aposMarca: range.startContainer instanceof Text && range.startContainer.data.startsWith('\u200b') && range.startOffset === 1,
    chave: chaveDe(el),
    ocorrencia: Math.max(0, irmaos.indexOf(el)),
    offset,
    offsetFim,
    noTodo: medidas ? { inicio: posicaoNoTodo(medidas, indice, offset), fim: posicaoNoTodo(medidas, indice, offsetFim) } : undefined,
    cru: TEXTO_CRU.has(nomeCampo(el.dataset.campo) ?? ''),
  };
}

function chaveDe(el: HTMLElement): string {
  if (el.hasAttribute('data-cronograma-atividade')) return `[data-id="${el.dataset.id}"][data-cronograma-atividade="${el.dataset.cronogramaAtividade}"]`;

  if (el.dataset.nota != null) return `[data-nota="${el.dataset.nota}"]`;
  if (el.hasAttribute('data-tabela-celula')) {
    return `[data-id="${el.dataset.id}"][data-tabela-linha="${el.dataset.tabelaLinha}"][data-tabela-coluna="${el.dataset.tabelaColuna}"]`;
  }
  return `[data-id="${el.dataset.id}"][data-campo="${el.dataset.campo}"]`;
}

/** Recoloca o cursor no nó novo. Devolve true se conseguiu. */
export function restaurarCaret(paginas: HTMLElement, ponto: PontoCaret | null): boolean {
  if (!ponto) return false;
  let p = ponto;
  const candidatos = [...paginas.querySelectorAll<HTMLElement>(p.chave)];
  let alvo = candidatos[Math.min(p.ocorrencia, candidatos.length - 1)];
  if (!alvo) return false;
  const partes = p.noTodo ? partesDoCampo(candidatos, alvo) : null;
  if (p.noTodo && partes?.length) {
    const medidas = medirPartes(partes);
    const { indice, offset } = parteDaPosicao(medidas, p.noTodo.inicio, p.offset === 0);
    // A seleção que atravessa o corte para no fim da parte em que começa.
    const offsetFim = Math.min(medidas[indice].tamanho, offset + Math.max(0, p.noTodo.fim - p.noTodo.inicio));
    alvo = partes[indice];
    p = { ...p, ocorrencia: candidatos.indexOf(alvo), offset, offsetFim };
  }
  const mudouDeParte = p.ocorrencia !== ponto.ocorrencia;
  const noDoOffset = (alvo: HTMLElement, alvoOffset: number): PontoTexto | null => {
    const walker = document.createTreeWalker(alvo, NodeFilter.SHOW_TEXT);
    let acc = 0;
    let no: Node | null;
    while ((no = walker.nextNode())) {
      if (no.nodeType !== Node.TEXT_NODE) continue;
      const texto = no as Text;
      const fim = acc + (texto.nodeValue?.length ?? 0);
      if (alvoOffset <= fim) return { node: texto, offset: Math.max(0, Math.min(texto.length, alvoOffset - acc)) };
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
    const atomica = inicio.node.parentElement?.closest('[data-cite],[data-ref],[contenteditable="false"]');
    const marca = inicio.node.parentElement?.closest(p.aposMarca ? '[data-cite],[data-ref],code,b,em,i,u,s' : '[data-cite],[data-ref]');
    if (atomica && atomica !== alvo && alvo.contains(atomica) && p.offset === p.offsetFim) {
      const antesNaAtomica = document.createRange();
      antesNaAtomica.selectNodeContents(atomica);
      antesNaAtomica.setEnd(inicio.node, inicio.offset);
      if (!antesNaAtomica.toString().length) {
        if (atomica.previousSibling instanceof Text) {
          range.setStart(atomica.previousSibling, atomica.previousSibling.length);
        } else {
          range.setStartBefore(atomica);
        }
      } else if (atomica.nextSibling instanceof Text) {
        range.setStart(atomica.nextSibling, 0);
      } else {
        const saida = document.createTextNode('\u200b');
        atomica.after(saida);
        range.setStart(saida, 1);
      }
    } else if (marca && marca !== alvo && alvo.contains(marca) && p.offset === p.offsetFim
        && inicio.node === marca.lastChild && inicio.offset === inicio.node.length) {
      const saida = document.createTextNode('\u200b');
      marca.after(saida);
      range.setStart(saida, 1);
    } else range.setStart(inicio.node, inicio.offset);
    const fim = (p.offsetFim != null && p.offsetFim > p.offset)
      ? noDoOffset(alvo, p.offsetFim) : null;
    if (fim) range.setEnd(fim.node, fim.offset);
    else range.collapse(true);
  }
  // Reaplique o foco antes da seleção: Chromium pode mover o caret para o
  // início/fim do contenteditable quando ele recebe foco depois do range.
  // O texto passou para outra folha: ela vem para a frente, ou o foco se perde.
  const trocouDeFolha = trazerFolhaDe(alvo);
  if (document.activeElement !== alvo) alvo.focus({ preventScroll: true });
  if (trocouDeFolha || mudouDeParte) alvo.scrollIntoView({ block: 'nearest' });
  const sel = window.getSelection();
  if (!sel) return false;
  sel.removeAllRanges();
  sel.addRange(range);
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
export function criarEditor({ paginas, redesenhar, notas, aoSelecionar, aoEditar, avisar, podeEditar,
                              aoIniciarComposicao, aoFinalizarComposicao, aoSelecao }: OpcoesEditor) {
  const mapeamentoRevisoes = criarMapeamentoRevisoes({ paginas, notas,
    lerCampo: (id, campo) => {
      const bloco = blocoEditavelPorId(id);
      return bloco ? String(st.lerDados(bloco, campo) ?? '') : null;
    },
  });
  let ativo: CampoAtivo | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let redesenhando = false;  // estamos nós trocando o DOM
  let compondo = false;      // tecla morta / IME em andamento
  let remotoPendente = false;
  let composicaoColaborativa: unknown = null;
  let forcarLeitura = false;
  let cursoresRemotos: CursorRemoto[] = [];
  let camadaCursores: HTMLDivElement | null = null;
  let quadroSelecao = 0;
  let diagnosticoSelecaoLocal: DiagnosticoSelecao | null = null;

  function leituraAtiva(): boolean { return forcarLeitura || !!(podeEditar && !podeEditar()); }

  function atualizarLeitura(): void {
    const editavel = !leituraAtiva();
    paginas.querySelectorAll<HTMLElement>('[data-campo][contenteditable]').forEach((el) => {
      const digitar = editavel && !el.hasAttribute(DATA_ATTR.TEX);
      el.contentEditable = digitar ? 'true' : 'false';
      el.setAttribute('aria-readonly', digitar ? 'false' : 'true');
    });
  }

  // --- campo direto da folha pré-textual que ocupa mais de uma folha ---------
  /**
   * As partes de um campo direto partido entre folhas (resumo e abstract longos),
   * na ordem. O elemento recebido vale pela parte de mesmo índice: ele pode já ter
   * sido trocado no DOM, e o que ele tem é o texto mais novo. `null` quando o
   * campo não é partido (os espelhos da capa e do rosto não são partes).
   */
  function partesDoCampoDividido(el: HTMLElement): HTMLElement[] | null {
    const indice = el.dataset.partePretextual;
    if (indice == null) return null;
    const seletor = `[data-id="${el.dataset.id}"][data-campo="${el.dataset.campo}"][data-parte-pretextual]`;
    const partes = [...paginas.querySelectorAll<HTMLElement>(seletor)]
      .map((parte) => (parte.dataset.partePretextual === indice ? el : parte));
    if (!partes.includes(el)) partes.push(el);
    return partes.sort((a, b) => Number(a.dataset.partePretextual) - Number(b.dataset.partePretextual));
  }

  /** O valor gravado de um campo direto: as partes juntas, com o espaço de cada corte. */
  function valorDoCampoDireto(el: HTMLElement, suave = false): string {
    const partes = partesDoCampoDividido(el);
    let valor = partes
      ? partes.map((parte, i) => {
        const texto = paraMarcacao(parte, notas(), st.doc.literal, suave);
        return i === 0 ? texto : `${decodeURIComponent(parte.dataset.continuacaoDe ?? '')}${texto}`;
      }).join('')
      : paraMarcacao(el, notas(), st.doc.literal, suave);
    if (el.hasAttribute('data-pretextual-uma-linha') || UMA_LINHA.has(nomeCampo(el.dataset.campo) ?? '')) {
      valor = valor.replace(/\s+/gu, ' ').trim();
    }
    return valor;
  }

  // --- ler o DOM e gravar no estado ---------------------------------------
  function aplicar(el: HTMLElement, suave = false): void {
    if (!el.isConnected && el !== ativo?.el) { /* nó já trocado: ainda dá para ler */ }
    const campo = el.dataset.campo;
    if (!campo) return;
    const nota = el.dataset.nota;
    const id = el.dataset.id || notas().get(Number(nota))?.id;
    const bloco = blocoEditavelPorId(id);
    if (!bloco) return;

    // Nota de rodapé: o texto mora dentro de um `~...~` no campo que a contém.
    if (nota != null) {
      const info = notas().get(Number(nota));
      if (!info) return;
      const bruto = String(bloco.dados[info.campo] ?? '');
      const novo = paraMarcacao(el, notas(), false, suave).replace(/\s*\n\s*/g, ' ');
      st.updateDados(bloco.id, info.campo, trocarNota(bruto, info.indice, novo));
      return;
    }

    if (el.hasAttribute('data-cronograma-atividade')) {
      const atividades = renomearAtividade(bloco.dados, Number(el.dataset.cronogramaAtividade), textoDoPre(el));
      if (atividades !== null) st.updateDados(bloco.id, 'atividades', atividades);
      return;
    }
    if (el.hasAttribute('data-tabela-celula')) {
      const valor = paraMarcacao(el, notas(), st.doc.literal).replace(/\s*\n+\s*/g, ' ');
      const tabela = atualizarCelulaDaTabela(bloco.dados.tabela,
        Number(el.dataset.tabelaLinha), Number(el.dataset.tabelaColuna), valor);
      if (tabela) st.updateDados(bloco.id, 'tabela', tabela);
      return;
    }
    if (el.hasAttribute('data-pretextual-direct')) {
      st.updateDados(bloco.id, campo, valorDoCampoDireto(el));
      return;
    }
    if (TEXTO_CRU.has(nomeCampo(campo) ?? '')) { st.updateDados(bloco.id, campo, textoDoPre(el)); return; }

    let valor = valorDoCampo(bloco, campo, suave);
    if (UMA_LINHA.has(nomeCampo(campo) ?? '')) valor = valor.replace(/\s*\n+\s*/g, ' ');
    if (bloco.tipo === 'referencia' && campo === 'textoManual') {
      const ficha = editarReferencia(bloco.dados, valor, Number(el.dataset.numeroRef) || 1,
        (el.dataset.estiloRef ?? 'autor-data') as EstiloCitacao);
      if (ficha) {
        if (ficha !== 'igual') {
          for (const [nome, dado] of Object.entries(ficha)) {
            if (bloco.dados[nome] !== dado) st.updateDados(bloco.id, nome, dado);
          }
        }
        if (bloco.dados.textoManual) st.updateDados(bloco.id, campo, '');
        return;
      }
      if (!suave && ativo?.mudou) avisar?.('A alteração ficou só na folha. Para mudar vários campos ou a formatação, edite a entrada BibTeX no inspetor.');
    }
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
  function valorDoCampo(bloco: BlocoEditavel, campo: string, suave = false): string {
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
      return valorDoCampoDireto(alvo, suave);
    }
    if (campo === 'itens') {
      return partes
        .flatMap((parte) => [...parte.querySelectorAll('li')])
        .map((li) => {
          // O nível do subitem vira tabulação no começo da linha.
          const recuo = '\t'.repeat(Number(li.dataset.nivel) || 0);
          // O <br> solitário é o apoio do cursor num item vazio, não outro item.
          if (li.childNodes.length === 1 && li.firstChild instanceof HTMLBRElement) return recuo;
          return recuo + paraMarcacao(li, notas(), st.doc.literal, true);
        })
        .join('\n');
    }
    const separador = st.doc.literal ? '\n' : (campo === 'legenda' ? ' ' : '\n\n');
    return partes.map((parte, indice) => {
      const texto = paraMarcacao(parte, notas(), st.doc.literal, suave);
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

  function offsetFonteNoCampo(el: HTMLElement, node: Node, offset: number): number | null {
    const bloco = blocoEditavelPorId(el.dataset.id);
    if (!bloco) return null;
    const campo = el.dataset.campo ?? '';
    const seletor = `[data-id="${bloco.id}"][data-campo="${campo}"]`;
    const partes = partesDoCampoDividido(el) ?? (el.hasAttribute('data-pretextual-direct') ? [el] : [...paginas.querySelectorAll<HTMLElement>(seletor)]
      .filter((parte) => !parte.parentElement?.closest(seletor)));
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
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const texto = node as Text;
      const tamanho = texto.nodeValue?.length ?? 0;
      segmentos.push({ node: texto, inicio: total, fim: total + tamanho });
      total += tamanho;
    }
    return { segmentos, total };
  }

  function pontoVisivel(mapa: MapaTexto, offset: number): PontoTexto | null {
    const indice = Math.max(0, Math.min(mapa.total, offset));
    const trecho = mapa.segmentos.find((item) => indice <= item.fim);
    if (!trecho) {
      const ultimo = mapa.segmentos.at(-1);
      return ultimo ? { node: ultimo.node, offset: ultimo.node.length } : null;
    }
    return { node: trecho.node, offset: Math.max(0, indice - trecho.inicio) };
  }

  function pontoFonte(el: HTMLElement, alvo: number): PontoFonte | null {
    const mapa = segmentosTexto(el);
    if (!mapa.segmentos.length) return null;
    let baixo = 0;
    let alto = mapa.total;
    let melhor = null;
    while (baixo <= alto) {
      const meio = Math.floor((baixo + alto) / 2);
      const ponto = pontoVisivel(mapa, meio);
      if (!ponto) return null;
      const indice = offsetFonteNoCampo(el, ponto.node, ponto.offset) ?? 0;
      const distancia = Math.abs(indice - alvo);
      if (!melhor || distancia < melhor.distancia) melhor = { ...ponto, indice, distancia };
      if (indice < alvo) baixo = meio + 1;
      else alto = meio - 1;
    }
    return melhor;
  }

  function limiteFonte(el: HTMLElement): { inicio: number; fim: number } | null {
    const mapa = segmentosTexto(el);
    if (!mapa.segmentos.length) return null;
    const inicio = pontoVisivel(mapa, 0);
    const fim = pontoVisivel(mapa, mapa.total);
    if (!inicio || !fim) return null;
    const indiceInicio = offsetFonteNoCampo(el, inicio.node, inicio.offset);
    const indiceFim = offsetFonteNoCampo(el, fim.node, fim.offset);
    if (indiceInicio == null || indiceFim == null) return null;
    return { inicio: indiceInicio, fim: indiceFim };
  }

  function caixaRemota(classe: string, rect: DOMRect | null, cursor: CursorRemoto, rotulo = false): void {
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
      const segmentos = campos.flatMap((el) => {
        const limites = limiteFonte(el);
        return limites ? [{ el, ...limites }] : [];
      });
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
    const ancoraEl = campoEditavelDaSelecao(selecao?.anchorNode ?? null);
    const cabecaEl = campoEditavelDaSelecao(selecao?.focusNode ?? null);
    const dentro = (el: HTMLElement | null): el is HTMLElement => !!el && paginas.contains(el) && document.activeElement === el;
    diagnosticoSelecaoLocal = {
      rangeCount: selecao?.rangeCount || 0,
      active: document.activeElement?.tagName || null,
      anchor: ancoraEl ? { tag: ancoraEl.tagName, id: ancoraEl.dataset.id, campo: ancoraEl.dataset.campo,
        active: document.activeElement === ancoraEl, dentro: paginas.contains(ancoraEl) } : null,
      focus: cabecaEl ? { tag: cabecaEl.tagName, id: cabecaEl.dataset.id, campo: cabecaEl.dataset.campo,
        active: document.activeElement === cabecaEl, dentro: paginas.contains(cabecaEl) } : null,
      caracteresSelecionados: selecao?.toString().length || 0,
    };
    if (!selecao?.rangeCount || !selecao.anchorNode || !selecao.focusNode || !dentro(ancoraEl) || !dentro(cabecaEl)
        || ancoraEl.dataset.id !== cabecaEl.dataset.id
        || ancoraEl.dataset.campo !== cabecaEl.dataset.campo) {
      aoSelecao(null);
      return;
    }
    const id = ancoraEl.dataset.id;
    const campo = ancoraEl.dataset.campo;
    if (!id || !campo) { aoSelecao(null); return; }
    aoSelecao({
      id,
      campo,
      ancora: offsetFonteNoCampo(ancoraEl, selecao.anchorNode, selecao.anchorOffset),
      cabeca: offsetFonteNoCampo(cabecaEl, selecao.focusNode, selecao.focusOffset),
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
  window.addEventListener('scroll', desenharCursoresRemotos, { capture: true, passive: true });
  window.addEventListener('resize', desenharCursoresRemotos);

  // --- redesenho com pausa -------------------------------------------------
  function claro() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function agendar() {
    claro();
    timer = setTimeout(() => {
      if (compondo) return;
      if (paginas.hasAttribute('data-completando')) { agendar(); return; }
      // A composição para impressão descarta a cola final. Espere a próxima
      // palavra antes de redesenhar; o DOM mantém o espaço/item que recebe o cursor.
      if (ativo?.el.contains(document.activeElement)) {
        const bloco = blocoEditavelPorId(ativo.id);
        const texto = bloco ? String(st.lerDados(bloco, ativo.campo ?? '') ?? '') : '';
        if (!texto || /\s$/.test(texto)) { st.salvar(); return; }
      }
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
      const el = campoEditavelDoEvento(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;   // equação: outro editor
    if (leituraAtiva()) { el.blur(); return; }
    ativo = { el, id: el.dataset.id, campo: el.dataset.campo, mudou: false };
    // Código: o realce de sintaxe atrapalha a digitação (o `<span>` do realce
    // captura a tecla). Troca pelo texto puro; o realce volta no redesenho.
    if (TEXTO_CRU.has(nomeCampo(el.dataset.campo))) {
      const b = blocoEditavelPorId(el.dataset.id);
      if (b) el.textContent = String(st.lerDados(b, el.dataset.campo ?? '') ?? '');
    }
    aoSelecionar?.(el.dataset.id);
  });

  paginas.addEventListener('input', (e) => {
    const el = campoEditavelDoEvento(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;
    // O DOM contém texto de pré-edição enquanto o sistema compõe uma tecla
    // morta/IME. Não o grave sobre o estado que pode já conter updates remotos;
    // a composição final é aplicada pelo callback colaborativo no compositionend.
    if (compondo && composicaoColaborativa) return;
    if (leituraAtiva()) { redesenharComCaret(); return; }
    if (el.classList.contains('cronograma-descricao')) el.classList.toggle('cronograma-descricao-em-branco', !textoDoPre(el).trim());
    if (!ativo || ativo.el !== el) ativo = { el, id: el.dataset.id, campo: el.dataset.campo, mudou: false };
    // Cada comando de formato é uma ação independente da digitação anterior.
    // InputEvent cobre também Ctrl+B/Ctrl+I nativos, além da barra contextual.
    const formato = e instanceof InputEvent && (e.inputType.startsWith('format') || e.inputType === 'insertReplacementText');
    if (formato || !ativo.mudou) st.checkpoint();
    // A próxima digitação começa outro passo, sem se juntar ao formato.
    ativo.mudou = !formato;
    // Digitação: NÃO normaliza espaços (ver `normalizar`). O ajuste fino sai no
    // `focusout`, quando o cursor deixa o bloco.
    aplicar(el, true);
    const bloco = blocoEditavelPorId(el.dataset.id);
    if (bloco) aoEditar?.(bloco.id, el.dataset.campo,
      String(st.lerDados(bloco, el.dataset.campo) ?? ''));
    if (TEXTO_CRU.has(nomeCampo(el.dataset.campo))) st.salvar(); // código: só no blur
    else agendar();
  });

  // `focusout` (e não `blur`) porque ele borbulha e traz `relatedTarget`:
  // precisamos saber para ONDE o foco foi antes de decidir redesenhar.
  paginas.addEventListener('focusout', (e) => {
    const el = campoEditavelDoEvento(e.target);
    if (!el || redesenhando || el.hasAttribute(DATA_ATTR.TEX)) return;
    // Saiu do bloco: agora sim a composição do LaTeX (espaços colapsados,
    // linhas em branco) e o espaço do fim saem.
    aplicar(el);
    claro();
    // Passou de um campo da folha para outro: redesenhar AGORA destruiria o
    // campo que acabou de receber o foco (o clique nem chega a completar).
    // Nesse caso o redesenho sai na pausa, com o cursor preservado.
    const proximo = campoEditavelDoEvento(e.relatedTarget);
    if (proximo) { agendar(); return; }
    ativo = null;
    // NÃO redeselha agora. O `focusout` acontece no `mousedown`, e um desenho
    // imediato troca o nó que o usuário está clicando: o `click` seguinte cai
    // no vazio e se perde — foi assim que "clicar na lista com o cursor na
    // folha" deixou de selecionar. O texto já está gravado no estado; o
    // desenho sai quando o clique termina.
    claro();
    timer = setTimeout(() => {
      // Um segundo clique já pode ter colocado o cursor em outro campo.
      if (ativo || redesenhando || paginas.hasAttribute('data-completando')) return;
      redesenhar();
    }, 250);
  }, true);

  paginas.addEventListener('keydown', (e) => {
    const el = campoEditavelDoEvento(e.target);
    if (!el || el.hasAttribute(DATA_ATTR.TEX)) return;
    if (leituraAtiva()) { e.preventDefault(); return; }
    const campo = el.dataset.campo ?? '';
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
    if (el.hasAttribute('data-pretextual-uma-linha') || el.hasAttribute('data-cronograma-atividade')) { e.preventDefault(); el.blur(); return; }
    if (UMA_LINHA.has(nomeCampo(campo)) || campo === CAMPO_NOTAS) { e.preventDefault(); el.blur(); return; }
    if (campo === 'itens') return;                              // Enter cria um <li> nativo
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
    const el = campoEditavelDoEvento(e.target);
    const sel = window.getSelection();
    if (!el || el.hasAttribute(DATA_ATTR.TEX) || !sel?.rangeCount
        || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return;
    const campo = el.dataset.campo;
    if (!campo) return;
    const bloco = blocoEditavelPorId(el.dataset.id);
    if (!bloco) return;
    const range = sel.getRangeAt(0);
    const inicio = offsetFonteNoCampo(el, range.startContainer, range.startOffset);
    const fim = offsetFonteNoCampo(el, range.endContainer, range.endOffset);
    if (inicio == null || fim == null) return;
    const valorBase = el.hasAttribute('data-pretextual-direct')
      ? valorDoCampoDireto(el)
      : valorDoCampo(bloco, campo);
    registrarDiagnostico('editor', 'ime-composicao-inicio', {
      id: bloco.id, campo, inicio, fim, tamanhoBase: valorBase.length,
    });
    composicaoColaborativa = aoIniciarComposicao?.(
      bloco.id, campo, valorBase, inicio, fim,
    ) ?? null;
  });
  paginas.addEventListener('compositionend', (e) => {
    const el = campoEditavelDoEvento(e.target);
    let aplicouComposicao = false;
    if (composicaoColaborativa && el) {
      const bloco = blocoEditavelPorId(el.dataset.id);
      if (bloco) {
        const campo = el.dataset.campo ?? '';
        const valorFinal = el.hasAttribute('data-pretextual-direct')
          ? valorDoCampoDireto(el)
          : valorDoCampo(bloco, campo);
        registrarDiagnostico('editor', 'ime-composicao-fim', {
          id: bloco.id, campo, tamanhoFinal: valorFinal.length,
        });
        aplicouComposicao = !!aoFinalizarComposicao?.(
          composicaoColaborativa, bloco.id, campo,
          valorFinal,
        );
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
    /** Marca uma troca externa de DOM para ignorar o focusout causado por ela. */
    executarRedesenho(callback: () => unknown) {
      const anterior = redesenhando;
      redesenhando = true;
      try { return callback(); }
      finally { redesenhando = anterior; }
    },
    /** Redesenha já, guardando e devolvendo o cursor (usado de fora). */
    redesenharComCaret() {
      redesenharComCaret();
    },
    /** Atualiza o campo após update remoto, sem trocar o DOM durante composição. */
    redesenharRemoto() {
      if (compondo) { remotoPendente = true; return; }
      redesenharComCaret();
    },
    mostrarCursoresRemotos(cursores: CursorRemoto[]) {
      cursoresRemotos = Array.isArray(cursores) ? cursores : [];
      desenharCursoresRemotos();
    },
    reposicionarCursoresRemotos: desenharCursoresRemotos,
    diagnosticoSelecaoLocal() { return diagnosticoSelecaoLocal; },
    /** Alterna o contenteditable ao entrar/sair da sala ou aguardar sync. */
    atualizarLeitura,
    forcarLeitura(ativo: boolean) { forcarLeitura = ativo; atualizarLeitura(); },
    /** Bloco em edição agora (para o inspetor não roubar o foco). */
    emEdicao() { return ativo; },
    obterContextoFonte: mapeamentoRevisoes.contexto,
    rangesFonte: mapeamentoRevisoes.ranges,
    caretFonte: mapeamentoRevisoes.caret,
  };
}
