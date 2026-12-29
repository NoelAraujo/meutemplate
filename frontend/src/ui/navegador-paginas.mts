// filepath: web/src/ui/navegador-paginas.mts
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
// A página visível também é MEMÓRIA: `#paginas` nasce vazio (quem pagina é o
// JavaScript) e o navegador não restaura a rolagem de uma área que só ganha
// altura depois — sem isto, o F5 voltava sempre para a primeira folha. A
// posição mora numa chave própria do `localStorage` (a do LEITOR, não a do
// livro) e é restaurada a cada desenho do boot, até o leitor mexer.
//
// FRENTE 5 do UX-UI-CHECKLIST (5.1 widget, 5.2 salto direto, 5.3 memória).
// ============================================================================

import { indiceDaFolhaUnica, mostrarFolha } from './folha-unica.mts';

/**
 * Calcula o `scrollTop` para centralizar `folha` dentro de `area`.
 * Mesma conta que `rolarAteBloco` em `app.js`: retângulos crus, sem
 * `scrollIntoView`, para o `transform: scale` do zoom entrar sozinho.
 */
export interface ElementoComRetangulo {
  getBoundingClientRect(): Pick<DOMRect, 'top' | 'height'>;
}

export interface AreaComRolagem extends ElementoComRetangulo {
  scrollTop: number;
}

export function alvoScrollPara(area: AreaComRolagem, folha: ElementoComRetangulo): number {
  const r = folha.getBoundingClientRect();
  const a = area.getBoundingClientRect();
  if (!a.height) return 0;
  return Math.max(0,
    area.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2);
}

/** Devolve `i` no intervalo `[0, total-1]`; `0` quando `total <= 0`. */
export function clampIndice(total: number, i: number): number {
  if (!Number.isFinite(total) || total < 1) return 0;
  if (!Number.isFinite(i)) return 0;
  if (i < 0) return 0;
  if (i > total - 1) return total - 1;
  return i | 0;
}

/** As aberturas são 1–2, 3–4, 5–6… */
export function inicioDaAbertura(indice: number): number {
  return indice <= 0 ? 0 : 2 * Math.floor(indice / 2);
}

export function indiceAberturaAdjacente(indice: number, passo: number): number {
  const inicio = inicioDaAbertura(indice);
  if (passo < 0) return Math.max(0, inicio - 2);
  return inicio + 2;
}

/**
 * Lê o número do input de salto. Devolve 1-based (cap em `total`) ou `null`
 * se vazio / não-numérico / menor que 1.
 */
export function lerIndiceSalto(texto: unknown, total: number): number | null {
  const n = parseInt(String(texto ?? '').trim(), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  if (n > total) return total;
  return n;
}

/**
 * Quantos dígitos o chip de páginas precisa mostrar: o maior entre o TOTAL da
 * paginação e a página em que o leitor está (o índice é 0-based, o número
 * mostrado é `indice + 1`). O CSS lê isto em `--nav-digitos` para alargar a
 * pílula — com 100+ páginas o número deixa de ser cortado, e com 1–2 dígitos o
 * chip continua do tamanho de sempre.
 */
export function digitosDoChip(total: number, indice: number): number {
  const maior = Math.max(Number(total) || 0, (Number(indice) || 0) + 1, 1);
  return String(maior).length;
}

// --- a memória da página ---------------------------------------------------
//
// Chave do `localStorage`. Versionada, como as outras do editor: mudou a forma,
// muda a chave (`artbook-doc-v2`, `artbook-bancada-v1`).
export const CHAVE_LEITURA = 'artbook-leitura-v1';

/**
 * Índice 0-based a partir do que estava salvo — `{ indice }`, o número cru ou a
 * string de JSON de qualquer um dos dois. Devolve `null` quando não há posição
 * válida.
 *
 * "Sem memória" e "a primeira página" NÃO podem virar o mesmo valor: se o lixo
 * caísse em 0, um documento recém-aberto saltaria para a página 1 achando que
 * estava voltando para onde o leitor parou.
 */
interface DadoLeitura {
  indice?: unknown;
  deslocamento?: unknown;
}

export function indiceDeLeitura(bruto: unknown): number | null {
  const dado = typeof bruto === 'string' ? tentarJson(bruto) : bruto;
  const n = dado && typeof dado === 'object' ? (dado as DadoLeitura).indice : dado;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null;
}

/**
 * O DESLOCAMENTO do leitor dentro da folha, em px de layout (sem o zoom): 0
 * quando não há memória ou o valor é lixo.
 *
 * É o que faz o F5 voltar ao mesmo PONTO da página, e não só à página — a folha
 * é longa e quem estava lendo o pé dela não quer cair no meio. Fica em px de
 * layout porque o zoom pode ter mudado entre as duas visitas: quem multiplica
 * pelo zoom atual é o `rolarPara`.
 */
export function deslocamentoDeLeitura(bruto: unknown): number {
  const dado = typeof bruto === 'string' ? tentarJson(bruto) : bruto;
  const n = dado && typeof dado === 'object' ? (dado as DadoLeitura).deslocamento : null;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/** O que vai para o `localStorage`. Índice negativo (lixo) vira 0. */
export function leituraDeIndice(indice: number, deslocamento = 0): string {
  const d = Number(deslocamento);
  return JSON.stringify({
    indice: Math.max(0, indice | 0),
    deslocamento: Number.isFinite(d) ? Math.round(d * 100) / 100 : 0,
  });
}

function tentarJson(texto: string): unknown {
  try { return JSON.parse(texto); } catch { return null; }
}

// ---------------------------------------------------------------------------

const SEL_PAGINAS = '#paginas';
const SEL_FOLHA   = '.papel';
const SEL_AREA    = '.area';

/**
 * Constrói o widget e devolve uma API pequena (útil para testes).
 * Sem argumentos: monta em `document.body`.
 */
export interface EstadoNavegadorPaginas {
  total: number;
  indice: number;
}

export interface NavegadorPaginas {
  el: HTMLElement;
  destruir(): void;
  sincronizar(): void;
  estado(): EstadoNavegadorPaginas;
}

export interface OpcoesNavegadorPaginas {
  raiz?: ParentNode | null;
}

export function criarNavegador(
  { raiz = typeof document !== 'undefined' ? document.body : null }: OpcoesNavegadorPaginas = {},
): NavegadorPaginas | null {
  if (!raiz) return null; // ambiente sem DOM (ex.: testes unitários sem mock).

  const nav = document.createElement('nav');
  nav.className = 'nav-paginas';
  nav.setAttribute('aria-label', 'Navegação de páginas e zoom');
  nav.innerHTML = [
    // Cartão no topo: input numérico grande (o número é SEMPRE editável); o total
    // de páginas fica num segundo cartão logo abaixo. Não tem mais "modo salto" — o input É a UI.
    '<div class="nav-paginas-num" data-nav="num" role="group"',
    '     title="Clique no número para ir a uma página (Enter salta; Esc cancela)">',
    '  <input type="number" min="1" step="1" inputmode="numeric"',
    '         class="nav-paginas-atual" data-nav="atual"',
    '         aria-label="Página atual">',
    '</div>',
    '<div class="nav-paginas-total" data-nav="total" title="Total de páginas" aria-label="Total de páginas">0</div>',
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
  const controlesZoom = document.getElementById('controles-zoom');
  const origemZoom = controlesZoom?.parentNode;
  const proximoZoom = controlesZoom?.nextSibling;
  if (controlesZoom) {
    controlesZoom.hidden = false;
    nav.appendChild(controlesZoom);
  }
  raiz.appendChild(nav);

  const elCartao = nav.querySelector<HTMLElement>('[data-nav="num"]')!;
  const elInput  = nav.querySelector<HTMLInputElement>('[data-nav="atual"]')!;
  const elTotal  = nav.querySelector<HTMLElement>('[data-nav="total"]')!;
  const elBtnAnt = nav.querySelector<HTMLButtonElement>('[data-nav="ant"]')!;
  const elBtnPro = nav.querySelector<HTMLButtonElement>('[data-nav="pro"]')!;
  /** `<section class="papel">` atualmente em `#paginas`. */
  let paginas: HTMLElement[] = [];
  let total = 0;
  /** 0-based; o `IntersectionObserver` é quem atualiza. */
  let indiceVisivel = 0;
  /**
   * Página a que o F5 tem de voltar (0-based), lida UMA vez, ou `null`. É um
   * valor à parte de `indiceVisivel` de propósito: o clamp de um desenho
   * passageiro (documento ainda carregando, menos folhas por um instante) não
   * pode apagar a memória.
   */
  const posicaoSalva = lerLeituraSalva();
  /** O ponto DENTRO da folha salva (px de layout, sem o zoom). */
  const deslocamentoSalvo = lerDeslocamentoSalvo();
  /**
   * O ponto em que o leitor está AGORA (mesma unidade do salvo). Guardado à
   * parte porque o zoom é aplicado com o topo do documento como âncora: ao
   * mudar o zoom, a vista escorrega sozinha, e é este valor — o de antes da
   * mudança — que devolve o leitor ao mesmo trecho da folha.
   */
  let deslocamentoAtual = deslocamentoSalvo;
  /**
   * O restauro manda até o LEITOR mexer. O boot desenha mais de uma vez (as
   * fontes de matemática, o projeto que chega do disco) e cada desenho troca os
   * nós: restaurar uma vez só deixaria a página certa por acaso.
   */
  let restauroArmado = posicaoSalva != null;
  // A área ganha altura depois do boot do Svelte. A restauração nativa pode
  // chegar depois da nossa e recolocar a barra na posição do DOM anterior.
  const restauroNativo = globalThis.history?.scrollRestoration;
  if (restauroNativo != null) globalThis.history.scrollRestoration = 'manual';

  function lerLeituraSalva() {
    try { return indiceDeLeitura(globalThis.localStorage?.getItem(CHAVE_LEITURA)); }
    catch { return null; }   // modo privado: sem memória, e sem quebrar o boot
  }

  function lerDeslocamentoSalvo() {
    try { return deslocamentoDeLeitura(globalThis.localStorage?.getItem(CHAVE_LEITURA)); }
    catch { return 0; }
  }

  /** O zoom em vigor, lido do CSS (é lá que o `app.js` o escreve). */
  function zoomAtual() {
    const bruto = getComputedStyle(document.documentElement).getPropertyValue('--zoom');
    const n = parseFloat(bruto);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }

  /**
   * O deslocamento do leitor dentro da folha visível, em px de LAYOUT (dividido
   * pelo zoom): assim ele sobrevive a uma mudança de zoom entre as visitas.
   */
  function deslocamentoDaFolha() {
    const area = areaScroll();
    const folha = paginas[indiceVisivel];
    if (!area || !folha) return 0;
    return (area.scrollTop - alvoScrollPara(area, folha)) / zoomAtual();
  }

  function gravarLeitura(indice: number, deslocamento = 0): void {
    try {
      globalThis.localStorage?.setItem(CHAVE_LEITURA, leituraDeIndice(indice, deslocamento));
    } catch { /* cota cheia ou modo privado: o widget funciona sem lembrar */ }
  }

  /** Grava a posição de leitura inteira: a folha E o ponto dentro dela. */
  function memorizar() {
    if (restauroArmado) return;   // o leitor ainda não tomou a frente
    const indice = indiceNaVista();
    if (indice !== indiceVisivel) {
      indiceVisivel = indice;
      pintar();
    }
    deslocamentoAtual = deslocamentoDaFolha();
    gravarLeitura(indiceVisivel, deslocamentoAtual);
  }

  /**
   * O leitor tomou a frente (rolou, clicou, digitou). Sem isto, cada redesenho
   * puxaria de volta a página salva e brigaria com quem está lendo.
   */
  function desarmar() { restauroArmado = false; }

  /**
   * Nova página visível: pinta e grava a memória. Enquanto o restauro está
   * armado, quem manda é a página salva — o observador só volta a decidir depois
   * do primeiro gesto do leitor (ver `desarmar`). Sem esta guarda, um documento
   * ou zoom em que a folha restaurada ocupa pouca área faria o widget piscar
   * para a folha vizinha já no boot.
   */
  function definirVisivel(i: number): void {
    if (!Number.isFinite(i) || i === indiceVisivel || restauroArmado) return;
    indiceVisivel = i;
    pintar();
  }

  function areaScroll(): HTMLElement | null { return document.querySelector<HTMLElement>(SEL_AREA); }
  function revistaAtiva() {
    return document.documentElement.dataset.revista === 'sim'
      || document.documentElement.dataset.paginasPares === 'sim';
  }
  function indiceDeNavegacao(i: number): number { return revistaAtiva() ? inicioDaAbertura(i) : i; }

  // Em uma abertura as duas folhas têm a mesma altura e interseção. Busca binária
  // na lista verticalmente ordenada evita ler getBoundingClientRect de todas as folhas.
  function indiceNaVista() {
    const unica = indiceDaFolhaUnica();
    if (unica !== null) return Math.min(unica, Math.max(0, paginas.length - 1));
    const area = areaScroll();
    if (!area || !paginas.length) return indiceVisivel;
    const rArea = area.getBoundingClientRect();
    const centro = (rArea.top + rArea.bottom) / 2;
    const passo = revistaAtiva() ? 2 : 1;
    const total = Math.ceil(paginas.length / passo);
    let esq = 0;
    let dir = total - 1;
    while (esq < dir) {
      const meio = (esq + dir) >> 1;
      const r = paginas[meio * passo].getBoundingClientRect();
      if (r.bottom < centro) esq = meio + 1;
      else dir = meio;
    }
    let melhor: { indice: number; distancia: number } | null = null;
    for (let k = Math.max(0, esq - 1); k <= Math.min(total - 1, esq + 1); k++) {
      const i = k * passo;
      const r = paginas[i].getBoundingClientRect();
      if (r.bottom <= rArea.top || r.top >= rArea.bottom) continue;
      const distancia = Math.abs((r.top + r.bottom) / 2 - centro);
      if (!melhor || distancia < melhor.distancia) melhor = { indice: i, distancia };
    }
    return melhor?.indice ?? indiceVisivel;
  }

  function atualizarPaginaVisivel() {
    definirVisivel(indiceNaVista());
  }

  let quadroRolagem: number | null = null;
  function aoRolar() {
    if (restauroArmado || quadroRolagem !== null) return;
    quadroRolagem = requestAnimationFrame(() => {
      quadroRolagem = null;
      atualizarPaginaVisivel();
    });
  }

  let timerLeitura: number | null = null;
  function aoRolarLeitura() {
    if (restauroArmado) return;   // ainda não é o leitor quem manda
    if (timerLeitura !== null) clearTimeout(timerLeitura);
    timerLeitura = setTimeout(memorizar, 250);
  }

  function rolarPara(i: number, comportamento: ScrollBehavior = 'smooth', deslocamento = 0): void {
    const alvo = indiceDeNavegacao(i);
    if (!paginas[alvo]) return;
    const area = areaScroll();
    if (!area) return;
    if (alvo !== indiceVisivel) {
      indiceVisivel = alvo;
      pintar();
    }
    const trocou = mostrarFolha(paginas[alvo]);
    const ponto = alvoScrollPara(area, paginas[alvo]) + deslocamento * zoomAtual();
    area.scrollTo({ top: Math.max(0, ponto), behavior: trocou ? 'auto' : comportamento });
  }

  /**
   * Volta para a página da memória — sem animação, para o leitor cair direto
   * nela. Roda a cada recolhida de nós enquanto o leitor não mexeu (ver
   * `restauroArmado`).
   */
  function restaurar() {
    if (!restauroArmado || posicaoSalva == null || !total) return;
    rolarPara(clampIndice(total, posicaoSalva), 'auto', deslocamentoSalvo);
  }

  /**
   * Escreve `--nav-digitos` na pílula. Quem decide a largura é o CSS (ver
   * `.nav-paginas` em `ui.css`); aqui só se conta quantos dígitos o chip tem de
   * aguentar: o total da paginação — que é o pior caso de um salto — e o que o
   * leitor está DIGITANDO agora (ele pode escrever um número maior que o total
   * antes do Enter; sem isto o número sairia cortado durante a digitação).
   */
  function ajustarLarguraDoChip() {
    const digitados = String(elInput.value).replace(/\D/g, '').length;
    const digitos = Math.max(digitosDoChip(total, indiceVisivel), digitados);
    nav.style.setProperty('--nav-digitos', String(digitos));
  }

  function pintar() {
    elTotal.textContent = String(total);
    elInput.value = total ? String(indiceVisivel + 1) : '';
    elInput.placeholder = total ? '' : '—';
    ajustarLarguraDoChip();
    // A Estrutura (modo Páginas) acompanha a folha que o leitor está vendo.
    window.dispatchEvent(new CustomEvent('artbook:pagina-visivel', { detail: { indice: indiceVisivel } }));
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

  let io: IntersectionObserver | null = null;
  function soltar() { if (io) { io.disconnect(); io = null; } }

  function amarrar() {
    soltar();
    total = paginas.length;
    indiceVisivel = indiceDeNavegacao(clampIndice(total, restauroArmado ? indiceVisivel : indiceDaFolhaUnica() ?? indiceVisivel));
    if (!total) { pintar(); return; }
    const root = areaScroll();
    const observador = new IntersectionObserver(() => {
      // As entradas contêm apenas as folhas que mudaram de interseção. Elas
      // não são uma fotografia de todas as folhas visíveis após um salto.
      atualizarPaginaVisivel();
    }, {
      root: root || null,
      // Folga no topo (-20%) e no fundo (-55%): a troca acontece quando a
      // folha já ocupa uma boa fatia da área, não no primeiro pixel que cruza.
      rootMargin: '-20% 0px -55% 0px',
      threshold: [0, 0.25, 0.5, 0.75, 1],
    });
    io = observador;
    paginas.forEach((p, i) => { p.dataset.navIdx = String(i); observador.observe(p); });
    pintar();
  }

  function recoletar() {
    const host = document.querySelector<HTMLElement>(SEL_PAGINAS);
    paginas = host ? Array.from(host.querySelectorAll<HTMLElement>(SEL_FOLHA)) : [];
    if (indiceVisivel >= paginas.length) indiceVisivel = 0;
    amarrar();
    restaurar();
  }

  // ---- eventos do widget ------------------------------------------------

  elBtnAnt.addEventListener('click', () => { desarmar(); rolarPara(revistaAtiva()
    ? indiceAberturaAdjacente(indiceVisivel, -1) : clampIndice(total, indiceVisivel - 1)); });
  elBtnPro.addEventListener('click', () => { desarmar(); rolarPara(revistaAtiva()
    ? indiceAberturaAdjacente(indiceVisivel, 1) : clampIndice(total, indiceVisivel + 1)); });

  // O input É a UI: digitar um número + Enter salta; Esc cancela a edição
  // (volta o valor ao atual). O input também escuta o ciclo de vida do
  // foco: ganha foco seleciona tudo; perde foco re-pinta com o estado real.
  elInput.max = total ? String(total) : '';
  elInput.addEventListener('focus', () => { if (total) elInput.select(); });
  // Cada tecla re-mede a pílula: o número que está sendo digitado pode ter mais
  // dígitos que a página atual e não pode sair cortado.
  elInput.addEventListener('input', ajustarLarguraDoChip);
  elInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      desarmar();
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
    if (n != null && n - 1 !== indiceVisivel) { desarmar(); rolarPara(n - 1); }
    elInput.value = String(indiceVisivel + 1);
  });

  // ---- amarração ao documento ------------------------------------------

  let mo: MutationObserver | null = null;
  function iniciar() {
    const host = document.querySelector<HTMLElement>(SEL_PAGINAS);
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
  // O `aoRolar` acima só cuida da revista; ESTE grava a memória da leitura
  // (folha + ponto dentro dela) depois que o leitor para de rolar.
  areaObservada?.addEventListener('scroll', aoRolarLeitura, { passive: true });
  const concluirLeitura = () => {
    if (timerLeitura !== null) clearTimeout(timerLeitura);
    memorizar();
  };
  areaObservada?.addEventListener('scrollend', concluirLeitura);
  window.addEventListener('pagehide', concluirLeitura);
  // Qualquer gesto do leitor desarma o restauro (ver `desarmar`): `wheel` e
  // `touchstart` cobrem a rolagem, `pointerdown` o clique (inclusive na barra
  // de rolagem, no widget e no papel) e `keydown` o teclado. A captura no
  // `window` é de propósito: o clique pode cair fora da área do papel.
  areaObservada?.addEventListener('wheel', desarmar, { passive: true });
  areaObservada?.addEventListener('touchstart', desarmar, { passive: true });
  window.addEventListener('pointerdown', desarmar, true);
  window.addEventListener('keydown', desarmar, true);
  // Lado a lado a folha salva muda de altura na rolagem: o boot liga esse modo depois do
  // primeiro restauro, e sem refazê-lo o F5 caía longe, com o número da folha certo.
  const aoTrocarRevista = () => { amarrar(); if (restauroArmado) restaurar(); aoRolar(); };
  window.addEventListener('artbook:revista', aoTrocarRevista);
  window.addEventListener('artbook:paginas-pares', aoTrocarRevista);
  window.addEventListener('artbook:folha-unica', atualizarPaginaVisivel);
  // O zoom muda o TAMANHO da folha, e com ele o alvo de rolagem que o restauro
  // calculou. Enquanto o leitor não mexeu, re-ancora a página salva no zoom
  // novo: sem isto o F5 caía na folha certa, mas olhando outra parte dela.
  const aoTrocarZoom = () => {
    // No boot quem manda é a posição salva; depois dele, o ponto em que o
    // leitor estava — sem isto o `+`/`−` empurrava a folha e a vista ia parar
    // noutra página, arrastando a memória junto.
    if (restauroArmado) restaurar();
    else rolarPara(indiceVisivel, 'auto', deslocamentoAtual);
  };
  window.addEventListener('artbook:zoom', aoTrocarZoom);

  return {
    el: nav,
    destruir() {
      soltar();
      if (mo) { mo.disconnect(); mo = null; }
      if (quadroRolagem !== null) cancelAnimationFrame(quadroRolagem);
      areaObservada?.removeEventListener('scroll', aoRolar);
      areaObservada?.removeEventListener('scroll', aoRolarLeitura);
      areaObservada?.removeEventListener('scrollend', concluirLeitura);
      window.removeEventListener('pagehide', concluirLeitura);
      areaObservada?.removeEventListener('wheel', desarmar);
      areaObservada?.removeEventListener('touchstart', desarmar);
      window.removeEventListener('pointerdown', desarmar, true);
      window.removeEventListener('keydown', desarmar, true);
      window.removeEventListener('artbook:revista', aoTrocarRevista);
      window.removeEventListener('artbook:paginas-pares', aoTrocarRevista);
      window.removeEventListener('artbook:folha-unica', atualizarPaginaVisivel);
      window.removeEventListener('artbook:zoom', aoTrocarZoom);
      if (timerLeitura !== null) clearTimeout(timerLeitura);
      if (restauroNativo != null) globalThis.history.scrollRestoration = restauroNativo;
      if (controlesZoom && origemZoom) {
        controlesZoom.hidden = true;
        origemZoom.insertBefore(controlesZoom, proximoZoom?.parentNode === origemZoom ? proximoZoom : null);
      }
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
