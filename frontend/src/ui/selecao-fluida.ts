import { trazerFolhaDe } from './folha-unica.mts';
// Cada campo é um contenteditable independente. O navegador pinta um Range
// entre campos, mas recorta Selection.toString() no primeiro deles.
type Ponta = { no: Node; offset: number };
const seletor = '[contenteditable="true"][data-campo][data-id]';

function campo(no: Node | null) {
  return (no instanceof Element ? no : no?.parentElement)?.closest<HTMLElement>(seletor);
}

export function entreCampos(r: Range): boolean {
  const a = campo(r.startContainer), b = campo(r.endContainer);
  return !!a && !!b && a !== b && !!a.closest('#paginas') && !!b.closest('#paginas');
}

export function textoEntreCampos(r: Range): string {
  const copia = r.cloneContents();
  for (const br of copia.querySelectorAll('br')) br.replaceWith('\n');
  for (const li of copia.querySelectorAll('li + li')) li.prepend('\n');
  const partes = [...copia.querySelectorAll<HTMLElement>(seletor)]
    .filter(el => !el.parentElement?.closest(seletor));
  return partes.map((el, i) => {
    const separador = el.dataset.continuacaoDe;
    return (i === 0 ? '' : separador == null ? '\n' : decodeURIComponent(separador))
      + (el.textContent ?? '').replace(/\u200b/g, '');
  }).join('');
}

function pontaEm(x: number, y: number): Ponta | null {
  const pos = document.caretPositionFromPoint?.(x, y);
  if (pos) return { no: pos.offsetNode, offset: pos.offset };
  const r = document.caretRangeFromPoint?.(x, y);
  return r ? { no: r.startContainer, offset: r.startOffset } : null;
}

function borda(el: HTMLElement, fim: boolean): Ponta {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(!fim);
  return { no: r.startContainer, offset: r.startOffset };
}

export function ligarSelecaoFluida(op: {
  paginas: HTMLElement;
  permitido(): boolean;
  campos(): HTMLElement[];
  substituir(r: Range, texto: string): boolean;
  avisar(mensagem: string): void;
}) {
  const { paginas } = op;
  let inicio: Ponta | null = null;
  let arrastando = false;
  let destinoAtual: Ponta | null = null;
  let quadro = 0;
  function pintarArrasto() {
    quadro = 0;
    if (inicio && destinoAtual) selecionar(inicio, destinoAtual);
  }
  let camposDoArrasto: Set<HTMLElement> | null = null;
  function atual() {
    const s = getSelection();
    if (!s?.rangeCount || s.isCollapsed || !op.permitido()) return null;
    const r = s.getRangeAt(0);
    return paginas.contains(r.commonAncestorContainer) && entreCampos(r) ? r : null;
  }
  function selecionar(a: Ponta, b: Ponta) {
    if (!paginas.contains(a.no) || !paginas.contains(b.no)) return;
    getSelection()?.setBaseAndExtent(a.no, a.offset, b.no, b.offset);
  }
  document.addEventListener('selectionchange', () => {
    paginas.toggleAttribute('data-selecao-multipla', !!atual());
  });
  paginas.addEventListener('mousedown', e => {
    inicio = destinoAtual = null;
    camposDoArrasto = null;
    arrastando = false;
    if (e.button || e.detail > 1 || !op.permitido()) return;
    const alvo = campo(e.target as Node);
    if (!alvo) return;
    const p = pontaEm(e.clientX, e.clientY);
    if (!p || campo(p.no) !== alvo) return;
    const s = getSelection();
    if (e.shiftKey && s?.anchorNode && paginas.contains(s.anchorNode) && campo(s.anchorNode) !== alvo) {
      const origem = campo(s.anchorNode);
      camposDoArrasto = new Set(op.campos());
      if (!origem || !camposDoArrasto.has(origem) || !camposDoArrasto.has(alvo)) return;
      e.preventDefault();
      inicio = { no: s.anchorNode, offset: s.anchorOffset };
      selecionar(inicio, p);
    } else inicio = p;
  }, true);
  document.addEventListener('mousemove', e => {
    if (!inicio || !(e.buttons & 1)) return;
    const p = pontaEm(e.clientX, e.clientY);
    const destino = p && campo(p.no);
    if (!p || !destino || !paginas.contains(destino)) return;
    if (!arrastando && destino === campo(inicio.no)) return;
    const origem = campo(inicio.no);
    camposDoArrasto ??= new Set(op.campos());
    if (!origem || !camposDoArrasto.has(origem) || !camposDoArrasto.has(destino)) return;
    arrastando = true;
    e.preventDefault();
    // O Chromium pode recortar a seleção no primeiro contenteditable depois
    // do mousemove, mesmo com preventDefault. Reaplique antes da pintura.
    destinoAtual = p;
    if (!quadro) quadro = requestAnimationFrame(pintarArrasto);
  }, true);
  document.addEventListener('mouseup', () => {
    if (quadro) cancelAnimationFrame(quadro);
    pintarArrasto();
    inicio = destinoAtual = null;
    camposDoArrasto = null;
  }, true);
  paginas.addEventListener('click', e => {
    if (arrastando || (e.shiftKey && atual())) {
      arrastando = false;
      e.stopImmediatePropagation();
    }
  }, true);

  function substituir(r: Range, texto: string) {
    if (!op.substituir(r, texto)) {
      op.avisar('Não foi possível unir esta seleção: comece e termine em título/parágrafo e não deixe sugestões pendentes nela.');
      return false;
    }
    return true;
  }
  for (const tipo of ['copy', 'cut'] as const) {
    paginas.addEventListener(tipo, e => {
      const r = atual();
      if (!r || !e.clipboardData) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const texto = textoEntreCampos(r);
      if (tipo === 'copy' || substituir(r, '')) e.clipboardData.setData('text/plain', texto);
    }, true);
  }
  paginas.addEventListener('paste', e => {
    const r = atual();
    if (!r) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const texto = e.clipboardData?.getData('text/plain');
    if (texto) substituir(r, texto);
  }, true);
  paginas.addEventListener('beforeinput', e => {
    const r = atual();
    if (!r || !e.cancelable) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.inputType.startsWith('delete')) substituir(r, '');
    else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') substituir(r, '\n');
    else if (e.data) substituir(r, e.data);
  }, true);
  paginas.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || !op.permitido()) return;
    const s = getSelection();
    if (!s?.anchorNode || !s.focusNode || !paginas.contains(s.anchorNode)) return;
    const foco = campo(s.focusNode);
    if (!foco) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
      const campos = op.campos();
      if (!campos.includes(foco) || campos.length < 2) return;
      e.preventDefault();
      selecionar(borda(campos[0], false), borda(campos[campos.length - 1], true));
      return;
    }
    if (mod || e.altKey) return;
    const r = atual();
    if (r && ['Backspace', 'Delete', 'Enter'].includes(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      substituir(r, e.key === 'Enter' ? '\n' : '');
      return;
    }
    if (r && e.key === 'Tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!e.key.startsWith('Arrow') || (!r && !e.shiftKey)) return;
    const frente = e.key === 'ArrowDown' || e.key === 'ArrowRight';
    if (!e.shiftKey) {
      if (r) {
        e.preventDefault();
        const ponto = r.cloneRange();
        ponto.collapse(!frente);
        campo(ponto.startContainer)?.focus({ preventScroll: true });
        s.removeAllRanges();
        s.addRange(ponto);
      }
      return;
    }
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp';
    const antes = document.createRange();
    antes.selectNodeContents(foco);
    antes.setEnd(s.focusNode, s.focusOffset);
    const offset = antes.toString().length;
    const texto = foco.textContent ?? '';
    const limite = frente ? texto.slice(offset) : texto.slice(0, offset);
    if (!r && limite.replace(/\u200b/g, '')) {
      if (!vertical) return;
      antes.collapse(false);
      const linha = antes.getBoundingClientRect(), caixa = foco.getBoundingClientRect();
      if (frente ? caixa.bottom - linha.bottom > linha.height * .8 : linha.top - caixa.top > linha.height * .8) return;
    }
    const campos = op.campos();
    const indice = campos.indexOf(foco);
    if (indice < 0) return;
    const vizinho = campos[indice + (frente ? 1 : -1)];
    if (!vizinho && !r) return;
    e.preventDefault();
    const a = { no: s.anchorNode, offset: s.anchorOffset };
    if (vertical || !limite.replace(/\u200b/g, '')) {
      const destino = vizinho ?? foco;
      selecionar(a, borda(destino, vertical ? frente : !frente));
      trazerFolhaDe(destino);
      destino.scrollIntoView({block:'nearest'});
    } else {
      const pos = offset + (frente ? 1 : -1);
      const walker = document.createTreeWalker(foco, NodeFilter.SHOW_TEXT);
      let n: Node | null, resto = pos;
      while ((n = walker.nextNode())) {
        if (resto <= n.textContent!.length) { selecionar(a, {no:n, offset:resto}); break; }
        resto -= n.textContent!.length;
      }
    }
  }, true);
}
