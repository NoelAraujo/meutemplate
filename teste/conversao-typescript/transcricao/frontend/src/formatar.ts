// filepath: web/src/formatar.js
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

import { DATA_ATTR, CLASSE_CSS, ehCampoTextoCru } from './constants.ts';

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
export const campoAceitaFormato = (campo: string) => !ehCampoTextoCru(campo);

/**
 * Cada formato e a tag que o representa.
 *
 * São as MESMAS tags que o `editar.js` converte de volta para `**`, `*`, `__`,
 * `~~` e `==` — e as mesmas que o navegador produz com Ctrl+B/Ctrl+I/Ctrl+U.
 */
const FORMATOS = {
  bold:      { tag: 'b' },
  italic:    { tag: 'em' },
  underline: { tag: 'u' },
  strike:    { tag: 's' },
  keyterm:   { tag: 'span', classe: CLASSE_CSS.KEYTERM },
  code:      { tag: 'code' },
};

const seletorDe = (fmt: string) => {
  const { tag, classe } = FORMATOS[fmt as keyof typeof FORMATOS] as { tag: string; classe?: string };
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
function donoDoFormato(fmt: string, range: Range) {
  for (const no of [range.startContainer, range.endContainer]) {
    const el = (no.nodeType === Node.TEXT_NODE ? no.parentElement : no) as Element | null;
    const dono = el?.closest?.(seletorDe(fmt));
    if (dono) return dono;
  }
  return null;
}

/** Deixa o trecho (ou o elemento) selecionado, para emendar outro formato. */
function selecionarNo(no: Node) {
  const r = document.createRange();
  r.selectNodeContents(no);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(r);
}

/** Envolve a seleção na tag do formato. */
function envolver(fmt: string, range: Range) {
  const { tag, classe } = FORMATOS[fmt as keyof typeof FORMATOS] as { tag: string; classe?: string };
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
function desembrulhar(el: Element) {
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
function desfazer(fmt: string, range: Range) {
  const seletor = seletorDe(fmt);
  const frag = range.extractContents();

  // O formato pode estar no próprio recorte (a seleção pegou o `<b>` inteiro)
  // ou em elementos dentro dele.
  for (const el of [...frag.children]) if (el.matches?.(seletor)) desembrulhar(el);
  for (const el of [...(frag.querySelectorAll?.(seletor) || [])]) desembrulhar(el);

  const inseridos = [...frag.childNodes];
  range.insertNode(frag);
  if (inseridos.length) {
    const r = document.createRange();
    r.setStartBefore(inseridos[0]);
    r.setEndAfter(inseridos[inseridos.length - 1]);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  // Cascas vazias que sobraram nas beiradas (um `<b></b>` sem nada dentro).
  const campo = (range.startContainer.nodeType === Node.TEXT_NODE
    ? range.startContainer.parentElement : range.startContainer) as Element | null;
  for (const el of campo?.querySelectorAll?.(seletor) || []) {
    if (!(el.textContent ?? '').trim()) el.remove();
  }
}

/** Liga/desliga um formato no trecho selecionado. */
function alternar(fmt: string) {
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
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.paginas   contêiner das folhas
 * @param {HTMLElement} opcoes.area      contêiner que rola (para reposicionar)
 * @returns {{esconder:Function}}
 */
export function criarBarraDeFormato({ paginas, area }: {
    paginas: Element | null;
    area: Element | null;
}) {
  const barra = document.getElementById('fmt-barra')!;
  if (!barra) return { esconder() {} };

  let campoAtual: Element | null = null;   // o [data-campo] onde a seleção está

  const esconder = () => {
    barra.hidden = true;
    campoAtual = null;
  };

  /** O campo editável que contém a seleção, ou null. */
  function campoDaSelecao() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!paginas?.contains(range.commonAncestorContainer)) return null;
    let no: Node | null = range.commonAncestorContainer;
    if (no.nodeType === Node.TEXT_NODE) no = no.parentElement;
    const campo = (no as HTMLElement | null)?.closest?.('[data-campo]');
    // Equação e citação/referência não são texto editável à mão; código não
    // aceita marcação inline (a barra nem aparece).
    if (!campo || campo.hasAttribute(DATA_ATTR.TEX)) return null;
    if (!campoAceitaFormato((campo as HTMLElement).dataset.campo ?? '')) return null;
    return campo;
  }

  function posicionar(range: Range) {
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
  function acesos() {
    const sel = window.getSelection();
    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    for (const botao of barra.querySelectorAll('button[data-fmt]')) {
      const ligado = !!range && !range.collapsed && !!donoDoFormato((botao as HTMLElement).dataset.fmt ?? '', range);
      botao.setAttribute('aria-pressed', String(ligado));
    }
  }

  function atualizar() {
    const campo = campoDaSelecao();
    if (!campo) { esconder(); return; }
    const range = window.getSelection()?.getRangeAt(0);
    if (!range) { esconder(); return; }
    campoAtual = campo;
    barra.hidden = false;
    posicionar(range);
    acesos();
  }

  // --- eventos -------------------------------------------------------------
  document.addEventListener('selectionchange', atualizar);
  area?.addEventListener('scroll', () => {
    if (barra.hidden) return;
    const sel = window.getSelection();
    if (sel?.rangeCount) posicionar(sel.getRangeAt(0));
  }, true);

  // O `mousedown` não pode colapsar a seleção (ver comentário do topo).
  barra.addEventListener('mousedown', (e) => e.preventDefault());

  barra.addEventListener('click', (e) => {
    const botao = (e.target as Element | null)?.closest('button[data-fmt]');
    if (!botao) return;
    const fmt = (botao as HTMLElement).dataset.fmt ?? '';
    const campo = campoAtual || campoDaSelecao();
    if (!campo) { esconder(); return; }

    alternar(fmt);

    // Avisa o editor: o mesmo caminho de quando se digita (grava no estado,
    // agenda o redesenho com o cursor preservado).
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    atualizar();
  });

  // Saiu da folha (clicou num painel, por exemplo): a barra some.
  document.addEventListener('focusin', (e) => {
    if (!barra.hidden && !paginas?.contains(e.target as Node | null) && !barra.contains(e.target as Node | null)) esconder();
  });

  return { esconder, reancorar: atualizar };
}
