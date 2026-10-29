/** Acabamento da bancada. Os comandos continuam nos módulos originais. */
export function iniciarBancadaRefinada(): () => void {
  const raiz = document.documentElement;
  raiz.dataset.editorRefinado = 'sim';
  const painel = document.querySelector<HTMLElement>('.app > .painel-esq');
  const dock = document.querySelector<HTMLElement>('.trilho-foco');
  const fechar = document.createElement('div');
  fechar.className = 'fechar-painel-refinado';
  fechar.innerHTML = '<button type="button" aria-label="Recolher painel lateral" title="Recolher painel lateral"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>';
  fechar.querySelector('button')!.addEventListener('click', () => {
    document.getElementById('recolher-painel-esq')?.click();
    dock?.querySelector<HTMLButtonElement>('[role="tab"][tabindex="0"]')?.focus();
  });
  painel?.prepend(fechar);
  const larga = matchMedia('(min-width: 851px)');
  const atualizarPares = (): void => {
    raiz.dataset.paginasPares = larga.matches ? 'sim' : 'nao';
    window.dispatchEvent(new CustomEvent('artbook:paginas-pares'));
  };
  larga.addEventListener('change', atualizarPares);
  atualizarPares();
  return () => {
    larga.removeEventListener('change', atualizarPares);
    fechar.remove();
    delete raiz.dataset.paginasPares;
  };
}
