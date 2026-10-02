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

/** As aberturas são 1–2, 3–4, 5–6… */
export function inicioDaAbertura(indice) {
  return indice <= 0 ? 0 : 2 * Math.floor(indice / 2);
}

export function indiceAberturaAdjacente(indice, passo) {
  const inicio = inicioDaAbertura(indice);
  if (passo < 0) return Math.max(0, inicio - 2);
  return inicio + 2;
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
    // Cartão no topo: input numérico grande (o número é SEMPRE editável) com o
    // total pequeno logo abaixo. Não tem mais "modo salto" — o input É a UI.
    '<div class="nav-paginas-num" data-nav="num" role="group"',
    '     title="Clique no número para ir a uma página (Enter salta; Esc cancela)">',
    '  <input type="number" min="1" step="1" inputmode="numeric"',
    '         class="nav-paginas-atual" data-nav="atual"',
    '         aria-label="Página atual">',
    '  <span class="nav-paginas-total" data-nav="total">de 0</span>',
    '</div>',
    '<hr class="nav-paginas-sep" aria-hidden="true">',
    // Chevrons redondos, um em cima do outro. Os glifos SVG são mais
    // amigáveis que `▲/▼` no desenho em escala alta.
    '<button type="button" class="nav-paginas-btn" data-nav="ant"',
    '         title="Página anterior (↑)" aria-label="Página anterior">',
    '  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">',
    '    <path d="M3 10.5 L8 6 L13 10.5" fill="none" stroke="currentColor"',
    '          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    '  </svg>',
    '</button>',
    '<button type="button" class="nav-paginas-btn" data-nav="pro"',
    '         title="Próxima página (↓)" aria-label="Próxima página">',
    '  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">',
    '    <path d="M3 5.5 L8 10 L13 5.5" fill="none" stroke="currentColor"',
    '          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    '  </svg>',
    '</button>',
  ].join('');
  raiz.appendChild(nav);

  const elCartao = nav.querySelector('[data-nav="num"]');
  const elInput  = nav.querySelector('[data-nav="atual"]');
  const elTotal  = nav.querySelector('[data-nav="total"]');
  const elBtnAnt = nav.querySelector('[data-nav="ant"]');
  const elBtnPro = nav.querySelector('[data-nav="pro"]');
  /** `<section class="papel">` atualmente em `#paginas`. */
  let paginas = [];
  let total = 0;
  /** 0-based; o `IntersectionObserver` é quem atualiza. */
  let indiceVisivel = 0;

  function areaScroll() { return document.querySelector(SEL_AREA); }
  function revistaAtiva() { return document.documentElement.dataset.revista === 'sim'; }
  function indiceDeNavegacao(i) { return revistaAtiva() ? inicioDaAbertura(i) : i; }

  // Em uma abertura as duas folhas têm a mesma altura e interseção. Usamos a
  // linha cujo centro está mais perto do centro visível da área.
  function atualizarAberturaVisivel() {
    const area = areaScroll();
    if (!area || !paginas.length) return;
    const rArea = area.getBoundingClientRect();
    const centro = (rArea.top + rArea.bottom) / 2;
    let melhor = null;
    for (let i = 0; i < paginas.length; i += 2) {
      const r = paginas[i].getBoundingClientRect();
      const distancia = Math.abs((r.top + r.bottom) / 2 - centro);
      if (!melhor || distancia < melhor.distancia) melhor = { indice: i, distancia };
    }
    if (melhor && melhor.indice !== indiceVisivel) {
      indiceVisivel = melhor.indice;
      pintar();
    }
  }

  let quadroRolagem = null;
  function aoRolar() {
    if (!revistaAtiva() || quadroRolagem !== null) return;
    quadroRolagem = requestAnimationFrame(() => {
      quadroRolagem = null;
      atualizarAberturaVisivel();
    });
  }

  function rolarPara(i) {
    const alvo = indiceDeNavegacao(i);
    if (!paginas[alvo]) return;
    const area = areaScroll();
    if (!area) return;
    indiceVisivel = alvo;
    pintar();
    area.scrollTo({ top: alvoScrollPara(area, paginas[alvo]), behavior: 'smooth' });
  }

  function pintar() {
    elTotal.textContent = `de ${total}`;
    elInput.value = total ? String(indiceVisivel + 1) : '';
    elInput.placeholder = total ? '' : '—';
    const semTotal = !total;
    const anterior = revistaAtiva() ? indiceAberturaAdjacente(indiceVisivel, -1) : indiceVisivel - 1;
    const proxima = revistaAtiva() ? indiceAberturaAdjacente(indiceVisivel, 1) : indiceVisivel + 1;
    elBtnAnt.disabled = semTotal || anterior < 0 || anterior === indiceVisivel;
    elBtnPro.disabled = semTotal || proxima >= total;
    elCartao.setAttribute('aria-disabled', String(semTotal));
    elInput.disabled = semTotal;
    if (revistaAtiva() && total) {
      const primeira = indiceVisivel + 1;
      const ultima = Math.min(total, primeira + 1);
      elCartao.title = primeira === ultima ? `Página ${primeira} de ${total}`
        : `Páginas ${primeira}–${ultima} de ${total}`;
    } else {
      elCartao.title = 'Clique no número para ir a uma página (Enter salta; Esc cancela)';
    }
  }

  // ---- observadores ----------------------------------------------------

  let io = null;
  function soltar() { if (io) { io.disconnect(); io = null; } }

  function amarrar() {
    soltar();
    total = paginas.length;
    indiceVisivel = indiceDeNavegacao(clampIndice(total, indiceVisivel));
    if (!total) { pintar(); return; }
    const root = areaScroll();
    io = new IntersectionObserver((entradas) => {
      if (revistaAtiva()) { aoRolar(); return; }
      // Pega a folha visível com maior fatia da área: a mais "central".
      let melhor = null;
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        if (!melhor || e.intersectionRatio > melhor.intersectionRatio) melhor = e;
      }
      if (!melhor) return;
      const idx = indiceDeNavegacao(Number(melhor.target.dataset.navIdx));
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

  elBtnAnt.addEventListener('click', () => rolarPara(revistaAtiva()
    ? indiceAberturaAdjacente(indiceVisivel, -1) : clampIndice(total, indiceVisivel - 1)));
  elBtnPro.addEventListener('click', () => rolarPara(revistaAtiva()
    ? indiceAberturaAdjacente(indiceVisivel, 1) : clampIndice(total, indiceVisivel + 1)));

  // O input É a UI: digitar um número + Enter salta; Esc cancela a edição
  // (volta o valor ao atual). O input também escuta o ciclo de vida do
  // foco: ganha foco seleciona tudo; perde foco re-pinta com o estado real.
  elInput.max = total ? String(total) : '';
  elInput.addEventListener('focus', () => { if (total) elInput.select(); });
  elInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      const n = lerIndiceSalto(elInput.value, total);
      if (n != null) rolarPara(n - 1);
      elInput.blur();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      elInput.value = total ? String(indiceVisivel + 1) : '';
      elInput.blur();
    }
  });
  elInput.addEventListener('blur', () => {
    // Se o usuário digitou algo e saiu sem Enter, re-pinta o estado real
    // (e ainda salta se for válido).
    if (!total) { elInput.value = ''; return; }
    const n = lerIndiceSalto(elInput.value, total);
    if (n != null && n - 1 !== indiceVisivel) rolarPara(n - 1);
    elInput.value = String(indiceVisivel + 1);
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
  const areaObservada = areaScroll();
  areaObservada?.addEventListener('scroll', aoRolar, { passive: true });
  const aoTrocarRevista = () => { amarrar(); aoRolar(); };
  window.addEventListener('artbook:revista', aoTrocarRevista);

  return {
    el: nav,
    destruir() {
      soltar();
      if (mo) { mo.disconnect(); mo = null; }
      if (quadroRolagem !== null) cancelAnimationFrame(quadroRolagem);
      areaObservada?.removeEventListener('scroll', aoRolar);
      window.removeEventListener('artbook:revista', aoTrocarRevista);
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
