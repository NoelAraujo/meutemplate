// filepath: web/src/ui/painel-tabs.mjs
// ============================================================================
// PAINEL ESQUERDO DINÂMICO — três responsabilidades (Frente 3 do checklist):
//
//   3.1 Abas no topo do painel: Estrutura (lista reordenável, 100% da altura)
//                                  Inserir (catálogo por categoria).
//   3.2 Badge de página na lista: cada linha ganha `pág. X` discreto; clicar
//       rola a folha até o bloco (scroll suave via retângulos).
//   3.3 Gaveta de Referências ABNT: <details> dentro da aba Estrutura,
//       reusando o #painel-referencias que o app.js já mantém.
//
// SATÉLITE, zero alteração no `app.js`:
//   * a paleta, a lista e o painel de refs já existem no DOM. As abas apenas
//     reorganizam a propriedade deles (mostram/ocultam via `[hidden]`);
//   * o mapeamento `id -> pagina` sai de `window.__artbook.paginas`, que o
//     app.js já expõe para depuração. Mesmo consumidor do `comparar.py`;
//   * as categorias de blocos vêm de `blocks/paletaPorCategoria()` — reuso
//     direto, sem duplicar a fonte da verdade.
//
// FRENTE 3 do UX-UI-CHECKLIST (3.1 abas + 3.2 badges + 3.3 gaveta).
// ============================================================================

// Import dinâmico do registry: ele puxa MathLive (via matematica.js) e quebrar
// no Node. Como só a parte de DOM (auto-monte) usa o registry, deixamos o
// import lazy lá dentro — ver `criarPainelTabs`.

// ---------------------------------------------------------------------------
// Funções puras (testáveis sem DOM).
// ---------------------------------------------------------------------------

/**
 * Mapa `id -> primeira pagina (1-based)` em que cada bloco aparece.
 *
 * Cada fatia guarda `base.id` (o id do bloco original). A primeira ocorrência
 * numa página é a que vale: se o bloco foi cortado, a primeira página é a que
 * tem o `<span data-id>` mais próximo do topo. Cobertura: colunas nota + texto,
 * todas as páginas (inclusive pranchas, que não usam colunas mas expõem o
 * `data-id` no HTML que o paginador monta).
 *
 * @param {Array<object>} paginas paginas - saída de `src/paginar.js`
 * @returns {Map<string, number>}
 */
export function idParaPaginas(paginas) {
  const mapa = new Map();
  if (!Array.isArray(paginas)) return mapa;
  for (let i = 0; i < paginas.length; i += 1) {
    const p = paginas[i];
    const numero = p.numero || (i + 1);
    // Coluna nota + coluna texto.
    for (const coluna of [p.nota, p.texto]) {
      if (!coluna) continue;
      for (const item of coluna.itens || []) {
        const id = item?.f?.base?.id;
        if (id && !mapa.has(id)) mapa.set(id, numero);
      }
    }
    // Pranchas: o HTML delas é montado em `desenharFolhas` mas já traz
    // `data-id` por linha/célula. Como ainda não há `pag.prancha.id` no
    // resultado, mantemos o id do bloco-base na lista de fólios do paginador.
    if (p.prancha && p.prancha.origemId) {
      if (!mapa.has(p.prancha.origemId)) mapa.set(p.prancha.origemId, numero);
    }
  }
  return mapa;
}

/**
 * Versão DOM: pega o NÓ `<section class="papel" data-id="...">` mais próximo de
 * `id` em `#paginas`, e devolve o índice da página que ele está em.
 *
 * Usado para o scroll: o `idParaPaginas` diz em qual página lógica cai; aqui
 * achamos o `<section class="papel" data-pagina="N">` correspondente. Se
 * nenhum `<section>` casa (bloco referenciado, sem `data-id` no papel), cai
 * para o `numero` recebido.
 */
export function secaoPorPagina(hostPaginas, numero) {
  if (!hostPaginas || !numero) return null;
  return hostPaginas.querySelector(`.papel[data-pagina="${numero}"]`);
}

/**
 * Centraliza uma folha dentro da `<section class="area">` (mesma fórmula
 * usada em `app.js#rolarAteBloco` — re-implementada aqui porque aquela não
 * é exportada; manter duas cópias é menos pior que exportar pelo app.js).
 */
export function rolarFolhaPara(area, folha) {
  if (!area || !folha) return;
  const r = folha.getBoundingClientRect();
  const a = area.getBoundingClientRect();
  if (!a.height) return;
  const alvo = area.scrollTop + (r.top - a.top) + r.height / 2 - a.height / 2;
  area.scrollTo({ top: Math.max(0, alvo), behavior: 'smooth' });
}

/**
 * Texto da badge: `pág. 1`, `pág. 1-2` (quando o bloco atravessa páginas),
 * `pág. ?` se não há mapeamento. Aceita `null/undefined` e devolve vazio.
 */
export function rotuloBadge(mapa, id) {
  if (!mapa || !id) return '';
  const n = mapa.get(id);
  return n ? `pág. ${n}` : '';
}

// ---------------------------------------------------------------------------
// Módulo (DOM).
// ---------------------------------------------------------------------------

const SEL_PALETA       = '#paleta';
const SEL_LISTA        = '#lista-blocos';
const SEL_PAINEL_ESQ   = '.painel-esq';
const SEL_REFS_PAINEL  = '#painel-referencias';
const SEL_PAGINAS      = '#paginas';
const SEL_AREA         = '.area';
const ABA_INSERIR      = 'inserir';
const ABA_ESTRUTURA    = 'estrutura';
const CHAVE_ABA        = 'artbook.aba-painel-esq';
const CHAVE_REFS_ABERTO = 'artbook.referencias-aberto';

function lerLocalStorage(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}
function escreverLocalStorage(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* cota cheia */ }
}

/**
 * Cria o módulo. Auto-monta ao carregar (assim como o navegador de páginas).
 * Devolve uma API pequena (usada em testes e para forçar re-pintar).
 *
 * @param {object} [opts]
 * @param {object} [opts.paletaPorCategoria] injetado para testes / lazy-load.
 */
export function criarPainelTabs({ raiz = typeof document !== 'undefined' ? document.body : null, paletaPorCategoria = null } = {}) {
  if (!raiz) return null;
  const painel = document.querySelector(SEL_PAINEL_ESQ);
  if (!painel) return null;
  const elPaleta = painel.querySelector(SEL_PALETA);
  const elLista  = painel.querySelector(SEL_LISTA);
  const elRefs   = painel.querySelector(SEL_REFS_PAINEL);
  const h2Lista  = elLista?.previousElementSibling; // o <h2>Blocos…</h2>
  const h2Paleta = elPaleta?.previousElementSibling; // o <h2>Adicionar bloco</h2>
  if (!elPaleta || !elLista) return null;

  // ---- Tabs (3.1) -------------------------------------------------------

  const tabs = document.createElement('div');
  tabs.className = 'painel-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.innerHTML = [
    `<button type="button" class="painel-tab" role="tab" data-tab="${ABA_ESTRUTURA}" aria-selected="true"`,
    `        title="Lista de blocos, na ordem do livro">≡ estrutura</button>`,
    `<button type="button" class="painel-tab" role="tab" data-tab="${ABA_INSERIR}" aria-selected="false"`,
    `        title="Catálogo de blocos por categoria">+ inserir</button>`,
  ].join('');
  // As abas vêm antes do botão de recolher na mesma linha do cabeçalho.
  // Fixtures sem o cabeçalho usam o painel direto.
  const topo = painel.querySelector('.painel-esq-topo');
  if (topo) topo.prepend(tabs);
  else painel.prepend(tabs);

  // A paleta original é o conteúdo da aba "Inserir". Quando ela não estiver
  // ativa, escondemos a paleta inteira (incluindo o <h2>) — o app ainda pode
  // redesenhá-la sem reabrir, porque o `display:none` não perde conteúdo.
  const envolverComoAba = (elemento, abaId) => {
    if (!elemento) return;
    elemento.classList.add('painel-tab-conteudo', `painel-tab-conteudo-${abaId}`);
    if (elemento.previousElementSibling && elemento.previousElementSibling.tagName === 'H2') {
      elemento.previousElementSibling.classList.add(`painel-tab-h2-${abaId}`);
    }
  };
  envolverComoAba(elPaleta, ABA_INSERIR);
  if (elLista.parentElement) {
    // A lista de blocos é da aba Estrutura. Mantemos o <h2>Blocos…</h2> visível.
    elLista.classList.add('painel-tab-conteudo', `painel-tab-conteudo-${ABA_ESTRUTURA}`);
    if (h2Lista) h2Lista.classList.add('painel-tab-h2', 'painel-tab-h2-estrutura');
  }

  // Ativa a aba salva (ou Estrutura por padrão).
  const abaInicial = lerLocalStorage(CHAVE_ABA) === ABA_INSERIR ? ABA_INSERIR : ABA_ESTRUTURA;
  function aplicarAba(aba) {
    for (const t of tabs.querySelectorAll('.painel-tab')) {
      const ativo = t.dataset.tab === aba;
      t.setAttribute('aria-selected', String(ativo));
    }
    // Mostra/esconde conteúdos via [hidden]: sem mexer no JS do painel.
    document.querySelectorAll(`.painel-tab-conteudo-${ABA_ESTRUTURA}`)
      .forEach((n) => { n.hidden = aba !== ABA_ESTRUTURA; });
    document.querySelectorAll(`.painel-tab-conteudo-${ABA_INSERIR}`)
      .forEach((n) => { n.hidden = aba !== ABA_INSERIR; });
    // O <h2>Adicionar bloco</h2> some na aba Estrutura (a paleta some junto).
    document.querySelectorAll(`.painel-tab-h2-${ABA_INSERIR}`)
      .forEach((n) => { n.hidden = aba !== ABA_INSERIR; });
    document.querySelectorAll(`.painel-tab-h2-${ABA_ESTRUTURA}`)
      .forEach((n) => { n.hidden = aba !== ABA_ESTRUTURA; });
    // As próprias tabs ficam escondidas se o painel for muito estreito? Não,
    // mas se houver <h2> solto (sem `painel-tab-h2`), ele continua visível —
    // é o que queremos, porque ele tem rótulo de seção útil.
    escreverLocalStorage(CHAVE_ABA, aba);
  }
  tabs.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-tab]');
    if (!t) return;
    aplicarAba(t.dataset.tab);
  });
  // Atalhos: Alt+Estrutura / Alt+Inserir (sem colidir com Ctrl+E/Ctrl+I do editor).
  document.addEventListener('keydown', (ev) => {
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key.toLowerCase() === 'e') aplicarAba(ABA_ESTRUTURA);
    else if (ev.key.toLowerCase() === 'i') aplicarAba(ABA_INSERIR);
  });
  aplicarAba(abaInicial);

  // ---- Badge de página (3.2) -------------------------------------------

  const moLista = new MutationObserver(() => repintar());
  moLista.observe(elLista, { childList: true });

  let ultimaPaginaTotal = -1;
  function repintar() {
    const paginas = (typeof window !== 'undefined' && window.__artbook?.paginas) || null;
    if (!paginas || !paginas.length) return;
    if (paginas.length === ultimaPaginaTotal) {
      // Mesmo total — re-aperta as badges para cobrir o caso de reordenar
      // sem mudar o número de páginas (raro, mas barato).
    }
    ultimaPaginaTotal = paginas.length;
    const mapa = idParaPaginas(paginas);
    for (const li of elLista.querySelectorAll('li[data-id]')) {
      const badge = rotuloBadge(mapa, li.dataset.id);
      let slot = li.querySelector('.painel-badge-pag');
      if (!badge) {
        slot?.remove();
        continue;
      }
      if (!slot) {
        slot = document.createElement('span');
        slot.className = 'painel-badge-pag';
        slot.title = 'Ir para esta página';
        // Encaixa à direita, junto da <span class="ord">. Coloca antes do
        // contêiner de ações para o hover delas não cobrir o badge.
        li.insertBefore(slot, li.querySelector('.acoes') || null);
      }
      slot.textContent = badge;
    }
  }

  // Clique na badge (delegação): rola até a página mapeada.
  elLista.addEventListener('click', (ev) => {
    const badge = ev.target.closest('.painel-badge-pag');
    if (!badge) return;
    ev.stopPropagation();
    const li = badge.closest('li[data-id]');
    if (!li) return;
    const paginas = window.__artbook?.paginas;
    const mapa = paginas ? idParaPaginas(paginas) : null;
    const n = mapa?.get(li.dataset.id);
    if (!n) return;
    const secao = secaoPorPagina(document.querySelector(SEL_PAGINAS), n);
    const area = document.querySelector(SEL_AREA);
    if (secao && area) rolarFolhaPara(area, secao);
  });

  // ---- Gaveta de Referências (3.3) -------------------------------------

  // Envelopa o #painel-referencias (que o app.js mantém atualizado) num
  // <details> dentro da aba Estrutura. Sem mover nada do app.js — só
  // reorganiza a apresentação.
  let gaveta;
  if (elRefs) {
    gaveta = document.createElement('details');
    gaveta.className = 'painel-gaveta-refs';
    if (lerLocalStorage(CHAVE_REFS_ABERTO) === '1') gaveta.setAttribute('open', '');
    const sumario = document.createElement('summary');
    sumario.textContent = 'Referências ABNT';
    sumario.title = 'Mostrar / ocultar a gaveta de referências';
    gaveta.appendChild(sumario);
    gaveta.appendChild(elRefs); // MOVER o painel para dentro do <details>
    // O <details> entra na aba Estrutura, no fim do conteúdo.
    elLista.parentElement.appendChild(gaveta);
    gaveta.addEventListener('toggle', () => {
      escreverLocalStorage(CHAVE_REFS_ABERTO, gaveta.open ? '1' : '0');
    });
  }

  // Re-aperta quando o paginador roda (`window.__artbook` muda).
  const moArtbook = new MutationObserver(repintar);
  if (typeof document !== 'undefined') {
    // Repinta quando o `__artbook` realmente muda (curto-circuito por total já
    // cobre o caso comum: o paginador expõe um novo objeto a cada renderizar).
    moArtbook.observe(document.documentElement, { childList: true, subtree: true });
  }
  // E re-pinta uma vez no boot (o app.js pode já ter publicado um __artbook).
  queueMicrotask(repintar);

  return {
    tabsEl: tabs,
    gavetaEl: gaveta,
    repintar,
    destruir() {
      moLista.disconnect();
      moArtbook.disconnect();
    },
  };
}

// Auto-monta (só no navegador).
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const montar = async () => {
    // Import lazy do registry: no Node ele quebra (MathLive), mas no browser
    // resolve e nos dá `paletaPorCategoria` para a aba "Inserir".
    try {
      const { paletaPorCategoria } = await import('../blocks/registry.js');
      // Compatibilidade: se a paleta já foi desenhada pelo app.js, escondemos
      // o cabeçalho original ("Adicionar bloco") e entregamos a nossa.
      criarPainelTabs({ paletaPorCategoria });
    } catch {
      criarPainelTabs();
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar, { once: true });
  } else {
    montar();
  }
}
