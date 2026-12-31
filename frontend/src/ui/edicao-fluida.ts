// Edição fluida: escrever na folha como num editor de texto. Cada campo continua
// sendo o seu próprio `contenteditable` (ver `editar.ts`); este módulo só cuida
// das PASSAGENS entre eles (Enter, Backspace, Delete, setas), dos atalhos do
// começo da linha, do menu "/" e do texto colado.
//
// Toda mudança de estrutura segue o mesmo caminho (`operar`): um passo de
// desfazer, o documento, o redesenho e o cursor no lugar novo.
//
// Em sala colaborativa, no modo Sugerir e no modo literal a estrutura não muda
// por aqui: vale o comportamento de sempre.

import { ligarSelecaoFluida } from './selecao-fluida.ts';
import { blocks } from '../blocks/registry.ts';
import * as st from '../state.ts';
import { TIPO_BLOCO, ehCampoUmaLinha } from '../constants.ts';
import { reconhecerAtalho, separarColado } from '../atalhos-bloco.mts';
import { ajustarNiveis, escreverItens, lerItens, mudarNivel, numerarItens, tipoDoNumero } from '../blocks/lista-niveis.mts';
import type { BlocoReconhecido } from '../atalhos-bloco.mts';
import { dividirParagrafoNaBorda } from './inserter-inline.ts';
import { paraMarcacao, textoDoPre } from '../editar.ts';
import type { MapaNotas } from '../editar.ts';
import type { BlocoEstado } from '../state.ts';
import { trazerFolhaDe } from './folha-unica.mts';

const CHAVE = 'artbook-edicao-fluida-v1';
const MIME_BLOCO = 'application/x-meutemplate-bloco+json';

const TITULOS = new Set<string>([
  TIPO_BLOCO.CAPITULO, TIPO_BLOCO.SECAO, TIPO_BLOCO.SUBSECAO,
  TIPO_BLOCO.SUBSUBSECAO, TIPO_BLOCO.SUBSUBSUBSECAO,
]);

/** O que o menu "/" oferece, na ordem em que aparece. */
const TIPOS_DO_MENU = ['paragrafo', 'capitulo', 'secao', 'subsecao', 'subsubsecao', 'lista',
  'citacao', 'codigo', 'equacao', 'figura', 'tabela', 'nota-lateral'];

/** Onde o cursor deve parar: posição contada no texto de TODOS os fragmentos. */
interface Ponto {
  id: string;
  campo: string;
  pos: number;
  /** Seleciona o campo inteiro (texto provisório que se troca digitando). */
  tudo?: boolean;
  /** Em listas, itens vazios não têm texto: vale o índice do item. */
  item?: { indice: number; de: number; ate: number; indiceFim: number };
}

interface Alvo {
  el: HTMLElement;
  bloco: BlocoEstado;
  campo: string;
  offset: number;
  range: Range;
}

export interface OpcoesEdicaoFluida {
  paginas: HTMLElement;
  renderizar: () => unknown;
  notas: () => MapaNotas;
  podeEditar: () => boolean;
  colaborando: () => boolean;
  sugerindo: () => boolean;
  selecionar: (id: string | null) => void;
  /** A inserção do "+": o bloco novo toma o lugar de `substituir`. */
  inserir: (tipo: string, indice: number, ancora: string | undefined, substituir: string) => void;
  abrirEquacao: (id: string) => void;
  avisar: (mensagem: string) => void;
}

type Definicao = { label: string; defaults: Record<string, unknown> };
const definicao = (tipo: string): Definicao => (blocks as unknown as Record<string, Definicao>)[tipo];

const semAcento = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const vazio = (s: unknown): boolean => !String(s ?? '').replace(/[\s​]/g, '');

/** Metadados do material que o bloco novo herda; revisão e posição não passam. */
function herdados(dados: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(dados).filter(([chave]) =>
    chave.startsWith('_') && !chave.startsWith('_revisao') && chave !== '_posterPosicao'));
}

const temRevisao = (bloco: BlocoEstado): boolean => Object.keys(bloco.dados).some((k) => k.startsWith('_revisao'));

export function criarEdicaoFluida(opcoes: OpcoesEdicaoFluida) {
  const { paginas, renderizar, notas } = opcoes;
  const raiz = document.documentElement;
  const botao = document.getElementById('edicao-fluida');
  const rotulo = document.getElementById('valor-edicao-fluida');

  // ---- preferência --------------------------------------------------------
  // Ligada por padrão: só fica desligada para quem a desligou.
  let ligada = true;
  try { ligada = localStorage.getItem(CHAVE) !== 'nao'; } catch { /* sem armazenamento */ }

  function sincronizarPreferencia(): void {
    raiz.toggleAttribute('data-edicao-fluida', ligada);
    botao?.setAttribute('aria-checked', String(ligada));
    botao?.setAttribute('aria-pressed', String(ligada));
    if (rotulo) rotulo.textContent = ligada ? 'Ligada' : 'Desligada';
  }
  botao?.addEventListener('click', () => {
    ligada = !ligada;
    try { localStorage.setItem(CHAVE, ligada ? 'sim' : 'nao'); } catch { /* vale nesta sessão */ }
    fecharMenu();
    sincronizarPreferencia();
  });
  sincronizarPreferencia();

  /** Pode criar, juntar e converter blocos agora? */
  const estrutural = (): boolean => ligada && !st.doc.literal && opcoes.podeEditar()
    && !opcoes.colaborando() && !opcoes.sugerindo();

  // ---- ler a folha --------------------------------------------------------
  function campoDe(no: Node | null): HTMLElement | null {
    const base = no instanceof Element ? no : no?.parentElement;
    const el = base?.closest<HTMLElement>('[data-campo][contenteditable="true"]') ?? null;
    if (!el || !paginas.contains(el) || el.hasAttribute('data-tex')) return null;
    // Campos com regras próprias continuam como sempre.
    if (el.dataset.nota != null || el.closest('[data-tabela-celula], [data-pretextual-direct], '
      + '[data-cronograma-atividade], [data-pos-textual-campo], .prancha-editor')) return null;
    return el;
  }

  function alvoAtual(): Alvo | null {
    const selecao = window.getSelection();
    if (!selecao?.rangeCount) return null;
    const range = selecao.getRangeAt(0);
    const el = campoDe(range.startContainer);
    if (!el || campoDe(range.endContainer) !== el) return null;
    const bloco = st.blocoPorId(el.dataset.id);
    const campo = el.dataset.campo;
    if (!bloco || !campo || bloco.tipo.startsWith('pretextuais')) return null;
    const antes = document.createRange();
    antes.selectNodeContents(el);
    antes.setEnd(range.startContainer, range.startOffset);
    return { el, bloco, campo, offset: antes.toString().length, range };
  }

  /** Os fragmentos de um campo (parágrafos do bloco e pedaços entre folhas). */
  function fragmentos(id: string, campo: string): HTMLElement[] {
    const seletor = `[data-id="${id}"][data-campo="${campo}"]`;
    return [...paginas.querySelectorAll<HTMLElement>(seletor)].filter((el) => !el.parentElement?.closest(seletor));
  }

  const comprimento = (elementos: HTMLElement[]): number =>
    elementos.reduce((soma, el) => soma + (el.textContent?.length ?? 0), 0);

  function pontoDe(alvo: Alvo): Ponto {
    if (alvo.campo === 'itens') {
      const item = selecaoDeItens(alvo);
      if (item) return { id: alvo.bloco.id, campo: 'itens', pos: 0, item };
    }
    const partes = fragmentos(alvo.bloco.id, alvo.campo);
    return { id: alvo.bloco.id, campo: alvo.campo,
      pos: comprimento(partes.slice(0, partes.indexOf(alvo.el))) + alvo.offset };
  }

  // ---- títulos: cortes de campo e seleção ---------------------------------
  interface CorteCampo { antes: string; depois: string }

  /** O nó e a posição em que cai um deslocamento de texto dentro do campo. */
  function limiteDeTexto(el: HTMLElement, alvo: number): { node: Node; offset: number } | null {
    const percurso = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let resto = Math.max(0, alvo);
    let ultimo: Text | null = null;
    let no: Node | null;
    while ((no = percurso.nextNode())) {
      ultimo = no as Text;
      if (resto <= ultimo.length) return { node: ultimo, offset: resto };
      resto -= ultimo.length;
    }
    if (ultimo) return { node: ultimo, offset: ultimo.length };
    return alvo <= 0 ? { node: el, offset: 0 } : null;
  }

  /** Marcação antes/depois de um ponto de um campo (parágrafo, título ou número). */
  function corteDoCampo(el: HTMLElement, bloco: BlocoEstado, campo: string, offset: number, suave = false): CorteCampo | null {
    if (bloco.tipo === TIPO_BLOCO.PARAGRAFO && campo === 'texto') return dividir(bloco, el, offset, suave);
    const partes = fragmentos(bloco.id, campo);
    const parte = partes.indexOf(el);
    if (parte < 0) return null;
    const texto = String(bloco.dados[campo] ?? '');
    const conteudo = el.textContent ?? '';
    if (parte === 0 && vazio(conteudo.slice(0, offset))) return { antes: '', depois: texto };
    if (parte === partes.length - 1 && vazio(conteudo.slice(offset))) return { antes: texto, depois: '' };
    const limite = limiteDeTexto(el, offset);
    if (!limite) return null;
    const recorte = (inicio: boolean): string => {
      const caixa = el.cloneNode(false) as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(el);
      if (inicio) range.setEnd(limite.node, limite.offset);
      else range.setStart(limite.node, limite.offset);
      caixa.append(range.cloneContents());
      return paraMarcacao(caixa, notas(), st.doc.literal, suave);
    };
    const antes = partes.slice(0, parte).map((item) => paraMarcacao(item, notas(), st.doc.literal)).join('')
      + recorte(true);
    const depois = recorte(false)
      + partes.slice(parte + 1).map((item) => paraMarcacao(item, notas(), st.doc.literal)).join('');
    return { antes, depois };
  }

  /** A seleção cobre todo o texto do campo `.tit` do bloco atual? */
  function selecaoInteiraDoTitulo(alvo: Alvo): boolean {
    if (!TITULOS.has(alvo.bloco.tipo) || alvo.campo !== 'titulo') return false;
    const partes = fragmentos(alvo.bloco.id, 'titulo');
    if (!partes.length) return false;
    const semMarca = (texto: string): string => texto.replace(/\u200b/g, '');
    const inicio = document.createRange();
    inicio.selectNodeContents(partes[0]);
    inicio.setEnd(alvo.range.startContainer, alvo.range.startOffset);
    const fim = document.createRange();
    fim.selectNodeContents(partes.at(-1)!);
    fim.setStart(alvo.range.endContainer, alvo.range.endOffset);
    return semMarca(inicio.toString()) === '' && semMarca(fim.toString()) === '';
  }

  /** Primeiro campo editável de um bloco, para receber o cursor. */
  function inicioDoBloco(bloco: BlocoEstado): Ponto | null {
    const campos = [...paginas.querySelectorAll<HTMLElement>(`[data-id="${bloco.id}"][data-campo]`)]
      .filter((el) => campoDe(el) === el);
    const campo = campos[0]?.dataset.campo;
    return campo ? { id: bloco.id, campo, pos: 0 } : null;
  }

  /** Remove o cabeçalho inteiro (inclusive o número) e põe o cursor no vizinho. */
  function removerBlocoDeTitulo(alvo: Alvo, paraTras: boolean): boolean {
    const { bloco } = alvo;
    if (temRevisao(bloco)) return false;
    const indice = indiceDe(bloco);
    const anterior = st.doc.blocks[indice - 1];
    const seguinte = st.doc.blocks[indice + 1];
    const vizinho = (b: BlocoEstado | undefined, fim: boolean): Ponto | null => {
      if (!b) return null;
      return fim ? fimDe(b) ?? inicioDoBloco(b) : inicioDoBloco(b) ?? fimDe(b);
    };
    const preferido = paraTras ? anterior : seguinte;
    const outro = paraTras ? seguinte : anterior;
    let destino = vizinho(preferido, paraTras) ?? vizinho(outro, !paraTras);
    operar(() => {
      st.removeBlock(bloco.id, { semHistorico: true });
      if (!destino) {
        const id = paragrafo(Math.min(indice, st.doc.blocks.length), '', bloco);
        destino = inicioDe(id);
      }
      return destino;
    }, pontoDe(alvo));
    return true;
  }

  // ---- pôr o cursor -------------------------------------------------------
  function colocar(el: HTMLElement, offset: number, ate = offset): void {
    const limite = (alvo: number): [Node, number] => {
      const percurso = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let resto = alvo;
      let ultimo: Text | null = null;
      let no: Node | null;
      while ((no = percurso.nextNode())) {
        ultimo = no as Text;
        if (resto <= ultimo.length) return [ultimo, Math.max(0, resto)];
        resto -= ultimo.length;
      }
      if (ultimo) return [ultimo, ultimo.length];
      // Item de lista vazio: o cursor mora no primeiro <li>.
      return [el.querySelector('li') ?? el, 0];
    };
    trazerFolhaDe(el);
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    const range = document.createRange();
    range.setStart(...limite(offset));
    range.setEnd(...limite(ate));
    const selecao = window.getSelection();
    selecao?.removeAllRanges();
    selecao?.addRange(range);
    el.scrollIntoView({ block: 'nearest' });
  }

  function focar(ponto: Ponto): void {
    const partes = fragmentos(ponto.id, ponto.campo);
    if (!partes.length) return;
    opcoes.selecionar(ponto.id);
    if (ponto.item) { colocarEmItens(ponto.id, ponto.item); return; }
    if (ponto.tudo) { colocar(partes[0], 0, comprimento([partes[0]])); return; }
    let resto = ponto.pos;
    for (let i = 0; i < partes.length; i += 1) {
      const tamanho = comprimento([partes[i]]);
      if (resto <= tamanho || i === partes.length - 1) { colocar(partes[i], Math.min(resto, tamanho)); return; }
      resto -= tamanho;
    }
  }

  // ---- itens de lista -----------------------------------------------------
  const todosOsItens = (id: string): HTMLLIElement[] =>
    fragmentos(id, 'itens').flatMap((ul) => [...ul.querySelectorAll('li')]);

  function selecaoDeItens(alvo: Alvo): Ponto['item'] | null {
    const itens = todosOsItens(alvo.bloco.id);
    const ponta = (no: Node, offset: number): { indice: number; offset: number } | null => {
      const li = (no instanceof Element ? no : no.parentElement)?.closest('li');
      if (!li) return null;
      const antes = document.createRange();
      antes.selectNodeContents(li);
      antes.setEnd(no, offset);
      return { indice: itens.indexOf(li), offset: antes.toString().length };
    };
    const a = ponta(alvo.range.startContainer, alvo.range.startOffset);
    const b = ponta(alvo.range.endContainer, alvo.range.endOffset);
    return a && b ? { indice: a.indice, de: a.offset, indiceFim: b.indice, ate: b.offset } : null;
  }

  function colocarEmItens(id: string, item: NonNullable<Ponto['item']>): void {
    const itens = todosOsItens(id);
    const limite = (indice: number, offset: number): [Node, number] => {
      const li = itens[Math.min(indice, itens.length - 1)];
      const percurso = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
      let resto = offset;
      let ultimo: Text | null = null;
      let no: Node | null;
      while ((no = percurso.nextNode())) {
        ultimo = no as Text;
        if (resto <= ultimo.length) return [ultimo, resto];
        resto -= ultimo.length;
      }
      return ultimo ? [ultimo, ultimo.length] : [li, 0];
    };
    if (!itens.length) return;
    const lista = itens[Math.min(item.indice, itens.length - 1)].closest<HTMLElement>('[data-campo]');
    if (lista && document.activeElement !== lista) lista.focus({ preventScroll: true });
    const range = document.createRange();
    range.setStart(...limite(item.indice, item.de));
    range.setEnd(...limite(item.indiceFim, item.ate));
    const selecao = window.getSelection();
    selecao?.removeAllRanges();
    selecao?.addRange(range);
  }

  /** O Enter nativo copia os atributos do `<li>`: acerta os números na hora. */
  function renumerar(alvo: Alvo): void {
    if (alvo.bloco.dados.marcada !== 'nao') return;
    const itens = todosOsItens(alvo.bloco.id);
    if (!itens.some((li) => li.dataset.nivel)) return;
    const niveis = itens.map((li) => Number(li.dataset.nivel) || 0);
    const numeros = numerarItens(niveis);
    itens.forEach((li, i) => {
      li.value = numeros[i];
      li.type = tipoDoNumero(niveis[i], alvo.bloco.dados.estiloNumeracao === 'alfabetica');
    });
  }

  function recuar(alvo: Alvo, delta: 1 | -1): void {
    const item = selecaoDeItens(alvo);
    if (!item) return;
    const { bloco } = alvo;
    const novos = escreverItens(mudarNivel(lerItens(bloco.dados.itens), item.indice, item.indiceFim, delta));
    if (novos === bloco.dados.itens) return;
    const ponto: Ponto = { id: bloco.id, campo: 'itens', pos: 0, item };
    operar(() => { st.updateDados(bloco.id, 'itens', novos); return ponto; }, ponto);
  }

  // ---- Tab ----------------------------------------------------------------
  /** Tab e Shift+Tab: identação no código, nível na lista. */
  function tabNoCodigo(alvo: Alvo, recua: boolean): void {
    const { el, range } = alvo;
    const texto = textoDoPre(el);
    const ate = (no: Node, offset: number): number => {
      const antes = document.createRange();
      antes.selectNodeContents(el);
      antes.setEnd(no, offset);
      const caixa = document.createElement('div');
      caixa.append(antes.cloneContents());
      return textoDoPre(caixa).length;
    };
    let inicio = ate(range.startContainer, range.startOffset);
    let fim = ate(range.endContainer, range.endOffset);
    const linha = texto.lastIndexOf('\n', inicio - 1) + 1;
    let novo: string;
    if (!recua && range.collapsed) {
      // Até a próxima parada de 4 colunas, como num editor de código.
      const espacos = ' '.repeat(4 - ((inicio - linha) % 4));
      novo = texto.slice(0, inicio) + espacos + texto.slice(inicio);
      inicio += espacos.length;
      fim = inicio;
    } else {
      // Várias linhas (ou Shift+Tab): mexe no começo de cada uma.
      const linhas = texto.slice(linha, fim).split('\n');
      const resto = texto.slice(fim);
      const mudadas = linhas.map((l) => (recua ? l.replace(/^( {1,4}|\t)/, '') : `    ${l}`));
      novo = texto.slice(0, linha) + mudadas.join('\n') + resto;
      const primeira = mudadas[0].length - linhas[0].length;
      const total = mudadas.join('\n').length - linhas.join('\n').length;
      inicio = Math.max(linha, inicio + primeira);
      fim = Math.max(inicio, fim + total);
    }
    if (novo === texto) return;
    el.textContent = novo;
    colocar(el, inicio, fim);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function tab(recua: boolean): boolean {
    const alvo = alvoAtual();
    if (!alvo) return false;
    if (alvo.campo === 'codigo') tabNoCodigo(alvo, recua);
    else if (alvo.campo === 'itens') {
      if (!estrutural() || temRevisao(alvo.bloco)) return false;
      const item = itemSobCursor(alvo);
      if (recua && item && alvo.range.collapsed && nivelDe(alvo.bloco, item.indice) === 0) {
        itemViraParagrafo(alvo, item.indice);
      } else recuar(alvo, recua ? -1 : 1);
    }
    // Nos outros textos o Tab não faz nada: sem pular para um botão da tela
    // (Esc sai do campo, e aí o Tab navega como sempre).
    return true;
  }

  // ---- mudar a estrutura --------------------------------------------------
  /** Para o Ctrl+Z logo depois de uma ação devolver também o cursor. */
  let retorno: Ponto | null = null;

  function operar(acao: () => Ponto | null, origem: Ponto | null): Ponto | null {
    fecharMenu();
    st.checkpoint();
    const destino = acao();
    if (renderizar() === false) { st.undo(); renderizar(); if (origem) focar(origem); return null; }
    if (destino) focar(destino);
    retorno = origem;
    return destino;
  }

  const indiceDe = (bloco: BlocoEstado): number => st.doc.blocks.findIndex((b) => b.id === bloco.id);

  function criar(indice: number, tipo: string, dados: Record<string, unknown>, coluna?: string): string {
    return st.insertBlockAt({ indice, tipo, dados, coluna, semHistorico: true })!;
  }

  const paragrafo = (indice: number, texto: string, modelo?: BlocoEstado): string =>
    criar(indice, TIPO_BLOCO.PARAGRAFO, { ...(modelo ? herdados(modelo.dados) : {}), texto },
      modelo?.tipo === TIPO_BLOCO.PARAGRAFO ? modelo.coluna : undefined);

  const inicioDe = (id: string): Ponto => ({ id, campo: 'texto', pos: 0 });

  // A folha inicial é desenhada sem blocos. Só o primeiro clique cria o
  // parágrafo real, para que digitação, colagem e histórico sigam o editor.
  function podeIniciarTexto(): boolean {
    return estrutural() && raiz.dataset.modoLatex !== 'sim';
  }

  function atualizarAvisoInicial(): void {
    const aviso = paginas.querySelector<HTMLElement>('#vazio');
    if (!aviso) return;
    const iniciar = podeIniciarTexto();
    aviso.querySelector<HTMLElement>('[data-iniciar-texto]')?.toggleAttribute('hidden', !iniciar);
    aviso.closest('.papel')?.toggleAttribute('data-iniciar-texto', iniciar);
  }
  document.addEventListener('artbook:documento-renderizado', atualizarAvisoInicial);
  botao?.addEventListener('click', atualizarAvisoInicial);

  function campoMaisProximoNaFolha(papel: HTMLElement, x: number, y: number): { campo: HTMLElement; rect: DOMRect; fim: boolean } | null {
    let melhor: { campo: HTMLElement; rect: DOMRect; dy: number; dx: number; fim: boolean } | null = null;
    for (const el of papel.querySelectorAll<HTMLElement>('[data-campo][contenteditable="true"]')) {
      const r = el.getBoundingClientRect();
      if (r.height <= 0 || r.width <= 0) continue;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (!melhor || dy < melhor.dy || (dy === melhor.dy && dx < melhor.dx)) {
        const fim = y > r.bottom ? true : y < r.top ? false : x >= (r.left + r.right) / 2;
        melhor = { campo: el, rect: r, dy, dx, fim };
      }
    }
    return melhor ? { campo: melhor.campo, rect: melhor.rect, fim: melhor.fim } : null;
  }

  function posicionarCursorNaMargem(papel: HTMLElement, x: number, y: number): { no: Node; offset: number } | null {
    const achado = campoMaisProximoNaFolha(papel, x, y);
    if (!achado) return null;
    const { campo, rect, fim } = achado;
    campo.focus({ preventScroll: true });
    // Se clicou na mesma faixa vertical do campo, projeta o X para a borda da linha exata.
    if (y >= rect.top - 4 && y <= rect.bottom + 4) {
      const cx = Math.min(Math.max(x, rect.left + 1), rect.right - 1);
      const cy = Math.min(Math.max(y, rect.top + 2), rect.bottom - 2);
      const ponto = pontoNaTela(cx, cy);
      if (ponto && campo.contains(ponto.no)) {
        const sel = getSelection();
        if (sel) sel.collapse(ponto.no, ponto.offset);
        return ponto;
      }
    }
    const faixa = document.createRange();
    faixa.selectNodeContents(campo);
    faixa.collapse(!fim);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(faixa);
    return { no: faixa.startContainer, offset: faixa.startOffset };
  }

  let ancoraDaMargem: { no: Node; offset: number; papel: HTMLElement } | null = null;
  paginas.addEventListener('mousedown', (e) => {
    ancoraDaMargem = null;
    if (!ligada || e.button !== 0 || e.detail !== 1 || e.defaultPrevented) return;
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo || alvo.closest('button, a, input, textarea, select, [contenteditable], [data-id], [role="button"], .pilha-capitulo-controle, .pilha-texto-controle')) return;
    const papel = alvo.closest<HTMLElement>('.papel');
    if (!papel) return;
    const ponto = posicionarCursorNaMargem(papel, e.clientX, e.clientY);
    if (!ponto) return;
    e.preventDefault();
    ancoraDaMargem = { ...ponto, papel };
  });
  document.addEventListener('mousemove', (e) => {
    if (!ancoraDaMargem || !(e.buttons & 1)) return;
    const achado = campoMaisProximoNaFolha(ancoraDaMargem.papel, e.clientX, e.clientY);
    if (!achado) return;
    const cx = Math.min(Math.max(e.clientX, achado.rect.left + 1), achado.rect.right - 1);
    const cy = Math.min(Math.max(e.clientY, achado.rect.top + 2), achado.rect.bottom - 2);
    const ponto = pontoNaTela(cx, cy);
    if (!ponto || !achado.campo.contains(ponto.no)) return;
    e.preventDefault();
    getSelection()?.setBaseAndExtent(ancoraDaMargem.no, ancoraDaMargem.offset, ponto.no, ponto.offset);
  }, true);
  document.addEventListener('mouseup', () => { ancoraDaMargem = null; }, true);

  const area = paginas.closest<HTMLElement>('.area');
  (area ?? paginas).addEventListener('click', (e) => {
    if (!ligada || e.defaultPrevented || e.button !== 0 || e.detail > 1) return;
    const selecaoAtual = getSelection();
    if (selecaoAtual && !selecaoAtual.isCollapsed && paginas.contains(selecaoAtual.anchorNode)) return;
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo || alvo.closest('button, a, input, textarea, select, [contenteditable], [data-id], [role="button"]')) return;
    if (!paginas.contains(alvo) && alvo !== area && alvo !== paginas.parentElement) return;
    const papel = alvo.closest<HTMLElement>('.papel');
    const iniciar = papel && podeIniciarTexto();
    if (iniciar && !st.doc.blocks.length && papel.querySelector('#vazio:not([hidden])')) {
      operar(() => inicioDe(paragrafo(0, '')), null);
      return;
    }
    // Ao voltar a clicar no papel ainda vazio, recuperar o cursor sem duplicar.
    const [primeiro] = st.doc.blocks;
    if (iniciar && st.doc.blocks.length === 1 && primeiro.tipo === TIPO_BLOCO.PARAGRAFO
      && vazio(primeiro.dados.texto) && papel.querySelector('.par[data-campo="texto"]')) {
      focar(inicioDe(primeiro.id));
      return;
    }
    // Clicar no espaço em branco de uma folha com texto leva o cursor ao campo mais próximo (como Word/Docs).
    if (papel && posicionarCursorNaMargem(papel, e.clientX, e.clientY)) return;
    // O navegador limpa o texto, mas a seleção do bloco sobrevive à repaginação.
    const selecao = getSelection();
    if (paginas.contains(selecao?.anchorNode ?? null)) selecao?.removeAllRanges();
    paginas.removeAttribute('data-foco-no-campo');
    opcoes.selecionar(null);
  });

  /** Parágrafo vazio logo depois do bloco (reaproveita o que já houver). */
  function paragrafoDepois(bloco: BlocoEstado, origem: Ponto): void {
    const seguinte = st.doc.blocks[indiceDe(bloco) + 1];
    if (seguinte?.tipo === TIPO_BLOCO.PARAGRAFO && vazio(seguinte.dados.texto)) { focar(inicioDe(seguinte.id)); return; }
    operar(() => inicioDe(paragrafo(indiceDe(bloco) + 1, '', bloco)), origem);
  }

  // ---- parágrafo: dividir -------------------------------------------------
  const partesDoParagrafo = (id: string): HTMLElement[] =>
    [...paginas.querySelectorAll<HTMLElement>('.fluxo > .par[data-id][data-campo="texto"]')]
      .filter((el) => el.dataset.id === id);

  /** A marcação antes e depois de um ponto do parágrafo. */
  function dividir(bloco: BlocoEstado, el: HTMLElement, offset: number, suave = false): { antes: string; depois: string } | null {
    const partes = partesDoParagrafo(bloco.id);
    const parte = partes.indexOf(el);
    if (parte < 0) return null;
    const texto = String(bloco.dados.texto ?? '');
    const conteudo = el.textContent ?? '';
    if (parte === 0 && vazio(conteudo.slice(0, offset))) return { antes: '', depois: texto };
    if (parte === partes.length - 1 && vazio(conteudo.slice(offset))) return { antes: texto, depois: '' };
    const corte = dividirParagrafoNaBorda({ paginas, blocos: st.doc.blocks,
      divisao: { id: bloco.id, parte, offsetTexto: offset }, notas: notas(), literal: false, suave });
    return corte && { antes: corte.antes, depois: corte.depois };
  }

  /** Devolve false quando o parágrafo não se deixa dividir (vale o Enter de sempre). */
  function enterNoParagrafo(alvo: Alvo): boolean {
    const { bloco, el, offset } = alvo;
    const corte = dividir(bloco, el, offset);
    if (!corte) return false;
    // Parágrafo vazio + Enter não empilha parágrafos vazios.
    if (vazio(corte.antes) && vazio(corte.depois)) return true;
    operar(() => {
      const indice = indiceDe(bloco);
      if (!corte.antes) {
        paragrafo(indice, '', bloco);
        return inicioDe(bloco.id);
      }
      st.updateDados(bloco.id, 'texto', corte.antes);
      return inicioDe(paragrafo(indice + 1, corte.depois, bloco));
    }, pontoDe(alvo));
    return true;
  }

  // ---- lista --------------------------------------------------------------
  const itensDe = (bloco: BlocoEstado): string[] => String(bloco.dados.itens ?? '').split('\n');
  const ajustar = (linhas: string[]): string => escreverItens(ajustarNiveis(lerItens(linhas.join('\n'))));
  const nivelDe = (bloco: BlocoEstado, indice: number): number => lerItens(bloco.dados.itens)[indice]?.nivel ?? 0;

  function itemSobCursor(alvo: Alvo): { indice: number; noInicio: boolean } | null {
    const base = alvo.range.startContainer instanceof Element
      ? alvo.range.startContainer : alvo.range.startContainer.parentElement;
    const li = base?.closest('li');
    if (!li) return null;
    const indice = todosOsItens(alvo.bloco.id).indexOf(li);
    if (indice < 0) return null;
    const antes = document.createRange();
    antes.selectNodeContents(li);
    antes.setEnd(alvo.range.startContainer, alvo.range.startOffset);
    return { indice, noInicio: antes.toString().replace(/​/g, '') === '' };
  }

  /** Tira o item `indice` da lista e o transforma em parágrafo no mesmo lugar. */
  function itemViraParagrafo(alvo: Alvo, indice: number): void {
    const { bloco } = alvo;
    operar(() => {
      const itens = itensDe(bloco);
      const texto = vazio(itens[indice]) ? '' : itens[indice];
      const pos = selecaoDeItens(alvo)?.de ?? 0;
      const converterItem = (i: number) => ({ ...inicioDe(paragrafo(i, texto, bloco)), pos });
      const resto = itens.slice(indice + 1);
      const posicao = indiceDe(bloco);
      if (indice === 0 && !resto.length) {
        st.removeBlock(bloco.id, { semHistorico: true });
        return converterItem(posicao);
      }
      if (indice === 0) {
        st.updateDados(bloco.id, 'itens', ajustar(resto));
        return converterItem(posicao);
      }
      st.updateDados(bloco.id, 'itens', itens.slice(0, indice).join('\n'));
      const destino = converterItem(posicao + 1);
      if (resto.length) {
        criar(posicao + 2, TIPO_BLOCO.LISTA, { ...structuredClone(bloco.dados), itens: ajustar(resto) }, bloco.coluna);
      }
      return destino;
    }, pontoDe(alvo));
  }

  // ---- Enter --------------------------------------------------------------
  /** Ctrl+Enter continua no corpo do documento sem partir o campo atual.
   * Editores de objetos, células e folhas institucionais têm teclado próprio. */
  function continuarAposBloco(): boolean {
    const alvo = alvoAtual();
    if (!alvo || !alvo.range.collapsed || temRevisao(alvo.bloco)) return false;
    const { bloco, campo } = alvo;
    const texto = TITULOS.has(bloco.tipo) || bloco.tipo === TIPO_BLOCO.PARAGRAFO
      || bloco.tipo === TIPO_BLOCO.CITACAO || bloco.tipo === TIPO_BLOCO.NOTA_LATERAL
      || bloco.tipo === TIPO_BLOCO.CODIGO || bloco.tipo === TIPO_BLOCO.LISTA;
    if (!texto && campo !== 'legenda' && campo !== 'credito') return false;
    paragrafoDepois(bloco, pontoDe(alvo));
    return true;
  }

  /** Enter num título: o trecho à direita vira parágrafo depois; a numeração fica. */
  function enterNoTitulo(alvo: Alvo): boolean {
    const { bloco, el, offset } = alvo;
    if (temRevisao(bloco)) { paragrafoDepois(bloco, pontoDe(alvo)); return true; }
    const corte = corteDoCampo(el, bloco, 'titulo', offset);
    if (!corte) return false;
    const antesVazio = vazio(corte.antes);
    const depoisVazio = vazio(corte.depois);
    const indice = indiceDe(bloco);
    if (antesVazio && depoisVazio) {
      // Título vazio não deixa número órfão: vira o parágrafo vazio do lugar.
      operar(() => {
        st.removeBlock(bloco.id, { semHistorico: true });
        return inicioDe(paragrafo(indice, '', bloco));
      }, pontoDe(alvo));
      return true;
    }
    if (depoisVazio) { paragrafoDepois(bloco, pontoDe(alvo)); return true; }
    if (antesVazio) {
      // Enter no começo: nasce um parágrafo antes, e o título conserva o texto.
      operar(() => inicioDe(paragrafo(indice, '', bloco)), pontoDe(alvo));
      return true;
    }
    operar(() => {
      st.updateDados(bloco.id, 'titulo', corte.antes);
      return inicioDe(paragrafo(indice + 1, corte.depois, bloco));
    }, pontoDe(alvo));
    return true;
  }

  /** Devolve true quando tratou a tecla. */
  function enter(): boolean {
    const alvo = alvoAtual();
    if (!alvo) return false;
    const { bloco, el, campo } = alvo;
    if (!alvo.range.collapsed) {
      // O navegador não apaga a seleção por nós: apaga e avisa o editor.
      alvo.range.deleteContents();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return enter();
    }
    if (bloco.tipo === TIPO_BLOCO.PARAGRAFO && campo === 'texto') return enterNoParagrafo(alvo);
    if (TITULOS.has(bloco.tipo) && campo === 'titulo') return enterNoTitulo(alvo);
    if (campo === 'itens') {
      if (temRevisao(bloco)) return false;
      const item = itemSobCursor(alvo);
      if (!item || !vazio(itensDe(bloco)[item.indice])) return false; // Enter nativo cria o <li>
      // Subitem vazio sobe um nível; no primeiro nível, sai da lista.
      if (nivelDe(bloco, item.indice) > 0) recuar(alvo, -1);
      else itemViraParagrafo(alvo, item.indice);
      return true;
    }
    if (campo === 'codigo') {
      // O Chromium usa <br> no fim do <pre>. textContent perde a quebra
      // e não distingue o fim do texto da linha vazia logo abaixo.
      if (fragmentos(bloco.id, campo).at(-1) !== el || temRevisao(bloco)) return false;
      const antes = document.createRange();
      antes.selectNodeContents(el);
      antes.setEnd(alvo.range.startContainer, alvo.range.startOffset);
      const trecho = document.createElement('pre');
      trecho.append(antes.cloneContents());
      const prefixo = textoDoPre(trecho);
      if (!/\n[ \t]*$/.test(prefixo) || !vazio(textoDoPre(el).slice(prefixo.length))) return false;
      const codigo = String(bloco.dados.codigo ?? '').replace(/(?:\n[ \t]*)+$/, '');
      if (!codigo) return false;
      operar(() => {
        st.updateDados(bloco.id, 'codigo', codigo);
        return inicioDe(paragrafo(indiceDe(bloco) + 1, '', bloco));
      }, pontoDe(alvo));
      return true;
    }
    const fimDeCitacao = bloco.tipo === TIPO_BLOCO.CITACAO && campo === 'texto'
      && vazio((el.textContent ?? '').slice(alvo.offset));
    // Campos de várias linhas (nota lateral, por exemplo) mantêm o Enter deles.
    if (!fimDeCitacao && !ehCampoUmaLinha(campo)) return false;
    // Título, legenda, autor, crédito e fim de citação: segue escrevendo abaixo.
    paragrafoDepois(bloco, pontoDe(alvo));
    return true;
  }

  // ---- Backspace e Delete -------------------------------------------------
  /** O fim do bloco desenhado, para onde o cursor vai sem apagar nada. */
  function fimDe(bloco: BlocoEstado): Ponto | null {
    const campos = [...paginas.querySelectorAll<HTMLElement>(`[data-id="${bloco.id}"][data-campo]`)]
      .filter((el) => campoDe(el) === el);
    const campo = campos.at(-1)?.dataset.campo;
    return campo ? { id: bloco.id, campo, pos: comprimento(fragmentos(bloco.id, campo)) } : null;
  }

  function selecionarObjeto(id: string): void {
    (document.activeElement as HTMLElement | null)?.blur();
    opcoes.selecionar(id);
  }

  const mesmaMarcacao = (a: BlocoEstado, b: BlocoEstado): boolean =>
    a.dados._grupo === b.dados._grupo && a.dados._papel === b.dados._papel && a.coluna === b.coluna;

  /** Junta o parágrafo `segundo` (ou a sua primeira linha) no fim de `primeiro`. */
  function juntar(primeiro: BlocoEstado, segundo: BlocoEstado, origem: Ponto): void {
    operar(() => {
      const texto = String(segundo.dados.texto ?? '');
      if (primeiro.tipo === TIPO_BLOCO.LISTA) {
        const pos = comprimento(fragmentos(primeiro.id, 'itens'));
        st.updateDados(primeiro.id, 'itens', String(primeiro.dados.itens ?? '') + texto.replace(/\n+/g, ' '));
        st.removeBlock(segundo.id, { semHistorico: true });
        return { id: primeiro.id, campo: 'itens', pos };
      }
      if (vazio(primeiro.dados.texto)) {
        st.removeBlock(primeiro.id, { semHistorico: true });
        return inicioDe(segundo.id);
      }
      const pos = comprimento(fragmentos(primeiro.id, 'texto'));
      st.updateDados(primeiro.id, 'texto', String(primeiro.dados.texto ?? '') + texto);
      st.removeBlock(segundo.id, { semHistorico: true });
      return { id: primeiro.id, campo: 'texto', pos };
    }, origem);
  }

  function voltarNoParagrafo(alvo: Alvo): boolean {
    const { bloco, el } = alvo;
    const partes = partesDoParagrafo(bloco.id);
    const parte = partes.indexOf(el);
    if (parte < 0) return false;
    if (parte > 0) {
      // Continuação na folha seguinte: o cursor volta ao fim do pedaço anterior.
      if (el.dataset.continuacaoDe != null) {
        colocar(partes[parte - 1], comprimento([partes[parte - 1]]));
        return false;
      }
      // Bloco antigo com vários parágrafos: junta os dois.
      const corte = dividir(bloco, el, 0);
      if (!corte) return false;
      const origem = pontoDe(alvo);
      operar(() => {
        st.updateDados(bloco.id, 'texto', corte.antes + corte.depois);
        return origem;
      }, origem);
      return true;
    }
    const anterior = st.doc.blocks[indiceDe(bloco) - 1];
    if (!anterior || anterior.tipo.startsWith('pretextuais')) return true;
    const semTexto = vazio(bloco.dados.texto);
    if ((anterior.tipo === TIPO_BLOCO.PARAGRAFO || anterior.tipo === TIPO_BLOCO.LISTA)
        && fragmentos(anterior.id, anterior.tipo === TIPO_BLOCO.LISTA ? 'itens' : 'texto').length
        && mesmaMarcacao(anterior, bloco) && !temRevisao(anterior) && !temRevisao(bloco)) {
      juntar(anterior, bloco, pontoDe(alvo));
      return true;
    }
    // Título ou objeto antes: apaga só o parágrafo vazio; nunca o vizinho.
    const fim = fimDe(anterior);
    if (semTexto && !temRevisao(bloco)) {
      operar(() => { st.removeBlock(bloco.id, { semHistorico: true }); return fim; }, pontoDe(alvo));
      if (!TITULOS.has(anterior.tipo) && !fim) selecionarObjeto(anterior.id);
    } else if (TITULOS.has(anterior.tipo) && fim) focar(fim);
    else selecionarObjeto(anterior.id);
    return true;
  }

  function voltar(): boolean {
    const alvo = alvoAtual();
    if (!alvo) return false;
    if (!alvo.range.collapsed) {
      // Apagar a seleção que cobre o título inteiro remove o cabeçalho, sem
      // deixar o número sozinho no lugar.
      if (TITULOS.has(alvo.bloco.tipo) && alvo.campo === 'titulo' && selecaoInteiraDoTitulo(alvo)) {
        return removerBlocoDeTitulo(alvo, true);
      }
      return false;
    }
    const { bloco, campo } = alvo;
    if (campo === 'itens') {
      if (temRevisao(bloco)) return false;
      const item = itemSobCursor(alvo);
      if (item?.noInicio && nivelDe(bloco, item.indice) > 0) { recuar(alvo, -1); return true; }
      if (!item || !item.noInicio || (item.indice !== 0 && !vazio(itensDe(bloco)[item.indice]))) return false;
      itemViraParagrafo(alvo, item.indice);
      return true;
    }
    if (alvo.offset !== 0) return false;
    if (bloco.tipo === TIPO_BLOCO.PARAGRAFO && campo === 'texto') return voltarNoParagrafo(alvo);
    if (TITULOS.has(bloco.tipo) && campo === 'titulo' && !temRevisao(bloco)) {
      // Backspace no começo do título: a estrutura deixa de ser título e o
      // texto (se houver) continua no lugar, agora como parágrafo.
      const texto = String(bloco.dados.titulo ?? alvo.el.textContent ?? '');
      operar(() => {
        const indice = indiceDe(bloco);
        st.removeBlock(bloco.id, { semHistorico: true });
        return { id: paragrafo(indice, texto, bloco), campo: 'texto', pos: 0 };
      }, pontoDe(alvo));
      return true;
    }
    const conversivel = (TITULOS.has(bloco.tipo) && campo === 'titulo')
      || (bloco.tipo === TIPO_BLOCO.CITACAO && campo === 'texto') || campo === 'codigo';
    if (!conversivel) return false;
    // Vazio vira parágrafo; com texto, o cursor só sobe (citação/código e
    // títulos em revisão mantêm o comportamento anterior).
    if (vazio(alvo.el.textContent) && !temRevisao(bloco)) {
      operar(() => {
        const indice = indiceDe(bloco);
        st.removeBlock(bloco.id, { semHistorico: true });
        return inicioDe(paragrafo(indice, '', bloco));
      }, pontoDe(alvo));
      return true;
    }
    const anterior = st.doc.blocks[indiceDe(bloco) - 1];
    const fim = anterior && fimDe(anterior);
    if (fim) focar(fim);
    return true;
  }

  function apagarAdiante(): boolean {
    const alvo = alvoAtual();
    if (!alvo) return false;
    if (!alvo.range.collapsed) {
      if (TITULOS.has(alvo.bloco.tipo) && alvo.campo === 'titulo' && selecaoInteiraDoTitulo(alvo)) {
        return removerBlocoDeTitulo(alvo, false);
      }
      return false;
    }
    const { bloco, el } = alvo;
    if (bloco.tipo !== TIPO_BLOCO.PARAGRAFO) return false;
    const partes = partesDoParagrafo(bloco.id);
    if (el !== partes.at(-1) || alvo.offset < (el.textContent ?? '').length) return false;
    const seguinte = st.doc.blocks[indiceDe(bloco) + 1];
    if (seguinte?.tipo === TIPO_BLOCO.PARAGRAFO && partesDoParagrafo(seguinte.id).length
        && mesmaMarcacao(bloco, seguinte) && !temRevisao(bloco) && !temRevisao(seguinte)) {
      juntar(bloco, seguinte, pontoDe(alvo));
    }
    return true;
  }

  // ---- setas entre os campos ----------------------------------------------
  /** Campos na ordem do documento (e não na das colunas da folha). */
  function camposEmOrdem(): HTMLElement[] {
    const ordem = new Map(st.doc.blocks.map((b, i) => [b.id, i]));
    return [...paginas.querySelectorAll<HTMLElement>('[data-id][data-campo][contenteditable="true"]')]
      .filter((el) => campoDe(el) === el && ordem.has(el.dataset.id!))
      .sort((a, b) => ordem.get(a.dataset.id!)! - ordem.get(b.dataset.id!)!);
  }

  function navegar(tecla: string): boolean {
    const alvo = alvoAtual();
    if (!alvo || !alvo.range.collapsed) return false;
    const { el } = alvo;
    const praTras = tecla === 'ArrowUp' || tecla === 'ArrowLeft';
    if (tecla === 'ArrowLeft' || tecla === 'ArrowRight') {
      const borda = praTras ? alvo.offset === 0 : alvo.offset >= (el.textContent ?? '').length;
      // Numa lista, o começo do texto é o primeiro item; o nativo anda nos <li>.
      if (!borda) return false;
    } else {
      // Na primeira (ou última) linha visual do campo?
      const caixa = el.getBoundingClientRect();
      const cursor = alvo.range.getClientRects()[0];
      if (cursor) {
        const folga = cursor.height * 0.8;
        if (praTras ? cursor.top - caixa.top > folga : caixa.bottom - cursor.bottom > folga) return false;
      } else if (!vazio(el.textContent)) return false;
    }
    const campos = camposEmOrdem();
    const destino = campos[campos.indexOf(el) + (praTras ? -1 : 1)];
    if (!destino) return false;
    colocar(destino, praTras ? comprimento([destino]) : 0);
    return true;
  }

  // ---- atalhos do começo da linha -----------------------------------------
  function converter(alvo: Alvo): boolean {
    const { bloco, el, campo, offset } = alvo;
    if (bloco.tipo !== TIPO_BLOCO.PARAGRAFO || campo !== 'texto' || temRevisao(bloco)) return false;
    const partes = partesDoParagrafo(bloco.id);
    if (partes.length !== 1 || partes[0] !== el) return false;
    const conteudo = el.textContent ?? '';
    const titulo = /^\\(section|subsection)\{([^{}]+)\}$/.exec(conteudo.replace(/\u200b+$/, ""));
    if (titulo && offset === titulo[0].length && !el.querySelector('*')) {
      operar(() => {
        const indice = indiceDe(bloco);
        st.removeBlock(bloco.id, { semHistorico: true });
        const id = criarReconhecido(indice, { tipo: titulo[1] === 'section' ? 'secao' : 'subsecao', texto: titulo[2] }, bloco);
        return { id, campo: 'titulo', pos: titulo[2].length };
      }, pontoDe(alvo));
      return true;
    }
    const atalho = reconhecerAtalho(conteudo.slice(0, offset), conteudo.slice(offset));
    if (!atalho) return false;
    const resto = vazio(conteudo.slice(offset)) ? '' : dividir(bloco, el, offset)?.depois;
    if (resto == null) return false;
    let novo: Ponto | null = null;
    operar(() => {
      const indice = indiceDe(bloco);
      st.removeBlock(bloco.id, { semHistorico: true });
      const id = criarReconhecido(indice, { ...atalho, texto: resto }, bloco);
      // Código vazio não é desenhado: nasce um texto provisório, já selecionado.
      novo = atalho.tipo === 'equacao' ? null
        : atalho.tipo === 'codigo' ? { id, campo: 'codigo', pos: 0, tudo: true }
          : { id, campo: atalho.tipo === 'lista' ? 'itens' : atalho.tipo === 'citacao' ? 'texto' : 'titulo', pos: 0 };
      if (atalho.tipo === 'equacao') queueMicrotask(() => opcoes.abrirEquacao(id));
      return novo;
    }, pontoDe(alvo));
    return true;
  }

  /** Cria o bloco que um atalho ou uma colagem reconheceu. */
  function criarReconhecido(indice: number, item: BlocoReconhecido, modelo: BlocoEstado): string {
    if (item.tipo === 'paragrafo') return paragrafo(indice, item.texto, modelo);
    const dados: Record<string, unknown> = { ...structuredClone(definicao(item.tipo).defaults), ...herdados(modelo.dados) };
    if (item.tipo === 'lista') { dados.itens = item.texto; dados.marcada = item.marcada ?? 'sim'; }
    else if (item.tipo === 'citacao') { dados.texto = item.texto; dados.autor = ''; }
    else if (item.tipo === 'codigo') { dados.codigo = item.texto || 'código'; dados.credito = ''; }
    else if (item.tipo === 'equacao') { if (item.texto) dados.latex = item.texto; }
    else dados.titulo = item.texto.replace(/\s*\n+\s*/g, ' ');
    return criar(indice, item.tipo, dados);
  }

  // ---- menu "/" -----------------------------------------------------------
  const menu = document.createElement('div');
  menu.className = 'inserter-menu menu-barra-inserir';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', 'Inserir bloco');
  menu.hidden = true;
  document.body.append(menu);
  let opcoesDoMenu: string[] = [];
  let ativa = 0;
  let donoDoMenu: string | null = null;
  let dispensado: string | null = null;

  function fecharMenu(): void { menu.hidden = true; donoDoMenu = null; }

  function escolher(tipo: string): void {
    const id = donoDoMenu;
    const indice = st.doc.blocks.findIndex((b) => b.id === id);
    fecharMenu();
    if (!id || indice < 0) return;
    if (tipo === TIPO_BLOCO.PARAGRAFO) {
      st.checkpoint();
      st.updateDados(id, 'texto', '');
      renderizar();
      focar(inicioDe(id));
      return;
    }
    opcoes.inserir(tipo, indice, st.doc.blocks[indice - 1]?.id, id);
  }

  function atualizarMenu(alvo: Alvo): void {
    const { bloco, el } = alvo;
    const texto = (el.textContent ?? '').replace(/​/g, '');
    if (bloco.tipo !== TIPO_BLOCO.PARAGRAFO || !texto.startsWith('/') || partesDoParagrafo(bloco.id).length !== 1) {
      if (dispensado === bloco.id) dispensado = null;
      fecharMenu();
      return;
    }
    if (dispensado === bloco.id) return;
    const busca = semAcento(texto.slice(1));
    const artbook = raiz.dataset.perfilDocumento === 'artbook';
    opcoesDoMenu = TIPOS_DO_MENU.filter((tipo) => definicao(tipo) && (artbook || tipo !== 'nota-lateral')
      && semAcento(definicao(tipo).label).includes(busca));
    if (!opcoesDoMenu.length) { fecharMenu(); return; }
    if (donoDoMenu !== bloco.id) ativa = 0;
    donoDoMenu = bloco.id;
    ativa = Math.min(ativa, opcoesDoMenu.length - 1);
    desenharMenu(el.getBoundingClientRect());
  }

  function desenharMenu(ancora?: DOMRect): void {
    menu.replaceChildren(...opcoesDoMenu.map((tipo, i) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.dataset.tipo = tipo;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === ativa));
      item.textContent = definicao(tipo).label;
      // Sem tirar o foco da folha antes do clique.
      item.addEventListener('pointerdown', (e) => e.preventDefault());
      item.addEventListener('click', () => escolher(tipo));
      return item;
    }));
    menu.hidden = false;
    if (ancora) {
      const { offsetWidth: largura, offsetHeight: altura } = menu;
      menu.style.left = `${Math.max(8, Math.min(window.innerWidth - largura - 8, ancora.left))}px`;
      menu.style.top = `${ancora.bottom + altura + 8 > window.innerHeight
        ? Math.max(8, ancora.top - altura - 4) : ancora.bottom + 4}px`;
    }
    menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function teclaNoMenu(e: KeyboardEvent): boolean {
    if (menu.hidden) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      ativa = (ativa + (e.key === 'ArrowDown' ? 1 : -1) + opcoesDoMenu.length) % opcoesDoMenu.length;
      desenharMenu();
    } else if (e.key === 'Enter' || e.key === 'Tab') escolher(opcoesDoMenu[ativa]);
    else if (e.key === 'Escape') { dispensado = donoDoMenu; fecharMenu(); }
    else return false;
    return true;
  }

  // ---- colar --------------------------------------------------------------
  function colar(texto: string): boolean {
    const alvo = alvoAtual();
    if (!alvo || alvo.bloco.tipo !== TIPO_BLOCO.PARAGRAFO || alvo.campo !== 'texto' || temRevisao(alvo.bloco)) return false;
    const novos = separarColado(texto);
    if (!novos.length || (novos.length === 1 && novos[0].tipo === 'paragrafo')) return false; // colagem normal
    const { bloco, el } = alvo;
    if (!alvo.range.collapsed) {
      alvo.range.deleteContents();
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const atual = alvoAtual();
    const corte = atual && dividir(bloco, atual.el, atual.offset);
    if (!corte) return false;
    operar(() => {
      let indice = indiceDe(bloco);
      const modelo = structuredClone(bloco);
      if (corte.antes) { st.updateDados(bloco.id, 'texto', corte.antes); indice += 1; }
      else st.removeBlock(bloco.id, { semHistorico: true });
      let ultimo = '';
      for (const item of novos) ultimo = criarReconhecido(indice++, item, modelo);
      if (corte.depois) paragrafo(indice, corte.depois, modelo);
      const tipo = novos.at(-1)!.tipo;
      const campo = tipo === 'paragrafo' || tipo === 'citacao' ? 'texto' : tipo === 'lista' ? 'itens'
        : tipo === 'codigo' ? 'codigo' : tipo === 'equacao' ? null : 'titulo';
      return campo ? { id: ultimo, campo, pos: Number.MAX_SAFE_INTEGER } : null;
    }, pontoDe(atual));
    opcoes.avisar(`${novos.length} blocos identificados na colagem. Ctrl+Z desfaz.`);
    return true;
  }

  /**
   * Substitui uma seleção que atravessa campos. Parágrafos e títulos (inclusive
   * o número editável de um capítulo) podem ser apagados juntos: um título
   * coberto por inteiro sai com a numeração; um trecho parcial continua no
   * título como editor. Blocos inteiramente cobertos entre as pontas saem
   * como qualquer trecho selecionado; só os campos das pontas precisam ser de
   * texto.
   */
  function substituirSelecao(range: Range, texto: string): boolean {
    // Selecionar e copiar não exige permissão para reestruturar o documento.
    if (!estrutural() || raiz.dataset.modoLatex === 'sim') return false;
    const ponta = (no: Node, offset: number) => {
      const el = campoDe(no);
      const bloco = st.blocoPorId(el?.dataset.id);
      if (!el || !bloco) return null;
      const campo = el.dataset.campo ?? '';
      const campoSuportado = (bloco.tipo === TIPO_BLOCO.PARAGRAFO && campo === 'texto')
        || (TITULOS.has(bloco.tipo)
          && (campo === 'titulo' || (bloco.tipo === TIPO_BLOCO.CAPITULO && campo === 'numero')));
      if (!campoSuportado) return null;
      const partes = bloco.tipo === TIPO_BLOCO.PARAGRAFO && campo === 'texto'
        ? partesDoParagrafo(bloco.id) : fragmentos(bloco.id, campo);
      const parte = partes.indexOf(el);
      if (parte < 0) return null;
      const prefixo = document.createRange();
      prefixo.selectNodeContents(el);
      prefixo.setEnd(no, offset);
      const local = prefixo.toString().length;
      const corte = corteDoCampo(el, bloco, campo, local);
      if (!corte) return null;
      const corteCru = corteDoCampo(el, bloco, campo, local, true) ?? corte;
      const pos = comprimento(partes.slice(0, parte)) + local;
      const total = comprimento(partes);
      return { bloco, campo, antes: corte.antes, depois: corte.depois,
        espacoAntes: /[ \t\n]$/.test(corteCru.antes),
        espacoDepois: /^[ \t\n]/.test(corteCru.depois),
        pos, noInicio: pos === 0, noFim: pos >= total };
    };
    const a = ponta(range.startContainer, range.startOffset);
    const b = ponta(range.endContainer, range.endOffset);
    if (!a || !b) return false;
    const inicio = indiceDe(a.bloco), fim = indiceDe(b.bloco);
    if (inicio < 0 || fim < inicio) return false;
    const selecionados = st.doc.blocks.slice(inicio, fim + 1);
    // Blocos inteiramente cobertos entre as pontas saem como qualquer trecho
    // selecionado. Só os campos das pontas precisam ser de parágrafo/título; o
    // texto que sobra das pontas é que é unificado. Sugestões pendentes são a
    // única exceção: mexer na estrutura delas perderia a revisão.
    if (selecionados.some(temRevisao)) return false;
    const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
    const origem: Ponto = { id: a.bloco.id, campo: a.campo, pos: a.pos };

    // Só o capítulo tem dois campos editáveis: a seleção dentro dele só é
    // tratada quando cobre o cabeçalho inteiro.
    if (inicio === fim) {
      const bloco = a.bloco;
      const capituloInteiro = bloco.tipo === TIPO_BLOCO.CAPITULO && a.campo === 'numero'
        && b.campo === 'titulo' && a.noInicio && b.noFim;
      if (capituloInteiro) {
        const ultima = linhas.length - 1;
        operar(() => {
          st.removeBlock(bloco.id, { semHistorico: true });
          const posicao = Math.min(inicio, st.doc.blocks.length);
          if (texto === '') return inicioDe(paragrafo(posicao, '', bloco));
          let id = '';
          for (let i = 0; i <= ultima; i++) id = paragrafo(posicao + i, linhas[i], bloco);
          return { id, campo: 'texto', pos: linhas[ultima].length };
        }, origem);
        return true;
      }
      // Um parágrafo repartido entre páginas tem vários campos do mesmo bloco:
      // a seleção continua no ramo de parágrafo abaixo e funde os fragmentos.
      if (bloco.tipo !== TIPO_BLOCO.PARAGRAFO) return false;
    }

    const blocoInicio = a.bloco;
    const blocoFim = b.bloco;
    const inicioParagrafo = blocoInicio.tipo === TIPO_BLOCO.PARAGRAFO;
    const inicioTitulo = TITULOS.has(blocoInicio.tipo);
    const fimParagrafo = blocoFim.tipo === TIPO_BLOCO.PARAGRAFO;
    const fimTitulo = TITULOS.has(blocoFim.tipo);
    // Começar no meio do número de um capítulo apagaria o número inteiro do
    // título ao remover o cabeçalho; nesse caso a seleção não é aceita.
    if (inicioTitulo && a.campo === 'numero' && !a.noInicio) return false;
    const inicioTituloParcial = inicioTitulo && a.campo === 'titulo' && !a.noInicio;
    const removerInicio = inicioTitulo && a.noInicio;
    let fimTituloParcial = false;
    let atualizarNumeroFim = false;
    if (fimTitulo) {
      if (b.campo === 'titulo') {
        if (!b.noFim) fimTituloParcial = true;
      } else if (b.campo === 'numero') {
        atualizarNumeroFim = true;
      }
    }
    const ultima = linhas.length - 1;

    // O que sobra do bloco de início é um parágrafo: ele é o destino do texto
    // novo (o sufixo do parágrafo final é colado na última linha), como antes.
    if (inicioParagrafo) {
      const manterFimBloco = fimTituloParcial || atualizarNumeroFim;
      const sufixo = fimParagrafo ? b.depois : '';
      // Ao unir dois parágrafos, preserva o espaço que estava na borda do
      // recorte; sem isso, "vamos fazer | algo" + "mas..." vira "fazermas".
      const separador = texto === '' && fimParagrafo && a.antes && b.depois
        && (a.espacoAntes || b.espacoDepois) ? ' ' : '';
      operar(() => {
        for (let i = fim; i >= inicio + 1; i--) {
          if (i === fim && manterFimBloco) continue;
          st.removeBlock(selecionados[i - inicio].id, { semHistorico: true });
        }
        if (fimTituloParcial) st.updateDados(blocoFim.id, 'titulo', b.depois);
        if (atualizarNumeroFim) st.updateDados(blocoFim.id, 'numero', b.depois);
        st.updateDados(blocoInicio.id, 'texto', a.antes + separador + linhas[0] + (ultima === 0 ? sufixo : ''));
        let id = blocoInicio.id;
        for (let i = 1; i <= ultima; i++) {
          id = paragrafo(inicio + i, linhas[i] + (i === ultima ? sufixo : ''), blocoInicio);
        }
        return { id, campo: 'texto', pos: ultima ? linhas[ultima].length : a.pos + linhas[0].length };
      }, origem);
      return true;
    }

    // O bloco de início é um título que ainda conserva um prefixo.
    if (inicioTituloParcial) {
      const manterFimBloco = fimParagrafo || fimTituloParcial || atualizarNumeroFim;
      operar(() => {
        for (let i = fim; i >= inicio + 1; i--) {
          if (i === fim && manterFimBloco) continue;
          st.removeBlock(selecionados[i - inicio].id, { semHistorico: true });
        }
        st.updateDados(blocoInicio.id, 'titulo', a.antes);
        if (fimTituloParcial) st.updateDados(blocoFim.id, 'titulo', b.depois);
        if (atualizarNumeroFim) st.updateDados(blocoFim.id, 'numero', b.depois);
        if (fimParagrafo) {
          if (texto === '') {
            st.updateDados(blocoFim.id, 'texto', b.depois);
            return { id: blocoInicio.id, campo: 'titulo', pos: a.pos };
          }
          for (let i = 0; i < ultima; i++) paragrafo(inicio + 1 + i, linhas[i], blocoInicio);
          st.updateDados(blocoFim.id, 'texto', linhas[ultima] + b.depois);
          return { id: blocoFim.id, campo: 'texto', pos: linhas[ultima].length };
        }
        if (texto !== '') {
          let id = '';
          for (let i = 0; i <= ultima; i++) id = paragrafo(inicio + 1 + i, linhas[i], blocoInicio);
          return { id, campo: 'texto', pos: linhas[ultima].length };
        }
        return { id: blocoInicio.id, campo: 'titulo', pos: a.pos };
      }, origem);
      return true;
    }

    // O título de início foi coberto por inteiro: sai com o número. O texto
    // novo (ou o sufixo do parágrafo final) ocupa o lugar que sobrou.
    if (removerInicio) {
      const manterFimBloco = fimParagrafo || fimTituloParcial || atualizarNumeroFim;
      operar(() => {
        for (let i = fim; i >= inicio; i--) {
          if (i === fim && manterFimBloco) continue;
          st.removeBlock(selecionados[i - inicio].id, { semHistorico: true });
        }
        if (fimTituloParcial) st.updateDados(blocoFim.id, 'titulo', b.depois);
        if (atualizarNumeroFim) st.updateDados(blocoFim.id, 'numero', b.depois);
        if (fimParagrafo) {
          if (texto === '') {
            st.updateDados(blocoFim.id, 'texto', b.depois);
            return { id: blocoFim.id, campo: 'texto', pos: 0 };
          }
          for (let i = 0; i < ultima; i++) paragrafo(inicio + i, linhas[i], blocoInicio);
          st.updateDados(blocoFim.id, 'texto', linhas[ultima] + b.depois);
          return { id: blocoFim.id, campo: 'texto', pos: linhas[ultima].length };
        }
        if (texto !== '') {
          let id = '';
          for (let i = 0; i <= ultima; i++) id = paragrafo(inicio + i, linhas[i], blocoInicio);
          return { id, campo: 'texto', pos: linhas[ultima].length };
        }
        if (fimTituloParcial) return { id: blocoFim.id, campo: 'titulo', pos: 0 };
        if (atualizarNumeroFim) return { id: blocoFim.id, campo: 'numero', pos: 0 };
        return inicioDe(paragrafo(Math.min(inicio, st.doc.blocks.length), '', blocoInicio));
      }, origem);
      return true;
    }

    // Título que não começou selecionado? Só sobra o caso de um bloco de
    // início não suportado, já recusado acima.
    return false;
  }

  ligarSelecaoFluida({
    paginas, permitido: () => ligada,
    campos: camposEmOrdem, avisar: opcoes.avisar,
    substituir: substituirSelecao,
  });

  // ---- número do título ---------------------------------------------------
  /** O número de seção não é campo (o do capítulo é): clique/drag vira cursor no título. */
  function pontoNaTela(x: number, y: number): { no: Node; offset: number } | null {
    const pos = document.caretPositionFromPoint?.(x, y);
    if (pos) return { no: pos.offsetNode, offset: pos.offset };
    const range = document.caretRangeFromPoint?.(x, y);
    return range ? { no: range.startContainer, offset: range.startOffset } : null;
  }
  let ancoraDoNumero: { no: Node; offset: number } | null = null;
  // Triplo clique no título seleciona só o texto do título (no capítulo o
  // número editável ao lado não entra na seleção).
  paginas.addEventListener('mousedown', (e) => {
    if (!ligada || e.button !== 0 || e.detail < 3 || e.defaultPrevented) return;
    const alvo = e.target instanceof Element ? e.target : null;
    const titulo = alvo?.closest<HTMLElement>('.tit[data-campo="titulo"]');
    if (!titulo || campoDe(titulo) !== titulo) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    colocar(titulo, 0, comprimento([titulo]));
  }, true);
  paginas.addEventListener('mousedown', (e) => {
    if (!ligada || e.button !== 0 || e.defaultPrevented) return;
    const alvo = e.target instanceof Element ? e.target : null;
    const numero = alvo?.closest<HTMLElement>('.num');
    if (!numero || numero.closest('[data-campo]')) return;
    const titulo = numero.closest('header')?.querySelector<HTMLElement>('.tit[data-campo="titulo"]');
    if (!titulo || campoDe(titulo) !== titulo) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.detail > 1) {
      colocar(titulo, 0, comprimento([titulo]));
      ancoraDoNumero = null;
      return;
    }
    colocar(titulo, 0);
    const selecao = getSelection();
    ancoraDoNumero = selecao?.rangeCount
      ? { no: selecao.getRangeAt(0).startContainer, offset: selecao.getRangeAt(0).startOffset } : null;
  }, true);
  document.addEventListener('mousemove', (e) => {
    if (!ancoraDoNumero || !(e.buttons & 1)) return;
    const ponto = pontoNaTela(e.clientX, e.clientY);
    if (!ponto || !campoDe(ponto.no)) return;
    const selecao = getSelection();
    if (!selecao) return;
    e.preventDefault();
    selecao.setBaseAndExtent(ancoraDoNumero.no, ancoraDoNumero.offset, ponto.no, ponto.offset);
  }, true);
  document.addEventListener('mouseup', () => { ancoraDoNumero = null; }, true);

  // ---- eventos ------------------------------------------------------------
  // Na captura: o que for tratado aqui não chega ao `keydown` do `editar.ts`.
  const consumir = (e: Event): void => { e.preventDefault(); e.stopPropagation(); };

  // Só escrever num campo esmaece os outros blocos; um botão da folha, não. O
  // `:focus-within` do CSS cuida de o campo sumir no redesenho com o foco dentro.
  paginas.addEventListener('focusin', (e) => {
    paginas.toggleAttribute('data-foco-no-campo', (e.target as Element).matches('[data-campo]'));
  });
  paginas.addEventListener('keydown', (e) => {
    if (e.isComposing || !ligada) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z' && retorno && estrutural()) {
      consumir(e);
      const ponto = retorno;
      retorno = null;
      fecharMenu();
      if (st.undo()) { renderizar(); focar(ponto); }
      return;
    }
    if (mod && !e.altKey && !e.shiftKey && !e.defaultPrevented && e.key === 'Enter'
        && estrutural() && continuarAposBloco()) { consumir(e); return; }
    if (mod || e.altKey || e.defaultPrevented) return;
    if (teclaNoMenu(e)) { consumir(e); return; }
    // Vale também em sala: só muda o texto do próprio campo.
    if (e.key === 'Tab') {
      if (opcoes.podeEditar() && !opcoes.sugerindo() && tab(e.shiftKey)) consumir(e);
      return;
    }
    if (e.shiftKey || !estrutural()) return;
    const tratou = e.key === 'Enter' ? enter()
      : e.key === 'Backspace' ? voltar()
        : e.key === 'Delete' ? apagarAdiante()
          : e.key.startsWith('Arrow') ? navegar(e.key) : false;
    if (tratou) consumir(e);
  }, true);

  // Teclado de celular nem sempre informa a tecla no `keydown`.
  paginas.addEventListener('beforeinput', (e) => {
    if (!estrutural() || e.isComposing) return;
    const tratou = e.inputType === 'insertParagraph' ? enter()
      : e.inputType === 'deleteContentBackward' ? voltar()
        : e.inputType === 'deleteContentForward' ? apagarAdiante() : false;
    if (tratou) consumir(e);
  }, true);

  /** Um título que ficou sem texto depois de apagar não deixa o número órfão. */
  function converterTituloVazio(alvo: Alvo): boolean {
    const { bloco, el, campo } = alvo;
    if (!TITULOS.has(bloco.tipo) || campo !== 'titulo' || temRevisao(bloco)) return false;
    if (!vazio(el.textContent)) return false;
    const origem = pontoDe(alvo);
    const indice = indiceDe(bloco);
    fecharMenu();
    st.removeBlock(bloco.id, { semHistorico: true });
    const id = paragrafo(indice, '', bloco);
    if (renderizar() === false) { st.undo(); renderizar(); focar(origem); return true; }
    focar(inicioDe(id));
    retorno = origem;
    return true;
  }

  function depoisDeDigitar(): void {
    retorno = null;
    const alvo = alvoAtual();
    if (alvo?.campo === 'itens') renumerar(alvo);
    if (!estrutural()) return;
    if (!alvo || !alvo.range.collapsed) { fecharMenu(); return; }
    if (!converter(alvo)) atualizarMenu(alvo);
  }
  // Registrados depois dos do editor: o estado já tem o texto digitado.
  paginas.addEventListener('input', (e) => {
    const ev = e as InputEvent;
    if (ev.isComposing) return;
    const alvo = alvoAtual();
    const apagou = typeof ev.inputType === 'string' && ev.inputType.startsWith('delete');
    if (apagou && alvo && estrutural() && converterTituloVazio(alvo)) return;
    depoisDeDigitar();
  });
  paginas.addEventListener('compositionend', () => depoisDeDigitar());

  paginas.addEventListener('paste', (e) => {
    if (!estrutural() || e.defaultPrevented || e.clipboardData?.files.length) return;
    const pacote = e.clipboardData?.getData(MIME_BLOCO);
    if (pacote && colarBloco(pacote)) { consumir(e); return; }
    if (colar(e.clipboardData?.getData('text/plain') ?? '')) consumir(e);
  }, true);

  // Blocos copiados pela folha carregam o objeto completo (inclusive imagem,
  // TikZ e campos aninhados) em um MIME próprio. Texto selecionado continua
  // sendo tratado pelo módulo de seleção fluida.
  paginas.addEventListener('copy', (e) => transferirBloco(e as ClipboardEvent, false), true);
  paginas.addEventListener('cut', (e) => transferirBloco(e as ClipboardEvent, true), true);

  function transferirBloco(e: ClipboardEvent, recortar: boolean): void {
    if (!estrutural() || e.defaultPrevented || !e.clipboardData) return;
    const selecaoTexto = window.getSelection();
    if (selecaoTexto && !selecaoTexto.isCollapsed && paginas.contains(selecaoTexto.anchorNode)) return;
    const bloco = st.doc.blocks.find((b) => b.id === st.selecao);
    if (!bloco || bloco.tipo.startsWith('pretextuais') || temRevisao(bloco)) return;
    const pacote = JSON.stringify({ versao: 1, bloco: { tipo: bloco.tipo, dados: bloco.dados, coluna: bloco.coluna } });
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData.setData(MIME_BLOCO, pacote);
    e.clipboardData.setData('text/plain', `[${bloco.tipo}]`);
    if (recortar) operar(() => { const i = indiceDe(bloco); st.removeBlock(bloco.id, { semHistorico: true }); return st.doc.blocks[Math.min(i, st.doc.blocks.length - 1)] ? null : null; }, null);
  }

  function colarBloco(pacote: string): boolean {
    let valor: unknown;
    try { valor = JSON.parse(pacote); } catch { return false; }
    if (!valor || typeof valor !== 'object') return false;
    const bloco = (valor as { versao?: unknown; bloco?: unknown }).bloco;
    if ((valor as { versao?: unknown }).versao !== 1 || !bloco || typeof bloco !== 'object') return false;
    const b = bloco as { tipo?: unknown; dados?: unknown; coluna?: unknown };
    if (typeof b.tipo !== 'string' || !b.dados || typeof b.dados !== 'object' || Array.isArray(b.dados)) return false;
    if (b.tipo.startsWith('pretextuais') || !blocks[b.tipo as keyof typeof blocks]) return false;
    const atual = alvoAtual()?.bloco ?? st.doc.blocks.find((item) => item.id === st.selecao);
    const indice = atual ? indiceDe(atual) + 1 : st.doc.blocks.length;
    const dados = structuredClone(b.dados as Record<string, unknown>);
    operar(() => {
      const id = criar(indice, b.tipo as string, dados, typeof b.coluna === 'string' ? b.coluna : undefined);
      return inicioDe(id);
    }, alvoAtual() ? pontoDe(alvoAtual()!) : null);
    return true;
  }

  document.addEventListener('pointerdown', (e) => {
    retorno = null;
    if (!menu.hidden && !menu.contains(e.target as Node)) fecharMenu();
  });
  window.addEventListener('resize', fecharMenu);

  return {
    /** O "+" sai de cena quando a edição fluida dá conta da inserção ali. */
    dispensaGuia: (borda: { posTextual?: unknown; posicaoPoster?: unknown; apenasNota?: boolean }): boolean =>
      estrutural() && !borda.posTextual && !borda.posicaoPoster && !borda.apenasNota,
  };
}
