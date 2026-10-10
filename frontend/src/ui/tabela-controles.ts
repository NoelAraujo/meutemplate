/** Controles do Artbook fora das colunas recortadas e do papel ampliado. */
export function criarControlesTabela({ paginas, area, aoExecutar }: {
  paginas: HTMLElement;
  area: HTMLElement;
  aoExecutar(id: string, acao: string): void;
}): { destruir(): void } {
  const barra = document.createElement('div');
  barra.className = 'tabela-acoes tabela-acoes-flutuante';
  barra.setAttribute('role', 'group');
  barra.setAttribute('aria-label', 'Editar estrutura da tabela');
  barra.hidden = true;
  document.body.append(barra);
  paginas.dataset.tabelaControlesFlutuantes = '1';
  let tabela: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const artbook = () => document.documentElement.dataset.perfilDocumento === 'artbook';
  const cancelarFechamento = () => { clearTimeout(timer); timer = undefined; };
  function fechar(): void {
    cancelarFechamento();
    tabela = null;
    barra.hidden = true;
  }
  function posicionar(): void {
    if (!tabela?.isConnected || !artbook()) { fechar(); return; }
    const r = tabela.getBoundingClientRect();
    const vista = area.getBoundingClientRect();
    if (r.bottom <= vista.top || r.top >= vista.bottom) { fechar(); return; }
    const largura = barra.offsetWidth;
    const altura = barra.offsetHeight;
    barra.style.left = `${Math.max(vista.left + 4, Math.min(r.right - largura, vista.right - largura - 4))}px`;
    barra.style.top = `${Math.max(vista.top + 4, r.top - altura - 4)}px`;
  }
  function mostrar(alvo: HTMLElement): void {
    if (!artbook()) { fechar(); return; }
    const origem = alvo.querySelector<HTMLElement>(':scope > .tabela-acoes');
    if (!origem || !alvo.dataset.id) { fechar(); return; }
    cancelarFechamento();
    if (tabela !== alvo) {
      barra.replaceChildren(...[...origem.children].map((no) => no.cloneNode(true)));
      tabela = alvo;
    }
    barra.hidden = false;
    posicionar();
  }
  function apontar(e: Event): void {
    const alvo = e.target instanceof Element ? e.target.closest<HTMLElement>('.tabela[data-id]') : null;
    if (alvo && paginas.contains(alvo)) mostrar(alvo);
  }
  function sair(e: Event): void {
    const destino = (e as MouseEvent | FocusEvent).relatedTarget;
    if (destino instanceof Node && (barra.contains(destino) || tabela?.contains(destino))) return;
    cancelarFechamento();
    timer = setTimeout(() => {
      if (barra.contains(document.activeElement) || tabela?.contains(document.activeElement)) return;
      fechar();
    }, 180);
  }
  function executar(e: Event): void {
    const botao = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-tabela-act]') : null;
    if (!botao || botao.disabled || !tabela?.dataset.id || !botao.dataset.tabelaAct) return;
    aoExecutar(tabela.dataset.id, botao.dataset.tabelaAct);
  }
  function reconciliar(): void {
    if (!tabela) return;
    if (!artbook()) { fechar(); return; }
    if (!tabela.isConnected) {
      const id = tabela.dataset.id;
      const nova = [...paginas.querySelectorAll<HTMLElement>('.tabela[data-id]')].find((el) => el.dataset.id === id);
      if (!nova) { fechar(); return; }
      mostrar(nova);
    } else posicionar();
  }
  paginas.addEventListener('pointerover', apontar);
  paginas.addEventListener('focusin', apontar);
  paginas.addEventListener('pointerout', sair);
  paginas.addEventListener('focusout', sair);
  barra.addEventListener('pointerenter', cancelarFechamento);
  barra.addEventListener('focusin', cancelarFechamento);
  barra.addEventListener('pointerleave', sair);
  barra.addEventListener('focusout', sair);
  barra.addEventListener('click', executar);
  area.addEventListener('scroll', posicionar, { passive: true });
  window.addEventListener('resize', posicionar);
  const folhas = new MutationObserver(reconciliar);
  folhas.observe(paginas, { childList: true });
  const perfil = new MutationObserver(reconciliar);
  perfil.observe(document.documentElement, { attributes: true, attributeFilter: ['data-perfil-documento', 'data-revista', 'style'] });
  return {
    destruir() {
      fechar(); folhas.disconnect(); perfil.disconnect();
      paginas.removeEventListener('pointerover', apontar);
      paginas.removeEventListener('focusin', apontar);
      paginas.removeEventListener('pointerout', sair);
      paginas.removeEventListener('focusout', sair);
      area.removeEventListener('scroll', posicionar);
      window.removeEventListener('resize', posicionar);
      delete paginas.dataset.tabelaControlesFlutuantes;
      barra.remove();
    },
  };
}
