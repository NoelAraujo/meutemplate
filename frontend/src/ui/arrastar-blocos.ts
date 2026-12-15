// Arrastar blocos na própria folha. Uma alça ⋮⋮ aparece ao lado do bloco sob o
// mouse (só com a "Edição fluida" DESLIGADA); Alt+↑/↓ move o bloco em foco.
// A alça é UM elemento flutuante, fora das páginas: o paginador redesenha o
// DOM a toda hora e uma alça dentro dele se perderia.
import * as st from '../state.ts';
import { moverBloco, moverUmPasso, type Destino } from './arrastar-blocos.mts';

export interface OpcoesArrastar {
  paginas: HTMLElement;
  renderizar(opcoes?: { inspetor?: boolean }): unknown;
  /** Em sala colaborativa sem permissão de edição, nada se move. */
  podeEditar(): boolean;
}

const SEL_BLOCO = '[data-id][data-nome]';

export function criarArrastarBlocos({ paginas, renderizar, podeEditar }: OpcoesArrastar) {
  const alca = document.createElement('button');
  alca.type = 'button';
  alca.className = 'alca-bloco';
  alca.hidden = true;
  alca.setAttribute('aria-label', 'Mover bloco (arraste, ou use Alt+↑ e Alt+↓)');
  alca.title = 'Arraste para mover · Alt+↑/↓';
  alca.innerHTML = '<svg viewBox="0 0 12 18" width="12" height="18" aria-hidden="true" focusable="false">'
    + [3, 9].flatMap((x) => [3, 9, 15].map((y) => `<circle cx="${x}" cy="${y}" r="1.5" fill="currentColor"/>`)).join('') + '</svg>';
  const linha = document.createElement('div');
  linha.className = 'arrasto-linha';
  linha.hidden = true;
  document.body.append(alca, linha);

  let blocoDaAlca: HTMLElement | null = null;
  let arrastando: { id: string; destino: Destino | null; areaEl: HTMLElement | null } | null = null;

  const fluida = () => document.documentElement.hasAttribute('data-edicao-fluida');
  const ativo = () => !fluida() && podeEditar();

  // ---- a alça segue o bloco sob o mouse ------------------------------------
  function blocoDe(alvo: EventTarget | null): HTMLElement | null {
    const el = alvo instanceof Element ? alvo.closest<HTMLElement>(SEL_BLOCO) : null;
    // O capítulo estrutural não se arrasta pela alça (a lista "Estrutura" cuida dele).
    return el && paginas.contains(el) ? el : null;
  }
  function mostrarAlca(bloco: HTMLElement): void {
    if (!ativo()) { alca.hidden = true; return; }
    blocoDaAlca = bloco;
    const r = bloco.getBoundingClientRect();
    alca.hidden = false;
    alca.style.top = `${Math.round(r.top + 2)}px`;
    alca.style.left = `${Math.round(Math.max(2, r.left - alca.offsetWidth))}px`;
  }
  paginas.addEventListener('mouseover', (e) => {
    if (arrastando) return;
    const b = blocoDe(e.target);
    if (b) mostrarAlca(b);
  });
  document.addEventListener('mouseleave', () => { if (!arrastando) alca.hidden = true; });
  paginas.addEventListener('scroll', () => { if (!arrastando) alca.hidden = true; }, true);
  new MutationObserver(() => { if (!arrastando && blocoDaAlca && !blocoDaAlca.isConnected) { alca.hidden = true; blocoDaAlca = null; } })
    .observe(paginas, { childList: true, subtree: true });

  // ---- arrastar --------------------------------------------------------------
  function destinoSob(x: number, y: number, idMovido: string): { destino: Destino | null; areaEl: HTMLElement | null; ref: DOMRect | null; acima: boolean } {
    const sob = document.elementFromPoint(x, y);
    const areaEl = sob instanceof Element ? sob.closest<HTMLElement>('.folha-atividade-area') : null;
    if (areaEl) {
      const folhaId = areaEl.closest<HTMLElement>('.folha-atividade')?.dataset.id ?? '';
      const itens = [...areaEl.querySelectorAll<HTMLElement>('[data-folha-bloco]')].filter((i) => i.dataset.folhaBloco !== idMovido);
      for (const item of itens) {
        const r = item.getBoundingClientRect();
        if (y < r.top + r.height / 2) return { destino: { onde: 'antes', alvoId: item.dataset.folhaBloco! }, areaEl, ref: r, acima: true };
      }
      const ultimo = itens[itens.length - 1];
      if (ultimo) return { destino: { onde: 'depois', alvoId: ultimo.dataset.folhaBloco! }, areaEl, ref: ultimo.getBoundingClientRect(), acima: false };
      return { destino: { onde: 'fimDaArea', folhaId, area: areaEl.dataset.area ?? 'a' }, areaEl, ref: areaEl.getBoundingClientRect(), acima: true };
    }
    // Fora das áreas: o bloco de nível de página mais próximo na vertical.
    const blocos = [...paginas.querySelectorAll<HTMLElement>(SEL_BLOCO)]
      .filter((b) => b.dataset.id !== idMovido && !b.closest('.folha-atividade-item') && !b.closest(`[data-id="${CSS.escape(idMovido)}"]`));
    let melhor: HTMLElement | null = null;
    let menor = Infinity;
    for (const b of blocos) {
      const r = b.getBoundingClientRect();
      if (x < r.left - 40 || x > r.right + 40) continue;
      const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (d < menor) { menor = d; melhor = b; }
    }
    if (!melhor) return { destino: null, areaEl: null, ref: null, acima: true };
    const r = melhor.getBoundingClientRect();
    const acima = y < r.top + r.height / 2;
    return { destino: { onde: acima ? 'antes' : 'depois', alvoId: melhor.dataset.id! }, areaEl: null, ref: r, acima };
  }

  function marcarAlvo(areaEl: HTMLElement | null): void {
    paginas.querySelectorAll('.arrasto-alvo').forEach((e) => e.classList.remove('arrasto-alvo'));
    areaEl?.classList.add('arrasto-alvo');
  }

  alca.addEventListener('pointerdown', (e) => {
    if (!blocoDaAlca || e.button !== 0) return;
    const id = blocoDaAlca.dataset.id!;
    e.preventDefault();
    alca.setPointerCapture(e.pointerId);
    arrastando = { id, destino: null, areaEl: null };
    document.body.classList.add('arrastando-bloco');
    blocoDaAlca.classList.add('arrasto-origem');
  });
  alca.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    const r = destinoSob(e.clientX, e.clientY, arrastando.id);
    arrastando.destino = r.destino; arrastando.areaEl = r.areaEl;
    marcarAlvo(r.areaEl);
    if (r.ref) {
      linha.hidden = false;
      linha.style.left = `${Math.round(r.ref.left)}px`;
      linha.style.width = `${Math.round(r.ref.width)}px`;
      linha.style.top = `${Math.round(r.acima ? r.ref.top - 2 : r.ref.bottom - 1)}px`;
    } else linha.hidden = true;
  });
  function encerrar(aplicar: boolean): void {
    if (!arrastando) return;
    const { id, destino } = arrastando;
    arrastando = null;
    linha.hidden = true; alca.hidden = true;
    document.body.classList.remove('arrastando-bloco');
    paginas.querySelectorAll('.arrasto-origem').forEach((e) => e.classList.remove('arrasto-origem'));
    marcarAlvo(null);
    if (aplicar && destino) aplicarMovimento(moverBloco(st.doc.blocks, id, destino), id);
  }
  alca.addEventListener('pointerup', () => encerrar(true));
  alca.addEventListener('pointercancel', () => encerrar(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && arrastando) { e.preventDefault(); encerrar(false); } }, true);

  function aplicarMovimento(novos: ReturnType<typeof moverBloco>, id: string): void {
    if (!novos) return;
    st.aplicarBlocos(novos as typeof st.doc.blocks, { selecao: id });
    st.salvar();
    renderizar({ inspetor: true });
    requestAnimationFrame(() => paginas.querySelector(`[data-id="${CSS.escape(id)}"][data-nome]`)
      ?.scrollIntoView({ block: 'nearest' }));
  }

  // ---- teclado: Alt+↑ / Alt+↓ ----------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    if (!podeEditar() || !(e.target instanceof Node) || !paginas.contains(e.target)) return;
    const bloco = blocoDe(e.target);
    const id = bloco?.dataset.id ?? st.selecao;
    if (!id) return;
    e.preventDefault();
    const foco = document.activeElement;
    aplicarMovimento(moverUmPasso(st.doc.blocks, id, e.key === 'ArrowUp' ? -1 : 1), id);
    // O redesenho recria o campo: devolve o foco ao mesmo campo do bloco movido.
    requestAnimationFrame(() => {
      if (foco instanceof HTMLElement && foco.dataset.campo) {
        paginas.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] [data-campo="${CSS.escape(foco.dataset.campo)}"]`)?.focus();
      }
    });
  });

  return { destruir() { alca.remove(); linha.remove(); } };
}
