// filepath: web/src/ui/painel-tabs.mjs
// ============================================================================
// PAINEL ESQUERDO DINÂMICO — três responsabilidades (Frente 3 do checklist):
//
//   3.1 Abas no topo do painel: Estrutura (lista reordenável, 100% da altura)
//                                  Inserir (catálogo por categoria).
//   3.2 Página na lista: hoje são os cabeçalhos de página do agrupamento
//       feito por ui/listas.js (as funções puras daqui seguem exportadas).
//   3.3 Gaveta de Referências ABNT: <details> dentro da aba Estrutura,
//       reusando o #painel-referencias que o app.js já mantém.
//
// SATÉLITE, zero alteração no `app.js`:
//   * a paleta, a lista e o painel de refs já existem no DOM. As abas apenas
//     reorganizam a propriedade deles (mostram/ocultam via `[hidden]`);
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

// `idParaPaginas` mora em `paginas-dos-blocos.mts` (a lista de blocos agrupa
// por página com ele); reexportado aqui para quem já importava deste módulo.
export { idParaPaginas } from './paginas-dos-blocos.mts';

/**
 * Versão DOM: pega o NÓ `<section class="papel" data-id="...">` mais próximo de
 * `id` em `#paginas`, e devolve o índice da página que ele está em.
 *
 * Usado para o scroll: o `idParaPaginas` diz em qual página lógica cai; aqui
 * achamos o `<section class="papel" data-pagina="N">` correspondente. Se
 * nenhum `<section>` casa (bloco referenciado, sem `data-id` no papel), cai
 * para o `numero` recebido.
 */
export function secaoPorPagina(hostPaginas: ParentNode | null, numero: number | string | null | undefined): Element | null {
  if (!hostPaginas || !numero) return null;
  return hostPaginas.querySelector(`.papel[data-pagina="${numero}"]`);
}

/**
 * Centraliza uma folha dentro da `<section class="area">` (mesma fórmula
 * usada em `app.js#rolarAteBloco` — re-implementada aqui porque aquela não
 * é exportada; manter duas cópias é menos pior que exportar pelo app.js).
 */
export function rolarFolhaPara(area: HTMLElement | null, folha: Element | null): void {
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
export function rotuloBadge(mapa: ReadonlyMap<string, number> | null | undefined, id: string | null | undefined): string {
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
const ABA_INSERIR      = 'inserir';
const ABA_ESTRUTURA    = 'estrutura';
const CHAVE_ABA        = 'artbook.aba-painel-esq';
const CHAVE_REFS_ABERTO = 'artbook.referencias-aberto';

function lerLocalStorage(chave: string): string | null {
  try { return localStorage.getItem(chave); } catch { return null; }
}
function escreverLocalStorage(chave: string, valor: string): void {
  try { localStorage.setItem(chave, valor); } catch { /* cota cheia */ }
}

/**
 * Cria o módulo. Auto-monta ao carregar (assim como o navegador de páginas).
 * Devolve uma API pequena (usada em testes e para forçar re-pintar).
 *
 * @param {object} [opts]
 * @param {object} [opts.paletaPorCategoria] injetado para testes / lazy-load.
 */
type OpcoesPainelTabs = {
  raiz?: HTMLElement | null;
  paletaPorCategoria?: (() => unknown) | null;
};

export function criarPainelTabs({ raiz = typeof document !== 'undefined' ? document.body : null, paletaPorCategoria = null }: OpcoesPainelTabs = {}): { tabsEl: HTMLDivElement; gavetaEl?: HTMLDetailsElement } | null {
  // Mantém a opção pública para callers que injetam o módulo durante testes.
  void paletaPorCategoria;
  if (!raiz) return null;
  const painel = document.querySelector(SEL_PAINEL_ESQ);
  if (!painel) return null;
  const elPaleta = painel.querySelector(SEL_PALETA);
  const elLista  = painel.querySelector(SEL_LISTA);
  const elRefs   = painel.querySelector(SEL_REFS_PAINEL);
  const h2Lista  = elLista?.previousElementSibling; // o <h2>Blocos…</h2>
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
  const tabInserir = tabs.querySelector<HTMLButtonElement>(`[data-tab="${ABA_INSERIR}"]`);
  const rotuloTrilho = painel.querySelector('.trilho-esq .rotulo-vertical');
  // As abas vêm antes do botão de recolher na mesma linha do cabeçalho.
  // Fixtures sem o cabeçalho usam o painel direto.
  const topo = painel.querySelector('.painel-esq-topo');
  if (topo) topo.prepend(tabs);
  else painel.prepend(tabs);

  // A paleta original é o conteúdo da aba "Inserir". Quando ela não estiver
  // ativa, escondemos a paleta inteira (incluindo o <h2>) — o app ainda pode
  // redesenhá-la sem reabrir, porque o `display:none` não perde conteúdo.
  const envolverComoAba = (elemento: Element | null, abaId: string): void => {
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
  function sincronizarDisponibilidadeInserir(): boolean {
    const disponivel = document.documentElement.dataset.perfilDocumento === 'artbook';
    if (tabInserir) tabInserir.hidden = !disponivel;
    if (rotuloTrilho) rotuloTrilho.textContent = disponivel ? 'Estrutura · Inserir' : 'Estrutura';
    return disponivel;
  }
  function aplicarAba(aba: string): void {
    const inserirDisponivel = sincronizarDisponibilidadeInserir();
    if (aba === ABA_INSERIR && !inserirDisponivel) aba = ABA_ESTRUTURA;
    for (const t of tabs.querySelectorAll<HTMLElement>('.painel-tab')) {
      const ativo = t.dataset.tab === aba;
      t.setAttribute('aria-selected', String(ativo));
    }
    // Mostra/esconde conteúdos via [hidden]: sem mexer no JS do painel.
    document.querySelectorAll<HTMLElement>(`.painel-tab-conteudo-${ABA_ESTRUTURA}`)
      .forEach((n: HTMLElement) => { n.hidden = aba !== ABA_ESTRUTURA; });
    document.querySelectorAll<HTMLElement>(`.painel-tab-conteudo-${ABA_INSERIR}`)
      .forEach((n: HTMLElement) => { n.hidden = aba !== ABA_INSERIR; });
    // O <h2>Adicionar bloco</h2> some na aba Estrutura (a paleta some junto).
    document.querySelectorAll<HTMLElement>(`.painel-tab-h2-${ABA_INSERIR}`)
      .forEach((n: HTMLElement) => { n.hidden = aba !== ABA_INSERIR; });
    document.querySelectorAll<HTMLElement>(`.painel-tab-h2-${ABA_ESTRUTURA}`)
      .forEach((n: HTMLElement) => { n.hidden = aba !== ABA_ESTRUTURA; });
    // As próprias tabs ficam escondidas se o painel for muito estreito? Não,
    // mas se houver <h2> solto (sem `painel-tab-h2`), ele continua visível —
    // é o que queremos, porque ele tem rótulo de seção útil.
    escreverLocalStorage(CHAVE_ABA, aba);
  }
  tabs.addEventListener('click', (ev: MouseEvent) => {
    const alvo = ev.target;
    if (!(alvo instanceof Element)) return;
    const t = alvo.closest<HTMLElement>('[data-tab]');
    if (!t) return;
    aplicarAba(t.dataset.tab ?? '');
  });
  // Atalhos: Alt+Estrutura / Alt+Inserir (sem colidir com Ctrl+E/Ctrl+I do editor).
  document.addEventListener('keydown', (ev: KeyboardEvent) => {
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key.toLowerCase() === 'e') aplicarAba(ABA_ESTRUTURA);
    else if (ev.key.toLowerCase() === 'i') aplicarAba(ABA_INSERIR);
  });
  aplicarAba(abaInicial);
  const observadorPerfil = new MutationObserver(() => {
    if (!sincronizarDisponibilidadeInserir()) aplicarAba(ABA_ESTRUTURA);
  });
  observadorPerfil.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-perfil-documento'],
  });

  // ---- Badge de página (3.2) -------------------------------------------
  // Substituída pelos cabeçalhos de página da própria lista (ui/listas.js
  // agrupa os blocos por página, e clicar no cabeçalho rola até a folha).

  // ---- Gaveta de Referências (3.3) -------------------------------------

  // Envelopa o #painel-referencias (que o app.js mantém atualizado) num
  // <details> dentro da aba Estrutura. Sem mover nada do app.js — só
  // reorganiza a apresentação.
  let gaveta: HTMLDetailsElement | undefined;
  if (elRefs) {
    const gavetaCriada = document.createElement('details');
    gaveta = gavetaCriada;
    gavetaCriada.className = 'painel-gaveta-refs';
    if (lerLocalStorage(CHAVE_REFS_ABERTO) === '1') gavetaCriada.setAttribute('open', '');
    const sumario = document.createElement('summary');
    sumario.textContent = 'Referências ABNT';
    sumario.title = 'Mostrar / ocultar a gaveta de referências';
    gavetaCriada.appendChild(sumario);
    gavetaCriada.appendChild(elRefs); // MOVER o painel para dentro do <details>
    // O <details> entra na aba Estrutura, no fim do conteúdo.
    elLista.parentElement!.appendChild(gavetaCriada);
    gavetaCriada.addEventListener('toggle', () => {
      escreverLocalStorage(CHAVE_REFS_ABERTO, gavetaCriada.open ? '1' : '0');
    });
  }

  return {
    tabsEl: tabs,
    gavetaEl: gaveta,
  };
}

// Auto-monta (só no navegador).
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const montar = async (): Promise<void> => {
    // Import lazy do registry: no Node ele quebra (MathLive), mas no browser
    // resolve e nos dá `paletaPorCategoria` para a aba "Inserir".
    try {
      const { paletaPorCategoria } = await import('../blocks/registry.ts');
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
