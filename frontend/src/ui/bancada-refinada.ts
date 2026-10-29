/** Acabamento da bancada. Os comandos continuam nos módulos originais. */
export function iniciarBancadaRefinada(): () => void {
  const raiz = document.documentElement;
  // O modo revista antigo também espelha colunas. Aqui o controle é só de tela.
  if (raiz.dataset.revista === 'sim') document.getElementById('revista')?.click();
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
  const chavePares = 'meutemplate-paginas-pares-v1';
  let preferirPares = true;
  try { const salvo = localStorage.getItem(chavePares); if (salvo === 'sim' || salvo === 'nao') preferirPares = salvo === 'sim'; } catch { /* Preferência opcional. */ }
  const atualizarPares = (): void => {
    const ativo = preferirPares && larga.matches;
    raiz.dataset.paginasPares = ativo ? 'sim' : 'nao';
    const botao = document.getElementById('revista');
    botao?.setAttribute('aria-checked', String(ativo));
    botao?.setAttribute('aria-pressed', String(ativo));
    if (botao) botao.title = 'Mostra duas páginas lado a lado quando houver espaço, sem alterar o documento.';
    const valor = document.getElementById('valor-revista');
    if (valor) valor.textContent = ativo ? 'Ligado' : 'Desligado';
    window.dispatchEvent(new CustomEvent('artbook:paginas-pares'));
  };
  const alternarPares = (): void => {
    preferirPares = !preferirPares;
    try { localStorage.setItem(chavePares, preferirPares ? 'sim' : 'nao'); } catch { /* A opção continua funcionando. */ }
    atualizarPares();
  };
  window.addEventListener('artbook:alternar-pares', alternarPares);
  larga.addEventListener('change', atualizarPares);
  atualizarPares();
  return () => {
    larga.removeEventListener('change', atualizarPares);
    window.removeEventListener('artbook:alternar-pares', alternarPares);
    fechar.remove();
    delete raiz.dataset.paginasPares;
  };
}
