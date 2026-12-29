// filepath: frontend/src/formatar.ts
// ============================================================================
// BARRA DE FORMATO NA SELEÇÃO (estilo Word)
//
// Selecionou texto na folha, aparece uma barrinha em cima da linha, centrada no
// trecho, com os comandos do livro: negrito, itálico, sublinhado, riscado,
// termo-chave e código.
//
// Quatro detalhes que decidem se isso funciona ou não:
//
// 1. O BOTÃO NÃO PODE ROUBAR A SELEÇÃO. Ao clicar num botão, o `mousedown`
//    padrão do navegador colapsa a seleção antes do `click` chegar — o comando
//    cairia num cursor vazio. Por isso o `mousedown` da barra é cancelado
//    (`preventDefault`): a seleção fica de pé e o `click` trabalha nela.
//
// 2. O LIGA/DESLIGA É NOSSO, NÃO DO `execCommand`. Ele é deprecado e, medido
//    aqui, não desfaz o formato: com o trecho já em negrito, clicar em N de
//    novo reaplicava em vez de tirar — e o `queryCommandState` respondia errado
//    tanto para seleção feita por código quanto para vários arrastos de mouse.
//    Então a decisão sai da árvore do DOM (`donoDoFormato`) e a execução é
//    nossa: envolver em `<b>`, `<em>`, `<u>`, `<s>` — as mesmas tags que o
//    `editar.js` converte de volta para `**`, `*`, `__`, `~~` — ou desfazer,
//    partindo o elemento em três quando a seleção pega só um pedaço dele.
//
// 3. NEM TODO LUGAR ACEITA FORMATO. Os comandos valem para PROSA: o parágrafo,
//    o título, a nota, a legenda, o crédito. No código (bloco `codigo` e as
//    listagens da prancha) eles não têm sentido — o texto vira `lstlisting`, que
//    não interpreta marcação. Nesses campos a barra fica escondida (ver
//    `campoAceitaFormato`).
//
// 4. O ESTADO PRECISA SER AVISADO. Nem todo comando dispara `input` sozinho, e
//    sem isso a marcação do bloco não seria atualizada. Depois de cada comando
//    a barra emite um `input` no campo — o mesmo caminho de quando se digita.
// ============================================================================

import { guardarUltimaEscolha, lerUltimaEscolha, type ModoLacuna } from './ui/lacuna-popover.mts';
import { DATA_ATTR, CLASSE_CSS, ehCampoTextoCru } from './constants.ts';
import { permiteTamanhoInline, tamanhoInline } from './tamanhos-inline.mts';
import { FONTES_INLINE, fonteInline, permiteFonteInline, type FonteInlineId } from './fontes-inline.mts';

type Formato = 'bold' | 'italic' | 'underline' | 'strike' | 'keyterm' | 'code';
type TagFormato = 'b' | 'em' | 'u' | 's' | 'span' | 'code';

interface DefinicaoFormato {
  tag: TagFormato;
  classe?: string;
}

interface OpcoesBarraDeFormato {
  paginas: HTMLElement;
  area: HTMLElement;
  aoTrocarFonte?: () => void;
}

interface BarraDeFormato {
  esconder: () => void;
  reancorar?: () => void;
}

/**
 * O campo aceita formatação inline?
 *
 * Código NÃO aceita: o bloco `codigo` e as listagens da prancha viram
 * `lstlisting` no `.tex`, que não interpreta marcação — um `**negrito**` ali
 * sairia como asteriscos literais no PDF. Como a folha mostra o `<pre>` cru, a
 * barra não teria nem onde segurar a marca. Por isso ela nem aparece.
 *
 * O `data-campo` de uma listagem da prancha é um caminho
 * (`linhas.<id>.codigo.codigo`); `ehCampoTextoCru` olha o último segmento.
 */
/**
 * Transforma a seleção numa lacuna de atividade (`{{texto}}` ou `{{texto|letras}}`).
 * O trecho vira o elemento `data-lacuna`, que o `editar.ts` devolve à marcação.
 * Devolve false quando a seleção não serve (vazia, com quebra de linha ou com
 * `|`/`}`, que a sintaxe não comporta).
 */
export function transformarEmLacuna(range: Range, letras: boolean, larguraMm: number | null = null): boolean {
  const texto = range.toString().replace(/\s+/g, ' ').trim();
  if (!texto || /[|{}]/.test(texto)) return false;
  const lacuna = document.createElement('span');
  const marca = letras ? `${texto}|letras` : larguraMm ? `${texto}|${Math.round(larguraMm)}` : texto;
  lacuna.setAttribute('data-lacuna', marca);
  lacuna.setAttribute('contenteditable', 'false');
  lacuna.textContent = texto;
  range.deleteContents();
  range.insertNode(lacuna);
  return true;
}

/** localStorage, ou null onde ele não existe (testes, modo privado). */
const guardaLocal = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

export const campoAceitaFormato = (campo?: string): boolean => !ehCampoTextoCru(campo);

/**
 * Cada formato e a tag que o representa.
 *
 * São as MESMAS tags que o `editar.js` converte de volta para `**`, `*`, `__`,
 * `~~` e `==` — e as mesmas que o navegador produz com Ctrl+B/Ctrl+I/Ctrl+U.
 */
const FORMATOS: Record<Formato, DefinicaoFormato> = {
  bold:      { tag: 'b' },
  italic:    { tag: 'em' },
  underline: { tag: 'u' },
  strike:    { tag: 's' },
  keyterm:   { tag: 'span', classe: CLASSE_CSS.KEYTERM },
  code:      { tag: 'code' },
};

function ehFormato(valor: string): valor is Formato {
  return Object.hasOwn(FORMATOS, valor);
}

const seletorDe = (fmt: Formato): string => {
  const { tag, classe } = FORMATOS[fmt];
  return classe ? `${tag}.${classe}` : tag;
};

/**
 * O elemento que JÁ aplica este formato no trecho selecionado, ou null.
 *
 * A detecção é feita na árvore do DOM, não no `queryCommandState`: ele responde
 * errado quando a seleção foi feita por código e, no Chrome, também em vários
 * arrastos de mouse — o botão deixava de acender e o clique reaplicava o
 * formato em vez de tirar.
 */
function donoDoFormato(fmt: Formato, range: Range): Element | null {
  for (const no of [range.startContainer, range.endContainer]) {
    const el = no.nodeType === Node.TEXT_NODE ? no.parentElement : no;
    const dono = el instanceof Element ? el.closest(seletorDe(fmt)) : null;
    if (dono) return dono;
  }
  return null;
}

/** Deixa o trecho (ou o elemento) selecionado, para emendar outro formato. */
function selecionarNo(no: Node): void {
  const r = document.createRange();
  r.selectNodeContents(no);
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(r);
}

/** Envolve a seleção na tag do formato. */
function envolver(fmt: Formato, range: Range): void {
  const { tag, classe } = FORMATOS[fmt];
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  try {
    range.surroundContents(el);
  } catch {
    // A seleção atravessa elementos: extrai e reencapsula.
    el.appendChild(range.extractContents());
    range.insertNode(el);
  }
  selecionarNo(el);
}

/** Desembrulha um elemento: os filhos sobem para o lugar dele. */
function desembrulhar(el: Element): void {
  const pai = el.parentNode;
  if (!pai) return;
  while (el.firstChild) pai.insertBefore(el.firstChild, el);
  pai.removeChild(el);
}

/**
 * Tira o formato SÓ do trecho selecionado.
 *
 * O trabalho de partir os nós de texto ao meio fica com o navegador: o
 * `extractContents` recorta exatamente a seleção e deixa um cursor no buraco.
 * O que foi recortado perde a tag do formato e volta para o mesmo lugar — o
 * que ficou fora da seleção continua formatado. Sem isso, tirar o negrito de
 * uma palavra apagaria o negrito da frase inteira.
 */
function desfazer(fmt: Formato, range: Range): void {
  const seletor = seletorDe(fmt);
  // O DONO do formato na seleção — guardado ANTES do recorte, porque depois o
  // nó pode ficar vazio na árvore e o `range` já não aponta para ele.
  const dono = donoDoFormato(fmt, range);
  const frag = range.extractContents();

  // O formato pode estar no próprio recorte (a seleção pegou o `<b>` inteiro)
  // ou em elementos dentro dele.
  for (const el of [...frag.children]) if (el.matches?.(seletor)) desembrulhar(el);
  for (const el of [...(frag.querySelectorAll?.(seletor) || [])]) desembrulhar(el);

  const inseridos = [...frag.childNodes];
  // O caso mais comum (duplo clique na palavra) NÃO traz o elemento no recorte:
  // a seleção é o CONTEÚDO do `<span class=keyterm>`, então o recorte é só
  // texto e o elemento fica VAZIO na árvore. Reinserir dentro dele manteria o
  // formato — era o "não consigo tirar o destaque". O recorte volta no LUGAR do
  // dono, que sai da árvore.
  if (dono && dono.isConnected && !dono.textContent?.trim() && dono.parentNode) {
    dono.parentNode.insertBefore(frag, dono);
    dono.remove();
  } else {
    range.insertNode(frag);
  }
  if (inseridos.length) {
    const r = document.createRange();
    r.setStartBefore(inseridos[0]);
    r.setEndAfter(inseridos[inseridos.length - 1]);
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(r);
  }

  // Cascas vazias que sobraram nas beiradas (um `<b></b>` sem nada dentro).
  // O `closest` inclui o PRÓPRIO contêiner: quando o recorte foi o conteúdo de
  // um elemento do formato, é ele — e não um descendente — que ficou vazio.
  const campo = range.startContainer.nodeType === Node.TEXT_NODE
    ? range.startContainer.parentElement : range.startContainer;
  const raiz = campo instanceof Element ? campo : campo?.parentElement;
  const cascas = new Set<Element>();
  const propria = raiz?.closest(seletor);
  if (propria) cascas.add(propria);
  for (const el of raiz?.querySelectorAll(seletor) || []) cascas.add(el);
  for (const el of cascas) if (!el.textContent?.trim()) el.remove();
}

const SELETOR_TAMANHO = '[data-tamanho-inline]';

/**
 * Dá um tamanho ao trecho (ou o do modelo, sem `pt`). Um trecho dentro de outro
 * já redimensionado sai dele, que se parte em dois; o negrito e as demais marcas
 * que ficavam entre os dois acompanham o trecho.
 */
export function definirTamanho(range: Range, pt: number | undefined): void {
  const ancestral = range.commonAncestorContainer;
  const dono = (ancestral instanceof Element ? ancestral : ancestral.parentElement)?.closest(SELETOR_TAMANHO);
  let conteudo: Node = range.extractContents();
  for (const el of [...(conteudo as DocumentFragment).querySelectorAll(SELETOR_TAMANHO)]) desembrulhar(el);
  if (dono) {
    for (let el = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
      el && el !== dono; el = el.parentElement) {
      const casca = el.cloneNode(false);
      casca.appendChild(conteudo);
      conteudo = casca;
    }
    const resto = document.createRange();
    resto.setStart(range.startContainer, range.startOffset);
    resto.setEndAfter(dono);
    dono.after(resto.extractContents());
    range.setStartAfter(dono);
    range.collapse(true);
  }
  const span = document.createElement('span');
  if (pt) {
    span.dataset.tamanhoInline = String(pt);
    span.style.setProperty('--tamanho-inline', `${pt}pt`);
  }
  span.append(conteudo);
  range.insertNode(span);
  for (const vizinho of [span.previousElementSibling, span.nextElementSibling]) {
    if (vizinho?.matches(SELETOR_TAMANHO) && !vizinho.textContent) vizinho.remove();
  }
  selecionarNo(span);
}

/** Liga/desliga um formato no trecho selecionado. */
function alternar(fmt: Formato): boolean {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return false;
  const dono = donoDoFormato(fmt, range);
  if (dono) desfazer(fmt, range);
  else envolver(fmt, range);
  return true;
}

/**
 * Liga a barra de formato à folha.
 *
 */
export function criarBarraDeFormato({ paginas, area, aoTrocarFonte }: OpcoesBarraDeFormato): BarraDeFormato {
  const elementoBarra = document.getElementById('fmt-barra');
  if (!elementoBarra) return { esconder() {} };
  const barra: HTMLElement = elementoBarra;

  const seletorFonte = document.createElement('button');
  seletorFonte.type = 'button'; seletorFonte.textContent = 'Fonte ▾';
  seletorFonte.setAttribute('aria-label', 'Fonte do trecho selecionado');
  seletorFonte.setAttribute('aria-expanded', 'false');
  seletorFonte.setAttribute('aria-controls', 'fmt-fontes');
  const menuFontes = document.createElement('div'); menuFontes.id = 'fmt-fontes';
  menuFontes.className = 'fmt-fontes'; menuFontes.hidden = true;
  menuFontes.setAttribute('role', 'group'); menuFontes.setAttribute('aria-label', 'Fontes do trecho');
  for (const fonte of FONTES_INLINE) {
    const botao = document.createElement('button'); botao.type = 'button';
    botao.dataset.fonte = fonte.id; botao.textContent = fonte.nome;
    if (fonte.familia) botao.style.fontFamily = fonte.familia;
    menuFontes.append(botao);
  }
  barra.append(seletorFonte, menuFontes);

  // Menu "Lacuna ▾": duas opções visuais e a largura do traço em botões (um
  // <input> tomaria o foco, colapsaria a seleção e a barra sumiria).
  const botaoLacuna = barra.querySelector<HTMLButtonElement>('#fmt-lacuna');
  const menuLacuna = barra.querySelector<HTMLElement>('#fmt-lacuna-menu');
  let larguraLacuna: number | null = lerUltimaEscolha(guardaLocal()).largura;
  function marcarLargura(): void {
    menuLacuna?.querySelectorAll<HTMLButtonElement>('[data-lacuna-largura]').forEach((b) => {
      const v = b.dataset.lacunaLargura ? Number(b.dataset.lacunaLargura) : null;
      b.setAttribute('aria-pressed', String(v === larguraLacuna));
    });
  }
  marcarLargura();
  function fecharLacuna(): void {
    if (!menuLacuna || !botaoLacuna) return;
    menuLacuna.hidden = true; botaoLacuna.setAttribute('aria-expanded', 'false');
  }
  let ancoraRibbon: HTMLButtonElement | null = null;
  /** Mantém o estado no botão de origem e na raiz para o CSS. */
  function marcarFontesAbertas(aberto: boolean): void {
    seletorFonte.setAttribute('aria-expanded', String(aberto && !ancoraRibbon));
    ancoraRibbon?.setAttribute('aria-expanded', String(aberto));
    document.documentElement.toggleAttribute('data-fontes-abertas', aberto);
  }
  function fecharFontes(): void {
    menuFontes.hidden = true;
    marcarFontesAbertas(false);
    ancoraRibbon = null;
    barra.removeAttribute('data-fontes-ribbon');
    menuFontes.style.removeProperty('left');
    menuFontes.style.removeProperty('top');
    menuFontes.style.removeProperty('max-height');
  }
  function posicionarFontesRibbon(): void {
    if (!ancoraRibbon) return;
    const r = ancoraRibbon.getBoundingClientRect();
    const faixa = ancoraRibbon.closest('.ribbon-faixa')?.getBoundingClientRect();
    if (!r.width || !faixa || r.right <= faixa.left || r.left >= faixa.right) {
      fecharFontes();
      return;
    }
    menuFontes.style.left = Math.max(6, Math.min(r.left, innerWidth - menuFontes.offsetWidth - 6)) + 'px';
    menuFontes.style.top = (r.bottom + 6) + 'px';
    menuFontes.style.maxHeight = Math.max(0, innerHeight - r.bottom - 12) + 'px';
  }
  seletorFonte.addEventListener('meutemplate:fontes-ribbon', e => {
    const botao = (e as CustomEvent<HTMLButtonElement>).detail;
    if (botao === ancoraRibbon) { fecharFontes(); return; }
    if (barra.hidden || seletorFonte.hidden || botao.disabled) return;
    fecharLacuna();
    ancoraRibbon = botao;
    barra.setAttribute('data-fontes-ribbon', '');
    menuFontes.hidden = false;
    marcarFontesAbertas(true);
    posicionarFontesRibbon();
  });
  window.addEventListener('resize', posicionarFontesRibbon);
  document.addEventListener('scroll', e => {
    if (ancoraRibbon && e.target instanceof Element && e.target.contains(ancoraRibbon)) posicionarFontesRibbon();
  }, true);
  document.addEventListener('keydown', e => {
    if (ancoraRibbon && e.key === 'Escape') {
      e.preventDefault();
      fecharFontes();
    }
  }, true);
  function atualizarPerfilFonte(): void {
    seletorFonte.hidden = !permiteFonteInline(document.documentElement.dataset.perfilDocumento);
    if (seletorFonte.hidden) fecharFontes();
  }
  new MutationObserver(atualizarPerfilFonte).observe(document.documentElement, { attributes: true, attributeFilter: ['data-perfil-documento'] });
  atualizarPerfilFonte();
  let campoAtual: HTMLElement | null = null;   // o [data-campo] onde a seleção está

  const esconder = () => {
    barra.hidden = true;
    fecharFontes();
    fecharLacuna();
    campoAtual = null;
  };

  /** O campo editável que contém a seleção, ou null. */
  function campoDaSelecao() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!paginas.contains(range.commonAncestorContainer)) return null;
    const ancestral = range.commonAncestorContainer;
    const no = ancestral.nodeType === Node.TEXT_NODE ? ancestral.parentElement : ancestral;
    const campo = no instanceof Element ? no.closest<HTMLElement>('[data-campo]') : null;
    // Equação e citação/referência não são texto editável à mão; código não
    // aceita marcação inline (a barra nem aparece).
    if (!campo || campo.hasAttribute(DATA_ATTR.TEX) || campo.closest('[data-gerado-latex]')) return null;
    if (!campoAceitaFormato(campo.dataset.campo)) return null;
    return campo;
  }

  function posicionar(range: Range): void {
    const r = range.getBoundingClientRect();
    if (!r.width && !r.height) { esconder(); return; }
    const largura = barra.offsetWidth || 260;
    const altura = barra.offsetHeight || 32;
    const margem = 6;
    let x = r.left + r.width / 2 - largura / 2;
    let y = r.top - altura - 8;                  // em cima da linha, centrada
    x = Math.max(margem, Math.min(x, window.innerWidth - largura - margem));
    if (y < margem) y = r.bottom + 8;            // sem espaço em cima: vai embaixo
    barra.style.left = `${Math.round(x)}px`;
    barra.style.top = `${Math.round(y)}px`;
  }

  /** Marca os botões cujo formato já está aplicado no trecho selecionado. */
  function acesos(): void {
    const sel = window.getSelection();
    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    for (const botao of barra.querySelectorAll<HTMLButtonElement>('button[data-fmt]')) {
      const formato = botao.dataset.fmt;
      const ligado = !!range && !range.collapsed && !!formato && ehFormato(formato)
        && !!donoDoFormato(formato, range);
      botao.setAttribute('aria-pressed', String(ligado));
    }
  }

  function atualizar(): void {
    const campo = campoDaSelecao();
    if (!campo) { esconder(); return; }
    const sel = window.getSelection();
    if (!sel?.rangeCount) { esconder(); return; }
    const range = sel.getRangeAt(0);
    campoAtual = campo;
    barra.hidden = false;
    posicionar(range);
    acesos();
  }

  async function aplicarFonte(id: FonteInlineId): Promise<void> {
    if (!permiteFonteInline(document.documentElement.dataset.perfilDocumento)) return;
    const fonte = fonteInline(id), campo = campoAtual || campoDaSelecao();
    const selecao = window.getSelection();
    if (!fonte || !campo || !selecao?.rangeCount) return;
    const range = selecao.getRangeAt(0).cloneRange();
    if (range.collapsed) return;
    fecharFontes();
    if (fonte.familia) await document.fonts.load(`12px "${fonte.familia}"`);
    if (!campo.isConnected || !campo.contains(range.commonAncestorContainer)) return;
    if (!permiteFonteInline(document.documentElement.dataset.perfilDocumento)) return;
    const conteudo = range.extractContents();
    for (const filho of [...conteudo.querySelectorAll('[data-fonte-inline]')]) desembrulhar(filho);
    const span = document.createElement('span'); span.dataset.fonteInline = fonte.id;
    span.append(conteudo); range.insertNode(span); selecionarNo(span);
    aoTrocarFonte?.();
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatFontName' }));
    atualizar();
  }
  // O ribbon pede; vazio devolve o trecho ao tamanho do modelo.
  document.addEventListener('meutemplate:tamanho-do-trecho', e => {
    const pt = tamanhoInline((e as CustomEvent<string>).detail);
    const campo = campoAtual || campoDaSelecao();
    const selecao = window.getSelection();
    if (!campo || !selecao?.rangeCount || !permiteTamanhoInline(document.documentElement.dataset.perfilDocumento)) return;
    const range = selecao.getRangeAt(0);
    if (range.collapsed || !campo.contains(range.commonAncestorContainer)) return;
    definirTamanho(range, pt);
    aoTrocarFonte?.();
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatFontSize' }));
    atualizar();
  });
  seletorFonte.addEventListener('click', () => {
    fecharLacuna();
    menuFontes.hidden = !menuFontes.hidden;
    marcarFontesAbertas(!menuFontes.hidden);
  });
  menuFontes.addEventListener('click', e => {
    const botao = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-fonte]') : null;
    const fonte = fonteInline(botao?.dataset.fonte);
    if (fonte) void aplicarFonte(fonte.id);
  });
  document.addEventListener('pointerdown', e => { if (e.target instanceof Node && !barra.contains(e.target) && !ancoraRibbon?.contains(e.target)) fecharFontes(); });
  barra.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menuFontes.hidden) { e.preventDefault(); fecharFontes(); seletorFonte.focus(); }
    if (e.key === 'Escape' && menuLacuna && !menuLacuna.hidden) { e.preventDefault(); fecharLacuna(); botaoLacuna?.focus(); }
  });

  /** Aplica a lacuna na seleção atual e lembra a escolha para o Ctrl+Shift+L. */
  function aplicarLacuna(modo: ModoLacuna, largura: number | null): void {
    const campo = campoAtual || campoDaSelecao();
    const sel = window.getSelection();
    if (!campo || !sel?.rangeCount || sel.getRangeAt(0).collapsed) return;
    const larg = modo === 'traco' ? largura : null;   // a largura vale só no traço
    if (!transformarEmLacuna(sel.getRangeAt(0), modo === 'letras', larg)) return;
    guardarUltimaEscolha(guardaLocal(), { modo, largura });
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatLacuna' }));
    esconder();
  }

  // Ctrl+Shift+L: repete a última escolha (traço, na primeira vez).
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.key.toLowerCase() !== 'l') return;
    if (!campoDaSelecao()) return;
    e.preventDefault();
    const ultima = lerUltimaEscolha(guardaLocal());
    aplicarLacuna(ultima.modo, ultima.largura);
  });

  // --- eventos -------------------------------------------------------------
  document.addEventListener('selectionchange', atualizar);
  area.addEventListener('scroll', () => {
    if (barra.hidden) return;
    const sel = window.getSelection();
    if (sel?.rangeCount) posicionar(sel.getRangeAt(0));
  }, { capture: true, passive: true });

  // O `mousedown` não pode colapsar a seleção (ver comentário do topo).
  barra.addEventListener('mousedown', (e: MouseEvent) => e.preventDefault());

  barra.addEventListener('click', (e: MouseEvent) => {
    const alvo = e.target;
    const alvoEl = alvo instanceof Element ? alvo : null;
    if (alvoEl?.closest('#fmt-lacuna')) {
      if (!menuLacuna || !botaoLacuna) return;
      fecharFontes();
      menuLacuna.hidden = !menuLacuna.hidden;
      botaoLacuna.setAttribute('aria-expanded', String(!menuLacuna.hidden));
      return;
    }
    const botaoLargura = alvoEl?.closest<HTMLButtonElement>('button[data-lacuna-largura]');
    if (botaoLargura) {
      larguraLacuna = botaoLargura.dataset.lacunaLargura ? Number(botaoLargura.dataset.lacunaLargura) : null;
      marcarLargura();
      return;
    }
    const botaoAcaoLacuna = alvoEl?.closest<HTMLButtonElement>('button[data-lacuna-acao]');
    if (botaoAcaoLacuna) {
      aplicarLacuna(botaoAcaoLacuna.dataset.lacunaAcao === 'letras' ? 'letras' : 'traco', larguraLacuna);
      return;
    }
    const botao = alvo instanceof Element ? alvo.closest<HTMLButtonElement>('button[data-fmt]') : null;
    if (!botao) return;
    const fmt = botao.dataset.fmt;
    if (!fmt || !ehFormato(fmt)) return;
    const campo = campoAtual || campoDaSelecao();
    if (!campo) { esconder(); return; }

    if (!alternar(fmt)) return;

    // Avisa o editor: o mesmo caminho de quando se digita (grava no estado,
    // agenda o redesenho com o cursor preservado).
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: `format${fmt[0].toUpperCase()}${fmt.slice(1)}` }));
    atualizar();
  });

  // Saiu da folha (clicou num painel, por exemplo): a barra some.
  document.addEventListener('focusin', (e: FocusEvent) => {
    const alvo = e.target;
    if (!barra.hidden && alvo instanceof Node && !paginas.contains(alvo) && !barra.contains(alvo)) esconder();
  });

  return { esconder, reancorar: atualizar };
}
