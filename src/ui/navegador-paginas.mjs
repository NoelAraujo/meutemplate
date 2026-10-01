// filepath: web/src/ui/navegador-paginas.mjs
// ============================================================================
// NAVEGADOR FLUTUANTE DE PÁGINAS — chip no canto inferior direito da área do
// papel: `▲ pág. X de Y ▼` com salto direto.
//
// Auto-monta, sem tocar `app.js`: ele re-renderiza #paginas a cada alteração,
// e este módulo se re-aperta com MutationObserver quando os nós trocam. O
// scroll root é `<section class="area">`, que é o mesmo que `app.js` usa para
// rolar até blocos (ver `rolarAteBloco`).
//
// A `IntersectionObserver` com folga no topo e no fundo (-20% / -55%) é o que
// decide qual folha "está visível": a troca acontece quando ela já ocupa uma
// fatia razoável da área, não no limiar de 1 pixel — decisão coerente com a
// piscada e o realce do inspetor.
//
// FRENTE 5 do UX-UI-CHECKLIST (5.1 widget + 5.2 salto direto).
// ============================================================================

/**
 * Calcula o `scrollTop` para centralizar `folha` dentro de `area`.
 * Mesma conta que `rolarAteBloco` em `app.js`: retângulos crus, sem
 * `scrollIntoView`, para o `transform: scale` do zoom entrar sozinho.
 */
export function alvoScrollPara(area, folha) {
  const r = folha.getBoundingClientRect();
  const a = area.getBoundingClientRect();
  if (!a.height) return 0;
  return Math.max(0,
    area.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2);
}

/** Devolve `i` no intervalo `[0, total-1]`; `0` quando `total <= 0`. */
export function clampIndice(total, i) {
  if (!Number.isFinite(total) || total < 1) return 0;
  if (!Number.isFinite(i)) return 0;
  if (i < 0) return 0;
  if (i > total - 1) return total - 1;
  return i | 0;
}

/**
 * Lê o número do input de salto. Devolve 1-based (cap em `total`) ou `null`
 * se vazio / não-numérico / menor que 1.
 */
export function lerIndiceSalto(texto, total) {
  const n = parseInt(String(texto ?? '').trim(), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  if (n > total) return total;
  return n;
}

// ---------------------------------------------------------------------------

const SEL_PAGINAS = '#paginas';
const SEL_FOLHA   = '.papel';
const SEL_AREA    = '.area';

/**
 * Constrói o widget e devolve uma API pequena (útil para testes).
 * Sem argumentos: monta em `document.body`.
 */
export function criarNavegador({ raiz = typeof document !== 'undefined' ? document.body : null } = {}) {
  if (!raiz) return null; // ambiente sem DOM (ex.: testes unitários sem mock).

  const nav = document.createElement('nav');
  nav.className = 'nav-paginas';
  nav.setAttribute('aria-label', 'Navegar pelas páginas');
  nav.innerHTML = [
    '<button type="button" class="nav-paginas-btn" data-nav="ant"',
    '         title="Página anterior" aria-label="Página anterior">▲</button>',
    '<button type="button" class="nav-paginas-num" data-nav="num"',
    '         title="Ir para uma página específica" aria-label="Página atual, abrir salto">',
    '  <span class="nav-paginas-r">pág.</span>',
    '  <span data-nav="atual">—</span>',
    '  <span class="nav-paginas-r">de</span>',
    '  <span data-nav="total">—</span>',
    '</button>',
    '<button type="button" class="nav-paginas-btn" data-nav="pro"',
    '         title="Próxima página" aria-label="Próxima página">▼</button>',
    '<form class="nav-paginas-salto" data-nav="salto" hidden>',
    '  <input type="number" min="1" inputmode="numeric"',
    '         aria-label="Número da página" placeholder="Nº">',
    '  <button type="submit" title="Ir (Enter)">ir</button>',
    '  <button type="button" data-nav="cancelar" aria-label="Cancelar">✕</button>',
    '</form>',
  ].join('');
  raiz.appendChild(nav);

  const elAtual  = nav.querySelector('[data-nav="atual"]');
  const elTotal  = nav.querySelector('[data-nav="total"]');
  const elBtnAnt = nav.querySelector('[data-nav="ant"]');
  const elBtnPro = nav.querySelector('[data-nav="pro"]');
  const elNum    = nav.querySelector('[data-nav="num"]');
  const elSalto  = nav.querySelector('[data-nav="salto"]');
  const elInput  = elSalto.querySelector('input');

  /** `<section class="papel">` atualmente em `#paginas`. */
  let paginas = [];
  let total = 0;
  /** 0-based; o `IntersectionObserver` é quem atualiza. */
  let indiceVisivel = 0;

  function areaScroll() { return document.querySelector(SEL_AREA); }

  function rolarPara(i) {
    if (!paginas[i]) return;
    const area = areaScroll();
    if (!area) return;
    area.scrollTo({ top: alvoScrollPara(area, paginas[i]), behavior: 'smooth' });
  }

  function pintar() {
    elTotal.textContent = String(total);
    elAtual.textContent = total ? String(indiceVisivel + 1) : '—';
    elBtnAnt.disabled = !total || indiceVisivel <= 0;
    elBtnPro.disabled = !total || indiceVisivel >= total - 1;
    elNum.disabled = !total;
    elNum.setAttribute('aria-disabled', String(!total));
  }

  // ---- observadores ----------------------------------------------------

  let io = null;
  function soltar() { if (io) { io.disconnect(); io = null; } }

  function amarrar() {
    soltar();
    total = paginas.length;
    indiceVisivel = clampIndice(total, indiceVisivel);
    if (!total) { pintar(); return; }
    const root = areaScroll();
    io = new IntersectionObserver((entradas) => {
      // Pega a folha visível com maior fatia da área: a mais "central".
      let melhor = null;
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        if (!melhor || e.intersectionRatio > melhor.intersectionRatio) melhor = e;
      }
      if (!melhor) return;
      const idx = Number(melhor.target.dataset.navIdx);
      if (Number.isFinite(idx) && idx !== indiceVisivel) {
        indiceVisivel = idx;
        pintar();
      }
    }, {
      root: root || null,
      // Folga no topo (-20%) e no fundo (-55%): a troca acontece quando a
      // folha já ocupa uma boa fatia da área, não no primeiro pixel que cruza.
      rootMargin: '-20% 0px -55% 0px',
      threshold: [0, 0.25, 0.5, 0.75, 1],
    });
    paginas.forEach((p, i) => { p.dataset.navIdx = String(i); io.observe(p); });
    pintar();
  }

  function recoletar() {
    const host = document.querySelector(SEL_PAGINAS);
    paginas = host ? Array.from(host.querySelectorAll(SEL_FOLHA)) : [];
    if (indiceVisivel >= paginas.length) indiceVisivel = 0;
    amarrar();
  }

  // ---- eventos do widget ------------------------------------------------

  elBtnAnt.addEventListener('click', () => rolarPara(clampIndice(total, indiceVisivel - 1)));
  elBtnPro.addEventListener('click', () => rolarPara(clampIndice(total, indiceVisivel + 1)));

  function abrirSalto() {
    if (!total) return;
    elNum.hidden = true;
    elSalto.hidden = false;
    elInput.max = String(total);
    elInput.value = String(indiceVisivel + 1);
    elInput.focus();
    elInput.select();
  }
  function fecharSalto() {
    elSalto.hidden = true;
    elNum.hidden = false;
  }

  elNum.addEventListener('click', abrirSalto);
  elSalto.querySelector('[data-nav="cancelar"]').addEventListener('click', fecharSalto);
  elSalto.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const n = lerIndiceSalto(elInput.value, total);
    if (n == null) { fecharSalto(); return; }
    fecharSalto();
    rolarPara(n - 1);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !elSalto.hidden) { fecharSalto(); elNum.focus(); }
  });

  // ---- amarração ao documento ------------------------------------------

  let mo = null;
  function iniciar() {
    const host = document.querySelector(SEL_PAGINAS);
    if (!host) return false;
    recoletar();
    mo = new MutationObserver(recoletar);
    mo.observe(host, { childList: true });
    return true;
  }
  if (!iniciar()) {
    // #paginas ainda não existe: espera aparecer uma única vez.
    const moEspera = new MutationObserver(() => { if (iniciar()) moEspera.disconnect(); });
    moEspera.observe(document.documentElement, { childList: true, subtree: true });
  }

  return {
    el: nav,
    destruir() {
      soltar();
      if (mo) { mo.disconnect(); mo = null; }
      nav.remove();
    },
    /** Força uma re-leitura dos nós (útil em testes). */
    sincronizar: recoletar,
    /** Snapshot do estado atual: `{ total, indice }`. */
    estado() { return { total, indice: indiceVisivel }; },
  };
}

// Auto-monta: quem importa o módulo ganha o widget sem instanciar.
// Em ambiente sem `window`/`document` (Node nos testes) o `criarNavegador`
// também tem guarda interna e devolve `null` — ver uso em `criarNavegador()`.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const montar = () => criarNavegador();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar, { once: true });
  } else {
    montar();
  }
}